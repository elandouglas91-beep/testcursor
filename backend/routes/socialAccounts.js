const express = require('express');
const { body, validationResult } = require('express-validator');
const SocialAccount = require('../models/SocialAccount');
const Client = require('../models/Client');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken, ensureTenantIsolation, requireClientAccess } = require('../middleware/auth');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// @route   GET /api/social-accounts
// @desc    Get social accounts with filtering
// @access  Private
router.get('/', asyncHandler(async (req, res) => {
  const { platform, status, clientId, ownerType } = req.query;
  
  let query = { tenantId: req.tenantId };
  
  // Apply user-specific filtering
  if (req.user.userType === 'individual') {
    query.ownerType = 'user';
    query.ownerId = req.user._id;
  } else {
    // Agency users - filter based on role and client access
    if (req.user.role !== 'admin' && clientId) {
      // Check if user has access to this client
      const client = await Client.findOne({
        _id: clientId,
        tenantId: req.tenantId
      });
      
      if (!client || !client.isUserAssigned(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied to client social accounts'
        });
      }
    }
    
    if (clientId) {
      query.clientId = clientId;
    }
    
    if (ownerType) {
      query.ownerType = ownerType;
    }
  }
  
  // Apply additional filters
  if (platform) query.platform = platform;
  if (status) query.status = status;
  
  const socialAccounts = await SocialAccount.find(query)
    .populate('clientId', 'name')
    .populate('ownerId', 'firstName lastName email name')
    .sort({ createdAt: -1 });
  
  res.json({
    success: true,
    data: { socialAccounts }
  });
}));

// @route   GET /api/social-accounts/:id
// @desc    Get single social account
// @access  Private
router.get('/:id', asyncHandler(async (req, res) => {
  const socialAccount = await SocialAccount.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  })
    .populate('clientId', 'name')
    .populate('ownerId', 'firstName lastName email name');
  
  if (!socialAccount) {
    return res.status(404).json({
      success: false,
      message: 'Social account not found'
    });
  }
  
  // Check access permissions
  if (req.user.userType === 'individual') {
    if (socialAccount.ownerType !== 'user' || socialAccount.ownerId._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
  } else if (req.user.role !== 'admin' && socialAccount.clientId) {
    // Check if user has access to this client
    const client = await Client.findById(socialAccount.clientId);
    if (!client || !client.isUserAssigned(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied'
      });
    }
  }
  
  res.json({
    success: true,
    data: { socialAccount }
  });
}));

