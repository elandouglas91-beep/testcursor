const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken, ensureTenantIsolation } = require('../middleware/auth');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const Client = require('../models/Client');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// @route   GET /api/analytics/overview
// @desc    Get analytics overview
// @access  Private
router.get('/overview', asyncHandler(async (req, res) => {
  const { period = '30', clientId } = req.query;
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));
  
  let query = { 
    tenantId: req.tenantId,
    createdAt: { $gte: startDate }
  };
  
  // Filter by user type and permissions
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else if (clientId) {
    // Check client access for agency users
    if (req.user.role !== 'admin') {
      const client = await Client.findOne({
        _id: clientId,
        tenantId: req.tenantId
      });
      
      if (!client || !client.isUserAssigned(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied to client analytics'
        });
      }
    }
    query.clientId = clientId;
  }
  
  const [posts, totalEngagement, publishedPosts] = await Promise.all([
    Post.find(query),
    Post.aggregate([
      { $match: query },
      { $group: { _id: null, total: { $sum: '$analytics.totalEngagement' } } }
    ]),
    Post.countDocuments({ ...query, status: 'published' })
  ]);
  
  // Calculate metrics
  const totalPosts = posts.length;
  const averageEngagement = totalPosts > 0 ? 
    (totalEngagement[0]?.total || 0) / totalPosts : 0;
  
  // Platform breakdown
  const platformBreakdown = {};
  const engagementByPlatform = {};
  
  posts.forEach(post => {
    post.targetAccounts.forEach(account => {
      const platform = account.platform;
      platformBreakdown[platform] = (platformBreakdown[platform] || 0) + 1;
      
      const platformAnalytics = post.analytics.platformAnalytics.find(
        p => p.platform === platform
      );
      if (platformAnalytics) {
        engagementByPlatform[platform] = 
          (engagementByPlatform[platform] || 0) + 
          (platformAnalytics.likes + platformAnalytics.comments + platformAnalytics.shares);
      }
    });
  });
  
  // Top performing posts
  const topPosts = posts
    .sort((a, b) => (b.analytics?.totalEngagement || 0) - (a.analytics?.totalEngagement || 0))
    .slice(0, 5)
    .map(post => ({
      id: post._id,
      title: post.title || 'Untitled',
      content: post.content.text.substring(0, 100) + '...',
      engagement: post.analytics?.totalEngagement || 0,
      platforms: post.targetAccounts.map(ta => ta.platform),
      publishedAt: post.publishedAt,
      status: post.status
    }));
  
  // Engagement over time (daily breakdown)
  const engagementOverTime = {};
  posts.forEach(post => {
    const date = post.createdAt.toISOString().split('T')[0];
    engagementOverTime[date] = (engagementOverTime[date] || 0) + 
      (post.analytics?.totalEngagement || 0);
  });
  
  const analytics = {
    summary: {
      totalPosts,
      publishedPosts,
      totalEngagement: totalEngagement[0]?.total || 0,
      averageEngagement: Math.round(averageEngagement),
      period: parseInt(period)
    },
    platformBreakdown,
    engagementByPlatform,
    topPosts,
    engagementOverTime: Object.entries(engagementOverTime)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, engagement]) => ({ date, engagement }))
  };
  
  res.json({
    success: true,
    data: { analytics }
  });
}));

