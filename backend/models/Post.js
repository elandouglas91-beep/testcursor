const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  // Basic post information
  title: {
    type: String,
    trim: true
  },
  content: {
    text: {
      type: String,
      required: true,
      maxlength: 5000
    },
    hashtags: [String],
    mentions: [String],
    links: [{
      url: String,
      title: String,
      description: String,
      image: String
    }]
  },
  
  // Media attachments
  media: [{
    type: {
      type: String,
      enum: ['image', 'video', 'gif'],
      required: true
    },
    url: {
      type: String,
      required: true
    },
    thumbnailUrl: String,
    filename: String,
    size: Number, // in bytes
    dimensions: {
      width: Number,
      height: Number
    },
    duration: Number, // for videos, in seconds
    altText: String // for accessibility
  }],
  
  // Tenant isolation
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true
  },
  
  // Ownership - can belong to individual user or agency client
  ownerType: {
    type: String,
    enum: ['user', 'client'],
    required: true
  },
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: 'ownerModel'
  },
  ownerModel: {
    type: String,
    required: true,
    enum: ['User', 'Client']
  },
  
  // For agency posts - reference to client
  clientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: function() {
      return this.ownerType === 'client';
    }
  },
  
  // Author information (who created the post)
  authorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Target social accounts
  targetAccounts: [{
    socialAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SocialAccount',
      required: true
    },
    platform: {
      type: String,
      required: true,
      enum: ['facebook', 'twitter', 'instagram', 'linkedin', 'youtube', 'tiktok', 'pinterest']
    },
    // Platform-specific customizations
    platformSpecific: {
      content: String, // Platform-specific content override
      hashtags: [String], // Platform-specific hashtags
      mentions: [String], // Platform-specific mentions
      settings: mongoose.Schema.Types.Mixed // Platform-specific settings
    },
    // Publishing status for this platform
    status: {
      type: String,
      enum: ['pending', 'scheduled', 'published', 'failed', 'cancelled'],
      default: 'pending'
    },
    publishedAt: Date,
    publishedPostId: String, // ID from the social platform
    error: String // Error message if publishing failed
  }],
  
  // Scheduling information
  scheduling: {
    scheduledFor: Date,
    timezone: {
      type: String,
      default: 'UTC'
    },
    isRecurring: {
      type: Boolean,
      default: false
    },
    recurringPattern: {
      frequency: {
        type: String,
        enum: ['daily', 'weekly', 'monthly'],
      },
      interval: {
        type: Number,
        default: 1
      },
      daysOfWeek: [Number], // 0-6, Sunday to Saturday
      endDate: Date,
      maxOccurrences: Number
    },
    autoPublish: {
      type: Boolean,
      default: true
    }
  },
  
  // Post status and workflow
  status: {
    type: String,
    enum: ['draft', 'pending_approval', 'approved', 'scheduled', 'published', 'failed', 'cancelled'],
    default: 'draft'
  },
  
  // Approval workflow
  approval: {
    required: {
      type: Boolean,
      default: false
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    approvedAt: Date,
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    rejectedAt: Date,
    rejectionReason: String,
    approvalNotes: String
  },
  
  // Content categorization
  category: {
    type: String,
    enum: ['promotional', 'educational', 'entertainment', 'news', 'behind_the_scenes', 'user_generated', 'other'],
    default: 'other'
  },
  tags: [String], // For internal organization
  
  // Analytics and performance
  analytics: {
    // Aggregated across all platforms
    totalViews: {
      type: Number,
      default: 0
    },
    totalLikes: {
      type: Number,
      default: 0
    },
    totalComments: {
      type: Number,
      default: 0
    },
    totalShares: {
      type: Number,
      default: 0
    },
    totalEngagement: {
      type: Number,
      default: 0
    },
    engagementRate: {
      type: Number,
      default: 0
    },
    clickThroughRate: {
      type: Number,
      default: 0
    },
    
    // Platform-specific analytics
    platformAnalytics: [{
      platform: String,
      views: { type: Number, default: 0 },
      likes: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      impressions: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
      lastUpdated: Date
    }],
    
    lastAnalyticsUpdate: Date
  },
  
  // Version control for edits
  version: {
    type: Number,
    default: 1
  },
  editHistory: [{
    version: Number,
    editedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    editedAt: {
      type: Date,
      default: Date.now
    },
    changes: String, // Description of changes made
    previousContent: mongoose.Schema.Types.Mixed
  }],
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  },
  publishedAt: Date
});

// Indexes for efficient queries
postSchema.index({ tenantId: 1, status: 1 });
postSchema.index({ tenantId: 1, ownerType: 1, ownerId: 1 });
postSchema.index({ tenantId: 1, clientId: 1 }, { sparse: true });
postSchema.index({ tenantId: 1, authorId: 1 });
postSchema.index({ 'scheduling.scheduledFor': 1, status: 1 });
postSchema.index({ 'targetAccounts.socialAccountId': 1 });
postSchema.index({ category: 1, tags: 1 });
postSchema.index({ createdAt: -1 });

