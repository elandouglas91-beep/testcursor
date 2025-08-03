const express = require('express');
const { body, validationResult } = require('express-validator');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const Client = require('../models/Client');
const { asyncHandler } = require('../middleware/errorHandler');
const { 
  verifyToken, 
  ensureTenantIsolation, 
  requireClientAccess,
  checkSubscriptionLimits 
} = require('../middleware/auth');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// @route   GET /api/posts
// @desc    Get posts with filtering and pagination
// @access  Private
router.get('/', asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 10, 
    status, 
    clientId, 
    platform, 
    category,
    startDate,
    endDate,
    search
  } = req.query;
  
  const skip = (page - 1) * limit;
  
  // Build query based on user type and permissions
  let query = { tenantId: req.tenantId };
  
  if (req.user.userType === 'individual') {
    // Individual users only see their own posts
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else {
    // Agency users - check permissions
    if (req.user.role !== 'admin' && clientId) {
      // Non-admin users can only see posts for clients they're assigned to
      const client = await Client.findOne({
        _id: clientId,
        tenantId: req.tenantId
      });
      
      if (!client || !client.isUserAssigned(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied to client posts'
        });
      }
    }
  }
  
  // Apply filters
  if (status) query.status = status;
  if (clientId) query.clientId = clientId;
  if (category) query.category = category;
  
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) query.createdAt.$gte = new Date(startDate);
    if (endDate) query.createdAt.$lte = new Date(endDate);
  }
  
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { 'content.text': { $regex: search, $options: 'i' } }
    ];
  }
  
  if (platform) {
    query['targetAccounts.platform'] = platform;
  }
  
  const [posts, total] = await Promise.all([
    Post.find(query)
      .populate('authorId', 'firstName lastName email')
      .populate('clientId', 'name')
      .populate('targetAccounts.socialAccountId', 'platform username displayName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Post.countDocuments(query)
  ]);
  
  res.json({
    success: true,
    data: {
      posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
}));

// @route   GET /api/posts/:id
// @desc    Get single post
// @access  Private
router.get('/:id', asyncHandler(async (req, res) => {
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  })
    .populate('authorId', 'firstName lastName email')
    .populate('clientId', 'name')
    .populate('targetAccounts.socialAccountId', 'platform username displayName')
    .populate('approval.approvedBy', 'firstName lastName')
    .populate('approval.rejectedBy', 'firstName lastName');
  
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
    // Check if user has access to this client
    const client = await Client.findById(post.clientId);
    if (!client || !client.isUserAssigned(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
  }
  
  res.json({
    success: true,
    data: { post }
  });
}));

// @route   POST /api/posts
// @desc    Create new post
// @access  Private
router.post('/', checkSubscriptionLimits('posts'), [
  body('content.text').notEmpty().withMessage('Post content is required'),
  body('targetAccounts').isArray({ min: 1 }).withMessage('At least one target account is required'),
  body('targetAccounts.*.socialAccountId').isMongoId().withMessage('Valid social account ID is required'),
  body('targetAccounts.*.platform').isIn(['facebook', 'twitter', 'instagram', 'linkedin', 'youtube', 'tiktok', 'pinterest']).withMessage('Valid platform is required')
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
    title,
    content,
    media,
    targetAccounts,
    scheduling,
    category,
    tags,
    clientId
  } = req.body;
  
  // Validate target accounts belong to the tenant
  const accountIds = targetAccounts.map(ta => ta.socialAccountId);
  const socialAccounts = await SocialAccount.find({
    _id: { $in: accountIds },
    tenantId: req.tenantId
  });
  
  if (socialAccounts.length !== accountIds.length) {
    return res.status(400).json({
      success: false,
      message: 'One or more social accounts not found or access denied'
    });
  }
  
  // Determine ownership
  let ownerType, ownerId, ownerModel;
  
  if (req.user.userType === 'individual') {
    ownerType = 'user';
    ownerId = req.user._id;
    ownerModel = 'User';
  } else {
    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: 'Client ID is required for agency posts'
      });
    }
    
    // Verify client access
    const client = await Client.findOne({
      _id: clientId,
      tenantId: req.tenantId
    });
    
    if (!client) {
      return res.status(404).json({
        success: false,
        message: 'Client not found'
      });
    }
    
    if (req.user.role !== 'admin' && !client.isUserAssigned(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied to client'
      });
    }
    
    ownerType = 'client';
    ownerId = clientId;
    ownerModel = 'Client';
  }
  
  // Check if approval is required
  let approvalRequired = false;
  if (ownerType === 'client') {
    const client = await Client.findById(clientId);
    approvalRequired = client.settings.autoApprovalRequired;
  }
  
  const post = new Post({
    title,
    content,
    media: media || [],
    tenantId: req.tenantId,
    ownerType,
    ownerId,
    ownerModel,
    clientId: ownerType === 'client' ? clientId : undefined,
    authorId: req.user._id,
    targetAccounts: targetAccounts.map(ta => ({
      socialAccountId: ta.socialAccountId,
      platform: ta.platform,
      platformSpecific: ta.platformSpecific || {}
    })),
    scheduling: scheduling || {},
    category: category || 'other',
    tags: tags || [],
    approval: {
      required: approvalRequired
    },
    status: approvalRequired ? 'pending_approval' : 'draft'
  });
  
  await post.save();
  
  // Populate the saved post
  const populatedPost = await Post.findById(post._id)
    .populate('authorId', 'firstName lastName email')
    .populate('clientId', 'name')
    .populate('targetAccounts.socialAccountId', 'platform username displayName');
  
  res.status(201).json({
    success: true,
    message: 'Post created successfully',
    data: { post: populatedPost }
  });
}));

