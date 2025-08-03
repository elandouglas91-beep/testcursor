const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema({
  // Basic client information
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  industry: {
    type: String,
    trim: true
  },
  website: {
    type: String,
    trim: true
  },
  
  // Contact information
  contactPerson: {
    name: {
      type: String,
      trim: true
    },
    email: {
      type: String,
      lowercase: true,
      trim: true
    },
    phone: {
      type: String,
      trim: true
    },
    position: {
      type: String,
      trim: true
    }
  },
  
  // Tenant isolation - clients belong to agencies
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true
  },
  agencyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agency',
    required: true,
    index: true
  },
  
  // Client branding
  branding: {
    logo: String,
    primaryColor: {
      type: String,
      default: '#1976d2'
    },
    secondaryColor: {
      type: String,
      default: '#dc004e'
    },
    brandVoice: {
      type: String,
      enum: ['professional', 'casual', 'friendly', 'authoritative', 'playful'],
      default: 'professional'
    },
    hashtags: [String], // Default hashtags for this client
    mentions: [String]  // Default mentions for this client
  },
  
  // Client settings
  settings: {
    timezone: {
      type: String,
      default: 'UTC'
    },
    preferredPostingTimes: [{
      day: {
        type: String,
        enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
      },
      times: [String] // Array of times in HH:MM format
    }],
    autoApprovalRequired: {
      type: Boolean,
      default: true
    },
    contentCategories: [String] // e.g., ['promotional', 'educational', 'entertainment']
  },
  
  // Assigned team members
  assignedUsers: [{
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    role: {
      type: String,
      enum: ['manager', 'creator', 'approver'],
      default: 'creator'
    },
    permissions: {
      canCreate: {
        type: Boolean,
        default: true
      },
      canEdit: {
        type: Boolean,
        default: true
      },
      canApprove: {
        type: Boolean,
        default: false
      },
      canPublish: {
        type: Boolean,
        default: false
      }
    }
  }],
  
  // Status and billing
  status: {
    type: String,
    enum: ['active', 'inactive', 'paused', 'cancelled'],
    default: 'active'
  },
  contractStartDate: Date,
  contractEndDate: Date,
  monthlyBudget: Number,
  
  // Analytics and metrics
  metrics: {
    totalPosts: {
      type: Number,
      default: 0
    },
    totalEngagement: {
      type: Number,
      default: 0
    },
    averageEngagementRate: {
      type: Number,
      default: 0
    },
    lastAnalyticsUpdate: Date
  },
  
  // Notes and internal information
  notes: String,
  tags: [String], // For internal organization
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Indexes for efficient queries
clientSchema.index({ tenantId: 1, agencyId: 1 });
clientSchema.index({ tenantId: 1, status: 1 });
clientSchema.index({ 'assignedUsers.userId': 1 });
clientSchema.index({ tags: 1 });

// Pre-save middleware to update timestamps
clientSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Instance methods
clientSchema.methods.isUserAssigned = function(userId) {
  return this.assignedUsers.some(assignment => 
    assignment.userId.toString() === userId.toString()
  );
};

clientSchema.methods.getUserPermissions = function(userId) {
  const assignment = this.assignedUsers.find(assignment => 
    assignment.userId.toString() === userId.toString()
  );
  return assignment ? assignment.permissions : null;
};

clientSchema.methods.canUserPerformAction = function(userId, action) {
  const permissions = this.getUserPermissions(userId);
  if (!permissions) return false;
  
  switch (action) {
    case 'create':
      return permissions.canCreate;
    case 'edit':
      return permissions.canEdit;
    case 'approve':
      return permissions.canApprove;
    case 'publish':
      return permissions.canPublish;
    default:
      return false;
  }
};

clientSchema.methods.updateMetrics = async function() {
  const Post = mongoose.model('Post');
  
  const posts = await Post.find({ 
    tenantId: this.tenantId, 
    clientId: this._id 
  });
  
  this.metrics.totalPosts = posts.length;
  this.metrics.totalEngagement = posts.reduce((sum, post) => 
    sum + (post.analytics?.totalEngagement || 0), 0
  );
  
  if (posts.length > 0) {
    this.metrics.averageEngagementRate = posts.reduce((sum, post) => 
      sum + (post.analytics?.engagementRate || 0), 0
    ) / posts.length;
  }
  
  this.metrics.lastAnalyticsUpdate = new Date();
  return this.save();
};

// Static methods
clientSchema.statics.findByTenant = function(tenantId, conditions = {}) {
  return this.find({ tenantId, ...conditions });
};

clientSchema.statics.findByAgency = function(agencyId, conditions = {}) {
  return this.find({ agencyId, ...conditions });
};

clientSchema.statics.findAssignedToUser = function(userId, tenantId) {
  return this.find({
    tenantId,
    'assignedUsers.userId': userId
  });
};

// Virtual for contact email
clientSchema.virtual('contactEmail').get(function() {
  return this.contactPerson?.email || '';
});

// Ensure virtual fields are serialized
clientSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Client', clientSchema);