// Pre-save middleware to update timestamps and version
postSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  
  // Increment version if content changed
  if (this.isModified('content') && !this.isNew) {
    this.version += 1;
  }
  
  next();
});

// Instance methods
postSchema.methods.canBeEditedBy = function(userId, userRole = 'member') {
  // Post author can always edit (unless published)
  if (this.authorId.toString() === userId.toString() && this.status !== 'published') {
    return true;
  }
  
  // Admins can edit any post in their tenant
  if (userRole === 'admin') {
    return true;
  }
  
  return false;
};

postSchema.methods.canBeApprovedBy = function(userId, userRole = 'member') {
  // Can't approve own posts
  if (this.authorId.toString() === userId.toString()) {
    return false;
  }
  
  // Only admins and managers can approve
  return ['admin', 'manager'].includes(userRole);
};

postSchema.methods.addToEditHistory = function(editedBy, changes, previousContent) {
  this.editHistory.push({
    version: this.version,
    editedBy,
    changes,
    previousContent,
    editedAt: new Date()
  });
};

postSchema.methods.updateAnalytics = function(platformAnalytics) {
  // Update platform-specific analytics
  platformAnalytics.forEach(platformData => {
    const existingIndex = this.analytics.platformAnalytics.findIndex(
      p => p.platform === platformData.platform
    );
    
    if (existingIndex >= 0) {
      this.analytics.platformAnalytics[existingIndex] = {
        ...this.analytics.platformAnalytics[existingIndex],
        ...platformData,
        lastUpdated: new Date()
      };
    } else {
      this.analytics.platformAnalytics.push({
        ...platformData,
        lastUpdated: new Date()
      });
    }
  });
  
  // Calculate aggregated analytics
  this.analytics.totalViews = this.analytics.platformAnalytics.reduce((sum, p) => sum + (p.views || 0), 0);
  this.analytics.totalLikes = this.analytics.platformAnalytics.reduce((sum, p) => sum + (p.likes || 0), 0);
  this.analytics.totalComments = this.analytics.platformAnalytics.reduce((sum, p) => sum + (p.comments || 0), 0);
  this.analytics.totalShares = this.analytics.platformAnalytics.reduce((sum, p) => sum + (p.shares || 0), 0);
  this.analytics.totalEngagement = this.analytics.totalLikes + this.analytics.totalComments + this.analytics.totalShares;
  
  // Calculate engagement rate
  const totalImpressions = this.analytics.platformAnalytics.reduce((sum, p) => sum + (p.impressions || 0), 0);
  if (totalImpressions > 0) {
    this.analytics.engagementRate = (this.analytics.totalEngagement / totalImpressions) * 100;
  }
  
  this.analytics.lastAnalyticsUpdate = new Date();
  return this.save();
};

postSchema.methods.getScheduledPublishTime = function() {
  return this.scheduling.scheduledFor;
};

postSchema.methods.isReadyToPublish = function() {
  if (this.status !== 'scheduled') return false;
  if (!this.scheduling.scheduledFor) return false;
  if (this.approval.required && !this.approval.approvedAt) return false;
  
  return new Date() >= this.scheduling.scheduledFor;
};

// Static methods
postSchema.statics.findByTenant = function(tenantId, conditions = {}) {
  return this.find({ tenantId, ...conditions });
};

postSchema.statics.findByOwner = function(ownerType, ownerId, tenantId) {
  return this.find({ tenantId, ownerType, ownerId });
};

postSchema.statics.findByClient = function(clientId, tenantId) {
  return this.find({ tenantId, clientId });
};

postSchema.statics.findScheduledPosts = function(beforeDate = new Date()) {
  return this.find({
    status: 'scheduled',
    'scheduling.scheduledFor': { $lte: beforeDate }
  });
};

postSchema.statics.findPendingApproval = function(tenantId) {
  return this.find({
    tenantId,
    status: 'pending_approval'
  }).populate('authorId', 'firstName lastName email');
};

// Virtual for total character count
postSchema.virtual('characterCount').get(function() {
  let count = this.content.text.length;
  
  // Add hashtags
  if (this.content.hashtags && this.content.hashtags.length > 0) {
    count += this.content.hashtags.join(' ').length + this.content.hashtags.length; // +1 for each # symbol
  }
  
  // Add mentions
  if (this.content.mentions && this.content.mentions.length > 0) {
    count += this.content.mentions.join(' ').length + this.content.mentions.length; // +1 for each @ symbol
  }
  
  return count;
});

// Virtual for formatted content
postSchema.virtual('formattedContent').get(function() {
  let formatted = this.content.text;
  
  // Add hashtags
  if (this.content.hashtags && this.content.hashtags.length > 0) {
    formatted += '\n\n' + this.content.hashtags.map(tag => `#${tag}`).join(' ');
  }
  
  // Add mentions
  if (this.content.mentions && this.content.mentions.length > 0) {
    formatted += '\n' + this.content.mentions.map(mention => `@${mention}`).join(' ');
  }
  
  return formatted;
});

// Ensure virtual fields are serialized
postSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Post', postSchema);