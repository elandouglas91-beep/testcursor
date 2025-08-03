const express = require('express');
const { body, validationResult } = require('express-validator');
const Client = require('../models/Client');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/errorHandler');
const { 
  verifyToken, 
  ensureTenantIsolation, 
  requireRole,
  checkSubscriptionLimits 
} = require('../middleware/auth');

const router = express.Router();

// Apply authentication and tenant isolation to all routes
router.use(verifyToken);
router.use(ensureTenantIsolation);

// Middleware to ensure only agency users can access client routes
router.use((req, res, next) => {
  if (req.user.userType !== 'agency') {
    return res.status(403).json({
      success: false,
      message: 'Client management is only available for agency accounts'
    });
  }
  next();
});

// @route   GET /api/clients
// @desc    Get clients with filtering and pagination
// @access  Private (Agency only)
router.get('/', asyncHandler(async (req, res) => {
  const { 
    page = 1, 
    limit = 10, 
    search, 
    status, 
    industry,
    assignedToMe 
  } = req.query;
  
  const skip = (page - 1) * limit;
  
  let query = { tenantId: req.tenantId };
  
  // Non-admin users only see clients they're assigned to
  if (req.user.role !== 'admin' || assignedToMe === 'true') {
    query['assignedUsers.userId'] = req.user._id;
  }
  
  // Apply filters
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } },
      { 'contactPerson.name': { $regex: search, $options: 'i' } },
      { 'contactPerson.email': { $regex: search, $options: 'i' } }
    ];
  }
  
  if (status) query.status = status;
  if (industry) query.industry = industry;
  
  const [clients, total] = await Promise.all([
    Client.find(query)
      .populate('assignedUsers.userId', 'firstName lastName email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit)),
    Client.countDocuments(query)
  ]);
  
  res.json({
    success: true,
    data: {
      clients,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
}));

// @route   GET /api/clients/:id
// @desc    Get single client
// @access  Private (Agency only)
router.get('/:id', asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  }).populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  // Check access permissions
  if (req.user.role !== 'admin' && !client.isUserAssigned(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this client'
    });
  }
  
  res.json({
    success: true,
    data: { client }
  });
}));

// @route   POST /api/clients
// @desc    Create new client
// @access  Private (Agency Admin only)
router.post('/', requireRole('admin'), checkSubscriptionLimits('clients'), [
  body('name').trim().notEmpty().withMessage('Client name is required'),
  body('contactPerson.name').optional().trim(),
  body('contactPerson.email').optional().isEmail().withMessage('Valid contact email required'),
  body('industry').optional().trim(),
  body('website').optional().isURL().withMessage('Valid website URL required')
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
    industry,
    website,
    contactPerson,
    branding,
    settings,
    contractStartDate,
    contractEndDate,
    monthlyBudget,
    tags,
    notes
  } = req.body;
  
  const client = new Client({
    name,
    description,
    industry,
    website,
    contactPerson: contactPerson || {},
    branding: branding || {},
    settings: {
      timezone: 'UTC',
      autoApprovalRequired: true,
      contentCategories: [],
      ...settings
    },
    tenantId: req.tenantId,
    agencyId: req.user.agencyId,
    assignedUsers: [{
      userId: req.user._id,
      role: 'manager',
      permissions: {
        canCreate: true,
        canEdit: true,
        canApprove: true,
        canPublish: true
      }
    }],
    contractStartDate: contractStartDate ? new Date(contractStartDate) : undefined,
    contractEndDate: contractEndDate ? new Date(contractEndDate) : undefined,
    monthlyBudget,
    tags: tags || [],
    notes
  });
  
  await client.save();
  
  const populatedClient = await Client.findById(client._id)
    .populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  res.status(201).json({
    success: true,
    message: 'Client created successfully',
    data: { client: populatedClient }
  });
}));

