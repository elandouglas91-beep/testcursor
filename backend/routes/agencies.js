const express = require('express');
const { body, validationResult } = require('express-validator');
const Agency = require('../models/Agency');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken, ensureTenantIsolation, requireAgencyAdmin } = require('../middleware/auth');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// Middleware to ensure only agency users can access agency routes
router.use((req, res, next) => {
  if (req.user.userType !== 'agency') {
    return res.status(403).json({
      success: false,
      message: 'Agency management is only available for agency accounts'
    });
  }
  next();
});

// @route   GET /api/agencies/profile
// @desc    Get agency profile
// @access  Private (Agency only)
router.get('/profile', asyncHandler(async (req, res) => {
  const agency = await Agency.findOne({ tenantId: req.tenantId })
    .populate('ownerId', 'firstName lastName email');
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  res.json({
    success: true,
    data: { agency }
  });
}));

// @route   PUT /api/agencies/profile
// @desc    Update agency profile
// @access  Private (Agency Admin only)
router.put('/profile', requireAgencyAdmin, [
  body('name').optional().trim().isLength({ min: 1 }).withMessage('Agency name cannot be empty'),
  body('email').optional().isEmail().withMessage('Valid email is required'),
  body('website').optional().isURL().withMessage('Valid website URL is required'),
  body('phone').optional().trim()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const {
    name,
    description,
    website,
    email,
    phone,
    address
  } = req.body;
  
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  // Update fields
  if (name !== undefined) agency.name = name;
  if (description !== undefined) agency.description = description;
  if (website !== undefined) agency.website = website;
  if (email !== undefined) agency.email = email;
  if (phone !== undefined) agency.phone = phone;
  if (address !== undefined) {
    agency.address = { ...agency.address, ...address };
  }
  
  await agency.save();
  
  res.json({
    success: true,
    message: 'Agency profile updated successfully',
    data: { agency }
  });
}));

// @route   GET /api/agencies/settings
// @desc    Get agency settings
// @access  Private (Agency only)
router.get('/settings', asyncHandler(async (req, res) => {
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  res.json({
    success: true,
    data: { 
      settings: agency.settings,
      subscription: agency.subscription
    }
  });
}));

// @route   PUT /api/agencies/settings
// @desc    Update agency settings
// @access  Private (Agency Admin only)
router.put('/settings', requireAgencyAdmin, [
  body('timezone').optional().isString().withMessage('Timezone must be a string'),
  body('brandColors.primary').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Primary color must be a valid hex color'),
  body('brandColors.secondary').optional().matches(/^#[0-9A-F]{6}$/i).withMessage('Secondary color must be a valid hex color'),
  body('logo').optional().isURL().withMessage('Logo must be a valid URL'),
  body('autoApprovalRequired').optional().isBoolean().withMessage('Auto approval required must be a boolean')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const {
    timezone,
    defaultPostingTimes,
    brandColors,
    logo,
    autoApprovalRequired
  } = req.body;
  
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  // Update settings
  if (timezone !== undefined) {
    agency.settings.timezone = timezone;
  }
  
  if (defaultPostingTimes !== undefined) {
    agency.settings.defaultPostingTimes = defaultPostingTimes;
  }
  
  if (brandColors !== undefined) {
    agency.settings.brandColors = {
      ...agency.settings.brandColors,
      ...brandColors
    };
  }
  
  if (logo !== undefined) {
    agency.settings.logo = logo;
  }
  
  if (autoApprovalRequired !== undefined) {
    agency.settings.autoApprovalRequired = autoApprovalRequired;
  }
  
  await agency.save();
  
  res.json({
    success: true,
    message: 'Agency settings updated successfully',
    data: { settings: agency.settings }
  });
}));