// @route   POST /api/social-accounts
// @desc    Connect new social account (stub implementation)
// @access  Private
router.post('/', [
  body('platform').isIn(['facebook', 'twitter', 'instagram', 'linkedin', 'youtube', 'tiktok', 'pinterest']).withMessage('Valid platform is required'),
  body('username').trim().notEmpty().withMessage('Username is required'),
  body('displayName').optional().trim(),
  body('clientId').optional().isMongoId().withMessage('Valid client ID required')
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
    platform,
    username,
    displayName,
    clientId,
    // In a real implementation, these would come from OAuth flow
    platformAccountId,
    accessToken,
    refreshToken,
    profilePicture,
    followerCount,
    bio
  } = req.body;
  
  // Determine ownership
  let ownerType, ownerId, ownerModel;
  
  if (req.user.userType === 'individual') {
    if (clientId) {
      return res.status(400).json({
        success: false,
        message: 'Individual users cannot specify client ID'
      });
    }
    
    ownerType = 'user';
    ownerId = req.user._id;
    ownerModel = 'User';
  } else {
    if (!clientId) {
      return res.status(400).json({
        success: false,
        message: 'Client ID is required for agency accounts'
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
  
  // Check if account already exists
  const existingAccount = await SocialAccount.findOne({
    platform,
    platformAccountId: platformAccountId || `stub_${username}_${Date.now()}`,
    tenantId: req.tenantId
  });
  
  if (existingAccount) {
    return res.status(400).json({
      success: false,
      message: 'Social account already connected'
    });
  }
  
  // Set platform-specific permissions and limits
  const platformDefaults = getPlatformDefaults(platform);
  
  const socialAccount = new SocialAccount({
    platform,
    platformAccountId: platformAccountId || `stub_${username}_${Date.now()}`,
    username,
    displayName: displayName || username,
    tenantId: req.tenantId,
    ownerType,
    ownerId,
    ownerModel,
    clientId: ownerType === 'client' ? clientId : undefined,
    accessToken: accessToken || 'stub_access_token',
    refreshToken: refreshToken || 'stub_refresh_token',
    profilePicture: profilePicture || '',
    followerCount: followerCount || 0,
    bio: bio || '',
    permissions: platformDefaults.permissions,
    status: 'connected',
    connectedAt: new Date()
  });
  
  await socialAccount.save();
  
  const populatedAccount = await SocialAccount.findById(socialAccount._id)
    .populate('clientId', 'name')
    .populate('ownerId', 'firstName lastName email name');
  
  res.status(201).json({
    success: true,
    message: 'Social account connected successfully',
    data: { socialAccount: populatedAccount }
  });
}));

// @route   PUT /api/social-accounts/:id
// @desc    Update social account settings
// @access  Private
router.put('/:id', asyncHandler(async (req, res) => {
  const socialAccount = await SocialAccount.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!socialAccount) {
    return res.status(404).json({
      success: false,
      message: 'Social account not found'
    });
  }
  
  // Check permissions
  let hasAccess = false;
  
  if (req.user.userType === 'individual') {
    hasAccess = socialAccount.ownerType === 'user' && 
                socialAccount.ownerId.toString() === req.user._id.toString();
  } else {
    hasAccess = req.user.role === 'admin' || 
                (socialAccount.clientId && 
                 await Client.findById(socialAccount.clientId)
                   .then(client => client && client.isUserAssigned(req.user._id)));
  }
  
  if (!hasAccess) {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }
  
  const {
    displayName,
    defaultSchedule,
    permissions
  } = req.body;
  
  // Update allowed fields
  if (displayName !== undefined) {
    socialAccount.displayName = displayName;
  }
  
  if (defaultSchedule !== undefined) {
    socialAccount.defaultSchedule = {
      ...socialAccount.defaultSchedule,
      ...defaultSchedule
    };
  }
  
  if (permissions !== undefined) {
    socialAccount.permissions = {
      ...socialAccount.permissions,
      ...permissions
    };
  }
  
  await socialAccount.save();
  
  const updatedAccount = await SocialAccount.findById(socialAccount._id)
    .populate('clientId', 'name')
    .populate('ownerId', 'firstName lastName email name');
  
  res.json({
    success: true,
    message: 'Social account updated successfully',
    data: { socialAccount: updatedAccount }
  });
}));

// @route   DELETE /api/social-accounts/:id
// @desc    Disconnect social account
// @access  Private
router.delete('/:id', asyncHandler(async (req, res) => {
  const socialAccount = await SocialAccount.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!socialAccount) {
    return res.status(404).json({
      success: false,
      message: 'Social account not found'
    });
  }
  
  // Check permissions
  let hasAccess = false;
  
  if (req.user.userType === 'individual') {
    hasAccess = socialAccount.ownerType === 'user' && 
                socialAccount.ownerId.toString() === req.user._id.toString();
  } else {
    hasAccess = req.user.role === 'admin' || 
                (socialAccount.clientId && 
                 await Client.findById(socialAccount.clientId)
                   .then(client => client && client.isUserAssigned(req.user._id)));
  }
  
  if (!hasAccess) {
    return res.status(403).json({
      success: false,
      message: 'Access denied'
    });
  }
  
  // Check if account is being used in scheduled posts
  const Post = require('../models/Post');
  const scheduledPosts = await Post.countDocuments({
    tenantId: req.tenantId,
    'targetAccounts.socialAccountId': socialAccount._id,
    status: { $in: ['scheduled', 'pending_approval', 'approved'] }
  });
  
  if (scheduledPosts > 0) {
    return res.status(400).json({
      success: false,
      message: `Cannot disconnect account. ${scheduledPosts} scheduled posts are using this account.`
    });
  }
  
  await SocialAccount.findByIdAndDelete(socialAccount._id);
  
  res.json({
    success: true,
    message: 'Social account disconnected successfully'
  });
}));