// @route   GET /api/analytics/posts/:postId
// @desc    Get detailed analytics for a specific post
// @access  Private
router.get('/posts/:postId', asyncHandler(async (req, res) => {
  const post = await Post.findOne({
    _id: req.params.postId,
    tenantId: req.tenantId
  })
    .populate('clientId', 'name')
    .populate('targetAccounts.socialAccountId', 'platform username displayName');
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  // Check access permissions
  if (req.user.userType === 'individual') {
    if (post.ownerType !== 'user' || post.ownerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
  } else if (req.user.role !== 'admin' && post.clientId) {
    const client = await Client.findById(post.clientId);
    if (!client || !client.isUserAssigned(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
  }
  
  // Generate detailed analytics (stub implementation)
  const detailedAnalytics = {
    post: {
      id: post._id,
      title: post.title,
      content: post.content.text,
      status: post.status,
      publishedAt: post.publishedAt,
      client: post.clientId?.name
    },
    overall: {
      totalViews: post.analytics.totalViews,
      totalLikes: post.analytics.totalLikes,
      totalComments: post.analytics.totalComments,
      totalShares: post.analytics.totalShares,
      totalEngagement: post.analytics.totalEngagement,
      engagementRate: post.analytics.engagementRate,
      clickThroughRate: post.analytics.clickThroughRate
    },
    platforms: post.analytics.platformAnalytics.map(platform => ({
      platform: platform.platform,
      metrics: {
        views: platform.views,
        likes: platform.likes,
        comments: platform.comments,
        shares: platform.shares,
        clicks: platform.clicks,
        impressions: platform.impressions,
        reach: platform.reach
      },
      engagementRate: platform.impressions > 0 ? 
        ((platform.likes + platform.comments + platform.shares) / platform.impressions) * 100 : 0,
      lastUpdated: platform.lastUpdated
    })),
    targetAccounts: post.targetAccounts.map(account => ({
      platform: account.platform,
      username: account.socialAccountId?.username,
      displayName: account.socialAccountId?.displayName,
      status: account.status,
      publishedAt: account.publishedAt,
      publishedPostId: account.publishedPostId,
      error: account.error
    }))
  };
  
  res.json({
    success: true,
    data: { analytics: detailedAnalytics }
  });
}));

// @route   GET /api/analytics/comparison
// @desc    Compare performance across different periods or clients
// @access  Private
router.get('/comparison', asyncHandler(async (req, res) => {
  const { 
    period1 = '30', 
    period2 = '60', 
    clientId1, 
    clientId2,
    metric = 'engagement' 
  } = req.query;
  
  const endDate = new Date();
  const startDate1 = new Date();
  startDate1.setDate(endDate.getDate() - parseInt(period1));
  
  const startDate2 = new Date();
  startDate2.setDate(endDate.getDate() - parseInt(period2));
  const endDate2 = new Date();
  endDate2.setDate(endDate.getDate() - parseInt(period1));
  
  // Build queries for comparison
  const buildQuery = (startDate, endDate, clientId) => {
    let query = {
      tenantId: req.tenantId,
      createdAt: { $gte: startDate, $lte: endDate }
    };
    
    if (req.user.userType === 'individual') {
      query.ownerType = 'user';
      query.ownerId = req.user._id;
    } else if (clientId) {
      query.clientId = clientId;
    }
    
    return query;
  };
  
  const query1 = buildQuery(startDate1, endDate, clientId1);
  const query2 = buildQuery(startDate2, endDate2, clientId2);
  
  const [posts1, posts2] = await Promise.all([
    Post.find(query1),
    Post.find(query2)
  ]);
  
  const calculateMetrics = (posts) => {
    const totalPosts = posts.length;
    const totalEngagement = posts.reduce((sum, post) => 
      sum + (post.analytics?.totalEngagement || 0), 0);
    const publishedPosts = posts.filter(p => p.status === 'published').length;
    const averageEngagement = totalPosts > 0 ? totalEngagement / totalPosts : 0;
    
    return {
      totalPosts,
      publishedPosts,
      totalEngagement,
      averageEngagement: Math.round(averageEngagement)
    };
  };
  
  const metrics1 = calculateMetrics(posts1);
  const metrics2 = calculateMetrics(posts2);
  
  // Calculate percentage changes
  const calculateChange = (current, previous) => {
    if (previous === 0) return current > 0 ? 100 : 0;
    return Math.round(((current - previous) / previous) * 100);
  };
  
  const comparison = {
    period1: {
      label: `Last ${period1} days`,
      metrics: metrics1,
      clientId: clientId1
    },
    period2: {
      label: `${period2}-${period1} days ago`,
      metrics: metrics2,
      clientId: clientId2
    },
    changes: {
      totalPosts: calculateChange(metrics1.totalPosts, metrics2.totalPosts),
      publishedPosts: calculateChange(metrics1.publishedPosts, metrics2.publishedPosts),
      totalEngagement: calculateChange(metrics1.totalEngagement, metrics2.totalEngagement),
      averageEngagement: calculateChange(metrics1.averageEngagement, metrics2.averageEngagement)
    }
  };
  
  res.json({
    success: true,
    data: { comparison }
  });
}));

// @route   GET /api/analytics/best-times
// @desc    Get best posting times based on historical performance
// @access  Private
router.get('/best-times', asyncHandler(async (req, res) => {
  const { clientId, platform } = req.query;
  
  let query = { 
    tenantId: req.tenantId,
    status: 'published',
    publishedAt: { $exists: true }
  };
  
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else if (clientId) {
    query.clientId = clientId;
  }
  
  if (platform) {
    query['targetAccounts.platform'] = platform;
  }
  
  const posts = await Post.find(query);
  
  // Analyze posting times and engagement
  const timeAnalysis = {};
  
  posts.forEach(post => {
    const publishDate = new Date(post.publishedAt);
    const dayOfWeek = publishDate.getDay(); // 0 = Sunday, 1 = Monday, etc.
    const hour = publishDate.getHours();
    const key = `${dayOfWeek}-${hour}`;
    
    if (!timeAnalysis[key]) {
      timeAnalysis[key] = {
        dayOfWeek,
        hour,
        posts: 0,
        totalEngagement: 0,
        averageEngagement: 0
      };
    }
    
    timeAnalysis[key].posts += 1;
    timeAnalysis[key].totalEngagement += post.analytics?.totalEngagement || 0;
  });
  
  // Calculate averages and sort by engagement
  const bestTimes = Object.values(timeAnalysis)
    .map(time => ({
      ...time,
      averageEngagement: time.posts > 0 ? Math.round(time.totalEngagement / time.posts) : 0,
      dayName: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][time.dayOfWeek],
      timeSlot: `${time.hour.toString().padStart(2, '0')}:00`
    }))
    .filter(time => time.posts >= 3) // Only include times with at least 3 posts
    .sort((a, b) => b.averageEngagement - a.averageEngagement)
    .slice(0, 10);
  
  // Group by day for easier visualization
  const bestTimesByDay = {};
  bestTimes.forEach(time => {
    if (!bestTimesByDay[time.dayName]) {
      bestTimesByDay[time.dayName] = [];
    }
    bestTimesByDay[time.dayName].push({
      hour: time.hour,
      timeSlot: time.timeSlot,
      averageEngagement: time.averageEngagement,
      posts: time.posts
    });
  });
  
  res.json({
    success: true,
    data: {
      bestTimes,
      bestTimesByDay,
      totalAnalyzedPosts: posts.length
    }
  });
}));

// @route   GET /api/analytics/content-performance
// @desc    Analyze content performance by category, hashtags, etc.
// @access  Private
router.get('/content-performance', asyncHandler(async (req, res) => {
  const { period = '30', clientId } = req.query;
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));
  
  let query = {
    tenantId: req.tenantId,
    createdAt: { $gte: startDate },
    status: 'published'
  };
  
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else if (clientId) {
    query.clientId = clientId;
  }
  
  const posts = await Post.find(query);
  
  // Analyze by category
  const categoryPerformance = {};
  posts.forEach(post => {
    const category = post.category || 'other';
    if (!categoryPerformance[category]) {
      categoryPerformance[category] = {
        posts: 0,
        totalEngagement: 0,
        averageEngagement: 0
      };
    }
    
    categoryPerformance[category].posts += 1;
    categoryPerformance[category].totalEngagement += post.analytics?.totalEngagement || 0;
  });
  
  // Calculate averages
  Object.keys(categoryPerformance).forEach(category => {
    const data = categoryPerformance[category];
    data.averageEngagement = data.posts > 0 ? 
      Math.round(data.totalEngagement / data.posts) : 0;
  });
  
  // Analyze hashtag performance
  const hashtagPerformance = {};
  posts.forEach(post => {
    if (post.content.hashtags && post.content.hashtags.length > 0) {
      post.content.hashtags.forEach(hashtag => {
        if (!hashtagPerformance[hashtag]) {
          hashtagPerformance[hashtag] = {
            posts: 0,
            totalEngagement: 0,
            averageEngagement: 0
          };
        }
        
        hashtagPerformance[hashtag].posts += 1;
        hashtagPerformance[hashtag].totalEngagement += post.analytics?.totalEngagement || 0;
      });
    }
  });
  
  // Calculate hashtag averages and get top performers
  const topHashtags = Object.entries(hashtagPerformance)
    .map(([hashtag, data]) => ({
      hashtag,
      posts: data.posts,
      totalEngagement: data.totalEngagement,
      averageEngagement: data.posts > 0 ? Math.round(data.totalEngagement / data.posts) : 0
    }))
    .filter(item => item.posts >= 2) // Only hashtags used at least twice
    .sort((a, b) => b.averageEngagement - a.averageEngagement)
    .slice(0, 10);
  
  // Content length analysis
  const contentLengthAnalysis = {
    short: { posts: 0, totalEngagement: 0, averageEngagement: 0 }, // < 100 chars
    medium: { posts: 0, totalEngagement: 0, averageEngagement: 0 }, // 100-300 chars
    long: { posts: 0, totalEngagement: 0, averageEngagement: 0 } // > 300 chars
  };
  
  posts.forEach(post => {
    const length = post.content.text.length;
    let category;
    
    if (length < 100) category = 'short';
    else if (length <= 300) category = 'medium';
    else category = 'long';
    
    contentLengthAnalysis[category].posts += 1;
    contentLengthAnalysis[category].totalEngagement += post.analytics?.totalEngagement || 0;
  });
  
  // Calculate content length averages
  Object.keys(contentLengthAnalysis).forEach(length => {
    const data = contentLengthAnalysis[length];
    data.averageEngagement = data.posts > 0 ? 
      Math.round(data.totalEngagement / data.posts) : 0;
  });
  
  res.json({
    success: true,
    data: {
      categoryPerformance,
      topHashtags,
      contentLengthAnalysis,
      totalAnalyzedPosts: posts.length
    }
  });
}));