// @route   GET /api/agencies/subscription
// @desc    Get subscription details
// @access  Private (Agency only)
router.get('/subscription', asyncHandler(async (req, res) => {
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  // Get current usage
  const User = require('../models/User');
  const Client = require('../models/Client');
  const Post = require('../models/Post');
  
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  
  const [userCount, clientCount, postsThisMonth] = await Promise.all([
    User.countDocuments({ tenantId: req.tenantId }),
    Client.countDocuments({ tenantId: req.tenantId }),
    Post.countDocuments({
      tenantId: req.tenantId,
      createdAt: { $gte: startOfMonth }
    })
  ]);
  
  const subscription = {
    ...agency.subscription,
    usage: {
      users: userCount,
      clients: clientCount,
      postsThisMonth
    },
    limits: {
      users: agency.subscription.maxUsers,
      clients: agency.subscription.maxClients,
      postsPerMonth: agency.subscription.maxPostsPerMonth
    }
  };
  
  res.json({
    success: true,
    data: { subscription }
  });
}));

// @route   POST /api/agencies/upgrade
// @desc    Upgrade subscription (stub implementation)
// @access  Private (Agency Admin only)
router.post('/upgrade', requireAgencyAdmin, [
  body('plan').isIn(['basic', 'professional', 'enterprise']).withMessage('Valid plan is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { plan } = req.body;
  
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  // Plan limits
  const planLimits = {
    basic: {
      maxClients: 5,
      maxUsers: 3,
      maxPostsPerMonth: 100
    },
    professional: {
      maxClients: 25,
      maxUsers: 10,
      maxPostsPerMonth: 500
    },
    enterprise: {
      maxClients: 100,
      maxUsers: 50,
      maxPostsPerMonth: 2000
    }
  };
  
  // Update subscription
  agency.subscription.plan = plan;
  agency.subscription.maxClients = planLimits[plan].maxClients;
  agency.subscription.maxUsers = planLimits[plan].maxUsers;
  agency.subscription.maxPostsPerMonth = planLimits[plan].maxPostsPerMonth;
  agency.subscription.status = 'active';
  agency.subscription.startDate = new Date();
  
  // In a real implementation, this would:
  // 1. Process payment through Stripe/PayPal
  // 2. Update billing information
  // 3. Send confirmation email
  
  await agency.save();
  
  res.json({
    success: true,
    message: `Successfully upgraded to ${plan} plan`,
    data: { subscription: agency.subscription }
  });
}));

// @route   GET /api/agencies/stats
// @desc    Get agency statistics
// @access  Private (Agency only)
router.get('/stats', asyncHandler(async (req, res) => {
  const { period = '30' } = req.query; // days
  
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (!agency) {
    return res.status(404).json({
      success: false,
      message: 'Agency not found'
    });
  }
  
  const User = require('../models/User');
  const Client = require('../models/Client');
  const Post = require('../models/Post');
  const SocialAccount = require('../models/SocialAccount');
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));
  
  const [
    totalUsers,
    totalClients,
    totalSocialAccounts,
    totalPosts,
    recentPosts,
    activeClients,
    postsByStatus
  ] = await Promise.all([
    User.countDocuments({ tenantId: req.tenantId }),
    Client.countDocuments({ tenantId: req.tenantId }),
    SocialAccount.countDocuments({ tenantId: req.tenantId }),
    Post.countDocuments({ tenantId: req.tenantId }),
    Post.countDocuments({ 
      tenantId: req.tenantId,
      createdAt: { $gte: startDate }
    }),
    Client.countDocuments({ 
      tenantId: req.tenantId,
      status: 'active'
    }),
    Post.aggregate([
      { $match: { tenantId: req.tenantId } },
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);
  
  // Get top performing posts
  const topPosts = await Post.find({ tenantId: req.tenantId })
    .sort({ 'analytics.totalEngagement': -1 })
    .limit(5)
    .populate('clientId', 'name')
    .select('title content.text analytics clientId createdAt');
  
  // Get platform breakdown
  const platformBreakdown = await SocialAccount.aggregate([
    { $match: { tenantId: req.tenantId } },
    { $group: { _id: '$platform', count: { $sum: 1 } } }
  ]);
  
  const stats = {
    overview: {
      totalUsers,
      totalClients,
      activeClients,
      totalSocialAccounts,
      totalPosts,
      recentPosts
    },
    postsByStatus: postsByStatus.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    platformBreakdown: platformBreakdown.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {}),
    topPosts: topPosts.map(post => ({
      id: post._id,
      title: post.title || 'Untitled',
      content: post.content.text.substring(0, 100) + '...',
      client: post.clientId?.name || 'Unknown',
      engagement: post.analytics?.totalEngagement || 0,
      createdAt: post.createdAt
    })),
    subscription: {
      plan: agency.subscription.plan,
      usage: {
        users: totalUsers,
        clients: totalClients,
        usersPercentage: Math.round((totalUsers / agency.subscription.maxUsers) * 100),
        clientsPercentage: Math.round((totalClients / agency.subscription.maxClients) * 100)
      }
    }
  };
  
  res.json({
    success: true,
    data: { stats }
  });
}));