// @route   PUT /api/clients/:id
// @desc    Update client
// @access  Private (Agency Admin or assigned user with edit permissions)
router.put('/:id', asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  // Check permissions
  const canEdit = req.user.role === 'admin' || 
                 client.canUserPerformAction(req.user._id, 'edit');
  
  if (!canEdit) {
    return res.status(403).json({
      success: false,
      message: 'Permission denied to edit this client'
    });
  }
  
  const {
    name,
    description,
    industry,
    website,
    contactPerson,
    branding,
    settings,
    status,
    contractStartDate,
    contractEndDate,
    monthlyBudget,
    tags,
    notes
  } = req.body;
  
  // Update fields
  if (name !== undefined) client.name = name;
  if (description !== undefined) client.description = description;
  if (industry !== undefined) client.industry = industry;
  if (website !== undefined) client.website = website;
  if (contactPerson !== undefined) {
    client.contactPerson = { ...client.contactPerson, ...contactPerson };
  }
  if (branding !== undefined) {
    client.branding = { ...client.branding, ...branding };
  }
  if (settings !== undefined) {
    client.settings = { ...client.settings, ...settings };
  }
  if (status !== undefined) client.status = status;
  if (contractStartDate !== undefined) {
    client.contractStartDate = contractStartDate ? new Date(contractStartDate) : undefined;
  }
  if (contractEndDate !== undefined) {
    client.contractEndDate = contractEndDate ? new Date(contractEndDate) : undefined;
  }
  if (monthlyBudget !== undefined) client.monthlyBudget = monthlyBudget;
  if (tags !== undefined) client.tags = tags;
  if (notes !== undefined) client.notes = notes;
  
  await client.save();
  
  const updatedClient = await Client.findById(client._id)
    .populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  res.json({
    success: true,
    message: 'Client updated successfully',
    data: { client: updatedClient }
  });
}));

// @route   DELETE /api/clients/:id
// @desc    Delete client
// @access  Private (Agency Admin only)
router.delete('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  // Check if client has associated data
  const SocialAccount = require('../models/SocialAccount');
  const Post = require('../models/Post');
  
  const [socialAccounts, posts] = await Promise.all([
    SocialAccount.countDocuments({ clientId: client._id }),
    Post.countDocuments({ clientId: client._id })
  ]);
  
  if (socialAccounts > 0 || posts > 0) {
    return res.status(400).json({
      success: false,
      message: `Cannot delete client. Client has ${socialAccounts} social accounts and ${posts} posts. Please remove these first or set client status to inactive.`
    });
  }
  
  await Client.findByIdAndDelete(client._id);
  
  res.json({
    success: true,
    message: 'Client deleted successfully'
  });
}));

// @route   POST /api/clients/:id/assign-user
// @desc    Assign user to client
// @access  Private (Agency Admin only)
router.post('/:id/assign-user', requireRole('admin'), [
  body('userId').isMongoId().withMessage('Valid user ID is required'),
  body('role').isIn(['manager', 'creator', 'approver']).withMessage('Valid role is required'),
  body('permissions').optional().isObject().withMessage('Permissions must be an object')
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  
  const { userId, role, permissions } = req.body;
  
  const [client, user] = await Promise.all([
    Client.findOne({ _id: req.params.id, tenantId: req.tenantId }),
    User.findOne({ _id: userId, tenantId: req.tenantId })
  ]);
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  if (!user) {
    return res.status(404).json({
      success: false,
      message: 'User not found'
    });
  }
  
  // Check if user is already assigned
  if (client.isUserAssigned(userId)) {
    return res.status(400).json({
      success: false,
      message: 'User is already assigned to this client'
    });
  }
  
  // Default permissions based on role
  const defaultPermissions = {
    manager: { canCreate: true, canEdit: true, canApprove: true, canPublish: true },
    creator: { canCreate: true, canEdit: true, canApprove: false, canPublish: false },
    approver: { canCreate: false, canEdit: false, canApprove: true, canPublish: true }
  };
  
  client.assignedUsers.push({
    userId,
    role,
    permissions: permissions || defaultPermissions[role]
  });
  
  await client.save();
  
  const updatedClient = await Client.findById(client._id)
    .populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  res.json({
    success: true,
    message: 'User assigned to client successfully',
    data: { client: updatedClient }
  });
}));