// @route   POST /api/social-accounts/:id/refresh
// @desc    Refresh social account connection (stub implementation)
// @access  Private
router.post('/:id/refresh', asyncHandler(async (req, res) => {
  const socialAccount = await SocialAccount.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!socialAccount) {
    return res.status(404).json({
      success: false,
      message: 'Social account not found'
    });
  }
  
  // In a real implementation, this would:
  // 1. Use the refresh token to get a new access token
  // 2. Update account metadata (follower count, etc.)
  // 3. Verify the connection is still valid
  
  // Stub implementation
  socialAccount.lastConnectionCheck = new Date();
  socialAccount.status = 'connected';
  
  // Simulate updating follower count
  socialAccount.followerCount = Math.floor(Math.random() * 10000) + 1000;
  
  await socialAccount.save();
  
  res.json({
    success: true,
    message: 'Social account refreshed successfully',
    data: { socialAccount }
  });
}));

// @route   GET /api/social-accounts/:id/analytics
// @desc    Get social account analytics (stub implementation)
// @access  Private
router.get('/:id/analytics', asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;
  
  const socialAccount = await SocialAccount.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!socialAccount) {
    return res.status(404).json({
      success: false,
      message: 'Social account not found'
    });
  }
  
  // Stub analytics data
  const analytics = {
    period: {
      startDate: startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
      endDate: endDate || new Date().toISOString()
    },
    metrics: {
      followers: socialAccount.followerCount,
      followersGrowth: Math.floor(Math.random() * 200) - 100,
      posts: Math.floor(Math.random() * 50) + 10,
      engagement: Math.floor(Math.random() * 1000) + 100,
      reach: Math.floor(Math.random() * 10000) + 1000,
      impressions: Math.floor(Math.random() * 20000) + 5000
    },
    topPosts: [
      {
        id: 'post_1',
        content: 'Sample post content...',
        engagement: Math.floor(Math.random() * 500) + 50,
        publishedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      }
    ],
    bestPostingTimes: [
      { day: 'monday', hour: 9, engagementRate: 4.2 },
      { day: 'wednesday', hour: 14, engagementRate: 3.8 },
      { day: 'friday', hour: 17, engagementRate: 5.1 }
    ]
  };
  
  res.json({
    success: true,
    data: { analytics }
  });
}));

// Helper function to get platform-specific defaults
function getPlatformDefaults(platform) {
  const defaults = {
    facebook: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video', 'link'],
        maxVideoSize: 4000, // MB
        maxImageSize: 10, // MB
        characterLimit: 63206
      }
    },
    twitter: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video'],
        maxVideoSize: 512, // MB
        maxImageSize: 5, // MB
        characterLimit: 280
      }
    },
    instagram: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['image', 'video', 'story', 'reel', 'carousel'],
        maxVideoSize: 4000, // MB
        maxImageSize: 30, // MB
        characterLimit: 2200
      }
    },
    linkedin: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video', 'link'],
        maxVideoSize: 5000, // MB
        maxImageSize: 20, // MB
        characterLimit: 3000
      }
    },
    youtube: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['video'],
        maxVideoSize: 128000, // MB (128GB)
        characterLimit: 5000
      }
    },
    tiktok: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: false,
        supportedContentTypes: ['video'],
        maxVideoSize: 287, // MB
        characterLimit: 150
      }
    },
    pinterest: {
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['image', 'video'],
        maxVideoSize: 2000, // MB
        maxImageSize: 20, // MB
        characterLimit: 500
      }
    }
  };
  
  return defaults[platform] || defaults.facebook;
}

module.exports = router;