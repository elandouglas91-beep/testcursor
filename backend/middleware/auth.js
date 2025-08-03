const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Agency = require('../models/Agency');

// Verify JWT token
const verifyToken = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (!token) {
      return res.status(401).json({ message: 'Access denied. No token provided.' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Find the user and ensure they're active
    const user = await User.findById(decoded.userId).select('-password');
    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid token or user inactive.' });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    req.user = user;
    req.tenantId = user.tenantId;
    
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ message: 'Invalid token.' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Token expired.' });
    }
    
    console.error('Auth middleware error:', error);
    res.status(500).json({ message: 'Server error during authentication.' });
  }
};

// Ensure tenant isolation - all queries must include tenantId
const ensureTenantIsolation = (req, res, next) => {
  if (!req.tenantId) {
    return res.status(403).json({ message: 'Tenant context required.' });
  }
  
  // Add tenantId to request body for POST/PUT requests
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body) {
    req.body.tenantId = req.tenantId;
  }
  
  // Add tenantId to query for GET requests
  if (req.method === 'GET') {
    req.query.tenantId = req.tenantId;
  }
  
  next();
};

// Check if user has required role
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    
    // Convert single role to array
    const requiredRoles = Array.isArray(roles) ? roles : [roles];
    
    if (!requiredRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        message: `Access denied. Required role: ${requiredRoles.join(' or ')}` 
      });
    }
    
    next();
  };
};

// Check if user is agency admin
const requireAgencyAdmin = async (req, res, next) => {
  try {
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }
    
    if (req.user.userType !== 'agency') {
      return res.status(403).json({ message: 'Agency access required.' });
    }
    
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Agency admin access required.' });
    }
    
    // Verify user owns the agency
    const agency = await Agency.findOne({ 
      tenantId: req.tenantId,
      ownerId: req.user._id 
    });
    
    if (!agency) {
      return res.status(403).json({ message: 'Agency ownership required.' });
    }
    
    req.agency = agency;
    next();
  } catch (error) {
    console.error('Agency admin check error:', error);
    res.status(500).json({ message: 'Server error during authorization.' });
  }
};

// Check if user can access specific client
const requireClientAccess = async (req, res, next) => {
  try {
    const clientId = req.params.clientId || req.body.clientId;
    
    if (!clientId) {
      return res.status(400).json({ message: 'Client ID required.' });
    }
    
    const Client = require('../models/Client');
    const client = await Client.findOne({
      _id: clientId,
      tenantId: req.tenantId
    });
    
    if (!client) {
      return res.status(404).json({ message: 'Client not found.' });
    }
    
    // Check if user has access to this client
    const hasAccess = req.user.role === 'admin' || 
                     client.isUserAssigned(req.user._id);
    
    if (!hasAccess) {
      return res.status(403).json({ message: 'Client access denied.' });
    }
    
    req.client = client;
    next();
  } catch (error) {
    console.error('Client access check error:', error);
    res.status(500).json({ message: 'Server error during client access check.' });
  }
};

// Check subscription limits
const checkSubscriptionLimits = (limitType) => {
  return async (req, res, next) => {
    try {
      if (req.user.userType === 'individual') {
        // Individual users have basic limits
        next();
        return;
      }
      
      const agency = await Agency.findOne({ tenantId: req.tenantId });
      if (!agency) {
        return res.status(404).json({ message: 'Agency not found.' });
      }
      
      let canProceed = true;
      let message = '';
      
      switch (limitType) {
        case 'clients':
          canProceed = await agency.canAddClient();
          message = 'Client limit reached for current subscription.';
          break;
        case 'users':
          canProceed = await agency.canAddUser();
          message = 'User limit reached for current subscription.';
          break;
        case 'posts':
          const remainingPosts = await agency.getRemainingPosts();
          canProceed = remainingPosts > 0;
          message = 'Monthly post limit reached for current subscription.';
          break;
      }
      
      if (!canProceed) {
        return res.status(403).json({ message });
      }
      
      req.agency = agency;
      next();
    } catch (error) {
      console.error('Subscription limit check error:', error);
      res.status(500).json({ message: 'Server error during limit check.' });
    }
  };
};

// Validate tenant context matches resource
const validateTenantResource = (Model, resourceIdField = 'id') => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[resourceIdField];
      
      if (!resourceId) {
        return res.status(400).json({ message: 'Resource ID required.' });
      }
      
      const resource = await Model.findById(resourceId);
      
      if (!resource) {
        return res.status(404).json({ message: 'Resource not found.' });
      }
      
      if (resource.tenantId.toString() !== req.tenantId.toString()) {
        return res.status(403).json({ message: 'Access denied to resource.' });
      }
      
      req.resource = resource;
      next();
    } catch (error) {
      console.error('Tenant resource validation error:', error);
      res.status(500).json({ message: 'Server error during resource validation.' });
    }
  };
};

// Optional authentication (for public endpoints that can work with or without auth)
const optionalAuth = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    
    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.userId).select('-password');
      
      if (user && user.isActive) {
        req.user = user;
        req.tenantId = user.tenantId;
      }
    }
    
    next();
  } catch (error) {
    // For optional auth, we continue even if token is invalid
    next();
  }
};

module.exports = {
  verifyToken,
  ensureTenantIsolation,
  requireRole,
  requireAgencyAdmin,
  requireClientAccess,
  checkSubscriptionLimits,
  validateTenantResource,
  optionalAuth
};