// @route   PUT /api/clients/:id/users/:userId
// @desc    Update user assignment for client
// @access  Private (Agency Admin only)
router.put('/:id/users/:userId', requireRole('admin'), [
  body('role').optional().isIn(['manager', 'creator', 'approver']).withMessage('Valid role is required'),
  body('permissions').optional().isObject().withMessage('Permissions must be an object')
], asyncHandler(async (req, res) => {
  const { role, permissions } = req.body;
  
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  const userAssignment = client.assignedUsers.find(
    assignment => assignment.userId.toString() === req.params.userId
  );
  
  if (!userAssignment) {
    return res.status(404).json({
      success: false,
      message: 'User is not assigned to this client'
    });
  }
  
  // Update assignment
  if (role !== undefined) userAssignment.role = role;
  if (permissions !== undefined) {
    userAssignment.permissions = { ...userAssignment.permissions, ...permissions };
  }
  
  await client.save();
  
  const updatedClient = await Client.findById(client._id)
    .populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  res.json({
    success: true,
    message: 'User assignment updated successfully',
    data: { client: updatedClient }
  });
}));

// @route   DELETE /api/clients/:id/users/:userId
// @desc    Remove user from client
// @access  Private (Agency Admin only)
router.delete('/:id/users/:userId', requireRole('admin'), asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  const userIndex = client.assignedUsers.findIndex(
    assignment => assignment.userId.toString() === req.params.userId
  );
  
  if (userIndex === -1) {
    return res.status(404).json({
      success: false,
      message: 'User is not assigned to this client'
    });
  }
  
  // Can't remove the last manager
  const managers = client.assignedUsers.filter(assignment => assignment.role === 'manager');
  if (managers.length === 1 && managers[0].userId.toString() === req.params.userId) {
    return res.status(400).json({
      success: false,
      message: 'Cannot remove the last manager from client'
    });
  }
  
  client.assignedUsers.splice(userIndex, 1);
  await client.save();
  
  const updatedClient = await Client.findById(client._id)
    .populate('assignedUsers.userId', 'firstName lastName email avatar');
  
  res.json({
    success: true,
    message: 'User removed from client successfully',
    data: { client: updatedClient }
  });
}));

// @route   GET /api/clients/:id/stats
// @desc    Get client statistics
// @access  Private (Agency users with client access)
router.get('/:id/stats', asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  // Check access permissions
  if (req.user.role !== 'admin' && !client.isUserAssigned(req.user._id)) {
    return res.status(403).json({
      success: false,
      message: 'Access denied to this client'
    });
  }
  
  const SocialAccount = require('../models/SocialAccount');
  const Post = require('../models/Post');
  
  const [socialAccounts, posts] = await Promise.all([
    SocialAccount.find({ clientId: client._id }),
    Post.find({ clientId: client._id })
  ]);
  
  const stats = {
    socialAccounts: socialAccounts.length,
    totalPosts: posts.length,
    scheduledPosts: posts.filter(p => p.status === 'scheduled').length,
    publishedPosts: posts.filter(p => p.status === 'published').length,
    draftPosts: posts.filter(p => p.status === 'draft').length,
    pendingApproval: posts.filter(p => p.status === 'pending_approval').length,
    totalEngagement: posts.reduce((sum, post) => sum + (post.analytics?.totalEngagement || 0), 0),
    averageEngagementRate: posts.length > 0 ? 
      posts.reduce((sum, post) => sum + (post.analytics?.engagementRate || 0), 0) / posts.length : 0,
    platformBreakdown: socialAccounts.reduce((acc, account) => {
      acc[account.platform] = (acc[account.platform] || 0) + 1;
      return acc;
    }, {}),
    recentActivity: posts
      .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      .slice(0, 5)
      .map(post => ({
        id: post._id,
        title: post.title || 'Untitled',
        status: post.status,
        updatedAt: post.updatedAt
      }))
  };
  
  res.json({
    success: true,
    data: { stats }
  });
}));

// @route   PUT /api/clients/:id/metrics
// @desc    Update client metrics (usually called by background jobs)
// @access  Private (Agency Admin only)
router.put('/:id/metrics', requireRole('admin'), asyncHandler(async (req, res) => {
  const client = await Client.findOne({
    _id: req.params.id,
    tenantId: req.tenantId
  });
  
  if (!client) {
    return res.status(404).json({
      success: false,
      message: 'Client not found'
    });
  }
  
  await client.updateMetrics();
  
  res.json({
    success: true,
    message: 'Client metrics updated successfully',
    data: { client }
  });
}));

module.exports = router;