// @route   GET /api/agencies/team-performance
// @desc    Get team performance metrics
// @access  Private (Agency Admin only)
router.get('/team-performance', requireAgencyAdmin, asyncHandler(async (req, res) => {
  const { period = '30' } = req.query;
  
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - parseInt(period));
  
  const User = require('../models/User');
  const Post = require('../models/Post');
  
  // Get team members
  const teamMembers = await User.find({ 
    tenantId: req.tenantId,
    isActive: true
  }).select('firstName lastName email role');
  
  // Get posts created by each team member
  const teamPerformance = await Promise.all(
    teamMembers.map(async (member) => {
      const [totalPosts, recentPosts, publishedPosts] = await Promise.all([
        Post.countDocuments({ 
          tenantId: req.tenantId,
          authorId: member._id
        }),
        Post.countDocuments({ 
          tenantId: req.tenantId,
          authorId: member._id,
          createdAt: { $gte: startDate }
        }),
        Post.countDocuments({ 
          tenantId: req.tenantId,
          authorId: member._id,
          status: 'published'
        })
      ]);
      
      return {
        user: {
          id: member._id,
          name: `${member.firstName} ${member.lastName}`,
          email: member.email,
          role: member.role
        },
        metrics: {
          totalPosts,
          recentPosts,
          publishedPosts,
          publishRate: totalPosts > 0 ? Math.round((publishedPosts / totalPosts) * 100) : 0
        }
      };
    })
  );
  
  res.json({
    success: true,
    data: { teamPerformance }
  });
}));

// @route   POST /api/agencies/invite-admin
// @desc    Invite another admin (for enterprise plans)
// @access  Private (Agency Admin only)
router.post('/invite-admin', requireAgencyAdmin, [
  body('email').isEmail().normalizeEmail().withMessage('Valid email is required'),
  body('firstName').trim().notEmpty().withMessage('First name is required'),
  body('lastName').trim().notEmpty().withMessage('Last name is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const agency = await Agency.findOne({ tenantId: req.tenantId });
  
  if (agency.subscription.plan !== 'enterprise') {
    return res.status(403).json({
      success: false,
      message: 'Multiple admins are only available on enterprise plans'
    });
  }
  
  const { email, firstName, lastName } = req.body;
  
  const User = require('../models/User');
  
  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User already exists with this email'
    });
  }
  
  // Create new admin user
  const user = new User({
    email,
    firstName,
    lastName,
    userType: 'agency',
    role: 'admin',
    tenantId: req.tenantId,
    agencyId: agency._id,
    isEmailVerified: false
  });
  
  await user.save();
  
  // In a real implementation, send invitation email here
  console.log(`Admin invitation sent to ${email}`);
  
  res.status(201).json({
    success: true,
    message: 'Admin invitation sent successfully',
    data: { user: user.toJSON() }
  });
}));

module.exports = router;