// @route   PUT /api/posts/:id
// @desc    Update post
// @access  Private
router.put('/:id', asyncHandler(async (req, res) => {
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  // Check edit permissions
  if (!post.canBeEditedBy(req.user._id, req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Permission denied to edit this post'
    });
  }
  
  const {
    title,
    content,
    media,
    targetAccounts,
    scheduling,
    category,
    tags
  } = req.body;
  
  // Store previous content for edit history
  const previousContent = {
    title: post.title,
    content: post.content,
    media: post.media,
    targetAccounts: post.targetAccounts
  };
  
  // Update fields
  if (title !== undefined) post.title = title;
  if (content !== undefined) post.content = content;
  if (media !== undefined) post.media = media;
  if (targetAccounts !== undefined) post.targetAccounts = targetAccounts;
  if (scheduling !== undefined) post.scheduling = scheduling;
  if (category !== undefined) post.category = category;
  if (tags !== undefined) post.tags = tags;
  
  // Add to edit history
  post.addToEditHistory(req.user._id, 'Post updated', previousContent);
  
  // Reset approval if content changed and approval was required
  if (post.approval.required && (content !== undefined || targetAccounts !== undefined)) {
    post.status = 'pending_approval';
    post.approval.approvedBy = undefined;
    post.approval.approvedAt = undefined;
  }
  
  await post.save();
  
  const updatedPost = await Post.findById(post._id)
    .populate('authorId', 'firstName lastName email')
    .populate('clientId', 'name')
    .populate('targetAccounts.socialAccountId', 'platform username displayName');
  
  res.json({
    success: true,
    message: 'Post updated successfully',
    data: { post: updatedPost }
  });
}));

// @route   DELETE /api/posts/:id
// @desc    Delete post
// @access  Private
router.delete('/:id', asyncHandler(async (req, res) => {
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  // Check delete permissions
  const canDelete = post.authorId.toString() === req.user._id.toString() || 
                   req.user.role === 'admin';
  
  if (!canDelete) {
    return res.status(403).json({
      success: false,
      message: 'Permission denied to delete this post'
    });
  }
  
  // Can't delete published posts
  if (post.status === 'published') {
    return res.status(400).json({
      success: false,
      message: 'Cannot delete published posts'
    });
  }
  
  await Post.findByIdAndDelete(post._id);
  
  res.json({
    success: true,
    message: 'Post deleted successfully'
  });
}));

// @route   POST /api/posts/:id/approve
// @desc    Approve post
// @access  Private
router.post('/:id/approve', asyncHandler(async (req, res) => {
  const { approvalNotes } = req.body;
  
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  if (!post.canBeApprovedBy(req.user._id, req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Permission denied to approve this post'
    });
  }
  
  if (post.status !== 'pending_approval') {
    return res.status(400).json({
      success: false,
      message: 'Post is not pending approval'
    });
  }
  
  post.status = 'approved';
  post.approval.approvedBy = req.user._id;
  post.approval.approvedAt = new Date();
  post.approval.approvalNotes = approvalNotes;
  
  await post.save();
  
  const updatedPost = await Post.findById(post._id)
    .populate('authorId', 'firstName lastName email')
    .populate('approval.approvedBy', 'firstName lastName');
  
  res.json({
    success: true,
    message: 'Post approved successfully',
    data: { post: updatedPost }
  });
}));