// @route   GET /api/analytics/export
// @desc    Export analytics data (stub implementation)
// @access  Private
router.get('/export', asyncHandler(async (req, res) => {
  const { period = '30', format = 'json', clientId } = req.query;
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));
  
  let query = {
    tenantId: req.tenantId,
    createdAt: { $gte: startDate }
  };
  
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else if (clientId) {
    query.clientId = clientId;
  }
  
  const posts = await Post.find(query)
    .populate('clientId', 'name')
    .populate('authorId', 'firstName lastName email');
  
  const exportData = posts.map(post => ({
    id: post._id,
    title: post.title,
    content: post.content.text,
    category: post.category,
    status: post.status,
    client: post.clientId?.name || 'Individual',
    author: post.authorId ? `${post.authorId.firstName} ${post.authorId.lastName}` : 'Unknown',
    platforms: post.targetAccounts.map(ta => ta.platform).join(', '),
    createdAt: post.createdAt,
    publishedAt: post.publishedAt,
    totalEngagement: post.analytics?.totalEngagement || 0,
    totalLikes: post.analytics?.totalLikes || 0,
    totalComments: post.analytics?.totalComments || 0,
    totalShares: post.analytics?.totalShares || 0,
    engagementRate: post.analytics?.engagementRate || 0
  }));
  
  if (format === 'csv') {
    // Convert to CSV format
    const csvHeaders = Object.keys(exportData[0] || {}).join(',');
    const csvRows = exportData.map(row => 
      Object.values(row).map(value => 
        typeof value === 'string' && value.includes(',') ? `"${value}"` : value
      ).join(',')
    );
    const csvContent = [csvHeaders, ...csvRows].join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=analytics-export.csv');
    res.send(csvContent);
  } else {
    // Return JSON format
    res.json({
      success: true,
      data: {
        exportData,
        metadata: {
          period: parseInt(period),
          totalRecords: exportData.length,
          exportedAt: new Date().toISOString(),
          clientId: clientId || null
        }
      }
    });
  }
}));

module.exports = router;