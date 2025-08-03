const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/errorHandler');
const { verifyToken, ensureTenantIsolation, requireRole } = require('../middleware/auth');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// @route   GET /api/users/profile
// @desc    Get user profile
// @access  Private
router.get('/profile', asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id)
    .populate('agencyId', 'name email subscription')
    .select('-password');

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  res.json({
    success: true,
    data: { user }
  });
}));

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', [
  body('firstName').optional().trim().isLength({ min: 1 }).withMessage('First name cannot be empty'),
  body('lastName').optional().trim().isLength({ min: 1 }).withMessage('Last name cannot be empty'),
  body('timezone').optional().isString().withMessage('Timezone must be a string'),
  body('avatar').optional().isURL().withMessage('Avatar must be a valid URL')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { firstName, lastName, timezone, avatar } = req.body;
  
  const user = await User.findById(req.user._id);
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Update fields if provided
  if (firstName !== undefined) user.firstName = firstName;
  if (lastName !== undefined) user.lastName = lastName;
  if (timezone !== undefined) user.timezone = timezone;
  if (avatar !== undefined) user.avatar = avatar;

  await user.save();

  // Return updated user without password
  const updatedUser = await User.findById(user._id)
    .populate('agencyId', 'name email subscription')
    .select('-password');

  res.json({
    success: true,
    message: 'Profile updated successfully',
    data: { user: updatedUser }
  });
}));

// @route   GET /api/users/team
// @desc    Get team members (for agencies)
// @access  Private (Agency only)
router.get('/team', asyncHandler(async (req, res) => {
  if (req.user.userType !== 'agency') {
    return res.status(403).json({
      success: false,
      message: 'This endpoint is only available for agency users'
    });
  }

  const { page = 1, limit = 10, search, role } = req.query;
  const skip = (page - 1) * limit;

  // Build query
  const query = { tenantId: req.tenantId };
  
  if (search) {
    query.$or = [
      { firstName: { $regex: search, $options: 'i' } },
      { lastName: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }
  
  if (role) {
    query.role = role;
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select('-password')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    User.countDocuments(query)
  ]);

  res.json({
    success: true,
    data: {
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
}));

// @route   POST /api/users/invite
// @desc    Invite new team member (for agency admins)
// @access  Private (Agency Admin only)
router.post('/invite', requireRole('admin'), [
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('firstName').trim().isLength({ min: 1 }).withMessage('First name is required'),
  body('lastName').trim().isLength({ min: 1 }).withMessage('Last name is required'),
  body('role').isIn(['admin', 'member', 'viewer']).withMessage('Invalid role')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { email, firstName, lastName, role } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User already exists with this email'
    });
  }

  // Create new user (they'll need to set password on first login)
  const user = new User({
    email,
    firstName,
    lastName,
    userType: 'agency',
    role,
    tenantId: req.tenantId,
    agencyId: req.user.agencyId,
    isEmailVerified: false
  });

  await user.save();

  // In a real implementation, send invitation email here
  console.log(`Invitation sent to ${email} for role ${role}`);

  res.status(201).json({
    success: true,
    message: 'Team member invited successfully',
    data: { user: user.toJSON() }
  });
}));

// @route   PUT /api/users/:userId/role
// @desc    Update team member role (for agency admins)
// @access  Private (Agency Admin only)
router.put('/:userId/role', requireRole('admin'), [
  body('role').isIn(['admin', 'member', 'viewer']).withMessage('Invalid role')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }

  const { userId } = req.params;
  const { role } = req.body;

  // Can't change own role
  if (userId === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Cannot change your own role'
    });
  }

  const user = await User.findOne({
    _id: userId,
    tenantId: req.tenantId
  });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  user.role = role;
  await user.save();

  res.json({
    success: true,
    message: 'User role updated successfully',
    data: { user: user.toJSON() }
  });
}));

// @route   DELETE /api/users/:userId
// @desc    Remove team member (for agency admins)
// @access  Private (Agency Admin only)
router.delete('/:userId', requireRole('admin'), asyncHandler(async (req, res) => {
  const { userId } = req.params;

  // Can't delete own account
  if (userId === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: 'Cannot delete your own account'
    });
  }

  const user = await User.findOne({
    _id: userId,
    tenantId: req.tenantId
  });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  // Soft delete - deactivate instead of removing
  user.isActive = false;
  await user.save();

  res.json({
    success: true,
    message: 'User deactivated successfully'
  });
}));

// @route   PUT /api/users/:userId/activate
// @desc    Reactivate team member (for agency admins)
// @access  Private (Agency Admin only)
router.put('/:userId/activate', requireRole('admin'), asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const user = await User.findOne({
    _id: userId,
    tenantId: req.tenantId
  });

  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }

  user.isActive = true;
  await user.save();

  res.json({
    success: true,
    message: 'User activated successfully',
    data: { user: user.toJSON() }
  });
}));

// @route   GET /api/users/activity
// @desc    Get user activity log
// @access  Private
router.get('/activity', asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (page - 1) * limit;

  // In a real implementation, you'd have an activity/audit log model
  // For now, we'll return basic user information
  const user = await User.findById(req.user._id).select('lastLogin createdAt');

  const activity = [
    {
      type: 'login',
      timestamp: user.lastLogin || user.createdAt,
      description: 'Last login'
    },
    {
      type: 'registration',
      timestamp: user.createdAt,
      description: 'Account created'
    }
  ];

  res.json({
    success: true,
    data: {
      activity,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: activity.length,
        pages: 1
      }
    }
  });
}));

// @route   GET /api/users/stats
// @desc    Get user statistics
// @access  Private
router.get('/stats', asyncHandler(async (req, res) => {
  const Post = require('../models/Post');
  const SocialAccount = require('../models/SocialAccount');
  const Client = require('../models/Client');

  const stats = {
    totalPosts: 0,
    scheduledPosts: 0,
    publishedPosts: 0,
    socialAccounts: 0,
    clients: 0
  };

  if (req.user.userType === 'individual') {
    // Individual user stats
    const [posts, socialAccounts] = await Promise.all([
      Post.find({ 
        tenantId: req.tenantId,
        ownerType: 'user',
        ownerId: req.user._id
      }),
      SocialAccount.find({
        tenantId: req.tenantId,
        ownerType: 'user',
        ownerId: req.user._id
      })
    ]);

    stats.totalPosts = posts.length;
    stats.scheduledPosts = posts.filter(p => p.status === 'scheduled').length;
    stats.publishedPosts = posts.filter(p => p.status === 'published').length;
    stats.socialAccounts = socialAccounts.length;
  } else {
    // Agency stats
    const [posts, socialAccounts, clients] = await Promise.all([
      Post.find({ tenantId: req.tenantId }),
      SocialAccount.find({ tenantId: req.tenantId }),
      Client.find({ tenantId: req.tenantId })
    ]);

    stats.totalPosts = posts.length;
    stats.scheduledPosts = posts.filter(p => p.status === 'scheduled').length;
    stats.publishedPosts = posts.filter(p => p.status === 'published').length;
    stats.socialAccounts = socialAccounts.length;
    stats.clients = clients.length;
  }

  res.json({
    success: true,
    data: { stats }
  });
}));

module.exports = router;