// @route   POST /api/posts/:id/reject
// @desc    Reject post
// @access  Private
router.post('/:id/reject', [
  body('rejectionReason').notEmpty().withMessage('Rejection reason is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { rejectionReason } = req.body;
  
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  if (!post.canBeApprovedBy(req.user._id, req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'Permission denied to reject this post'
    });
  }
  
  post.status = 'draft';
  post.approval.rejectedBy = req.user._id;
  post.approval.rejectedAt = new Date();
  post.approval.rejectionReason = rejectionReason;
  
  await post.save();
  
  const updatedPost = await Post.findById(post._id)
    .populate('authorId', 'firstName lastName email')
    .populate('approval.rejectedBy', 'firstName lastName');
  
  res.json({
    success: true,
    message: 'Post rejected successfully',
    data: { post: updatedPost }
  });
}));

// @route   POST /api/posts/:id/schedule
// @desc    Schedule post for publishing
// @access  Private
router.post('/:id/schedule', [
  body('scheduledFor').isISO8601().withMessage('Valid scheduled date is required')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { scheduledFor, timezone } = req.body;
  
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  // Check if post can be scheduled
  if (post.approval.required && !post.approval.approvedAt) {
    return res.status(400).json({
      success: false,
      message: 'Post must be approved before scheduling'
    });
  }
  
  const scheduledDate = new Date(scheduledFor);
  if (scheduledDate <= new Date()) {
    return res.status(400).json({
      success: false,
      message: 'Scheduled time must be in the future'
    });
  }
  
  post.scheduling.scheduledFor = scheduledDate;
  post.scheduling.timezone = timezone || 'UTC';
  post.status = 'scheduled';
  
  await post.save();
  
  res.json({
    success: true,
    message: 'Post scheduled successfully',
    data: { post }
  });
}));

// @route   POST /api/posts/:id/publish
// @desc    Publish post immediately (stub implementation)
// @access  Private
router.post('/:id/publish', asyncHandler(async (req, res) => {
  const post = await Post.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  }).populate('targetAccounts.socialAccountId');
  
  if (!post) {
    return res.status(404).json({
      success: false,
      message: 'Post not found'
    });
  }
  
  // Check if post can be published
  if (post.approval.required && !post.approval.approvedAt) {
    return res.status(400).json({
      success: false,
      message: 'Post must be approved before publishing'
    });
  }
  
  // Stub implementation - simulate publishing to social platforms
  const publishResults = [];
  
  for (const targetAccount of post.targetAccounts) {
    try {
      // In a real implementation, this would call the actual social media APIs
      const result = await simulatePublish(post, targetAccount);
      
      targetAccount.status = 'published';
      targetAccount.publishedAt = new Date();
      targetAccount.publishedPostId = result.postId;
      
      publishResults.push({
        platform: targetAccount.platform,
        success: true,
        postId: result.postId
      });
    } catch (error) {
      targetAccount.status = 'failed';
      targetAccount.error = error.message;
      
      publishResults.push({
        platform: targetAccount.platform,
        success: false,
        error: error.message
      });
    }
  }
  
  // Update post status
  const allPublished = post.targetAccounts.every(ta => ta.status === 'published');
  const anyFailed = post.targetAccounts.some(ta => ta.status === 'failed');
  
  if (allPublished) {
    post.status = 'published';
    post.publishedAt = new Date();
  } else if (anyFailed) {
    post.status = 'failed';
  }
  
  await post.save();
  
  res.json({
    success: true,
    message: 'Post publishing completed',
    data: { 
      post,
      publishResults
    }
  });
}));

// Stub function to simulate publishing to social platforms
async function simulatePublish(post, targetAccount) {
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, 1000));
  
  // Simulate random success/failure (90% success rate)
  if (Math.random() < 0.9) {
    return {
      postId: `${targetAccount.platform}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };
  } else {
    throw new Error(`Failed to publish to ${targetAccount.platform}`);
  }
}

// @route   GET /api/posts/calendar
// @desc    Get posts in calendar format
// @access  Private
router.get('/calendar', asyncHandler(async (req, res) => {
  const { month, year, clientId } = req.query;
  
  const startDate = new Date(year, month - 1, 1);
  const endDate = new Date(year, month, 0, 23, 59, 59);
  
  let query = {
    tenantId: req.tenantId,
    'scheduling.scheduledFor': {
      $gte: startDate,
      $lte: endDate
    }
  };
  
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else if (clientId) {
    query.clientId = clientId;
  }
  
  const posts = await Post.find(query)
    .populate('clientId', 'name')
    .populate('targetAccounts.socialAccountId', 'platform username')
    .select('title content.text scheduling status targetAccounts clientId')
    .sort({ 'scheduling.scheduledFor': 1 });
  
  res.json({
    success: true,
    data: { posts }
  });
}));

module.exports = router;