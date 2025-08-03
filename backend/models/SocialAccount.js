const mongoose = require('mongoose');

const socialAccountSchema = new mongoose.Schema({
  // Platform information
  platform: {
    type: String,
    required: true,
    enum: ['facebook', 'twitter', 'instagram', 'linkedin', 'youtube', 'tiktok', 'pinterest'],
    index: true
  },
  platformAccountId: {
    type: String,
    required: true
  },
  username: {
    type: String,
    required: true,
    trim: true
  },
  displayName: {
    type: String,
    trim: true
  },
  
  // Tenant isolation
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true
  },
  
  // Owner information - can be individual user or client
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
  
  // For agency clients - reference to the client
  clientId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Client',
    required: function() {
      return this.ownerType === 'client';
    }
  },
  
  // Authentication tokens (encrypted in production)
  accessToken: {
    type: String,
    required: true
  },
  refreshToken: String,
  tokenExpiry: Date,
  
  // Account metadata
  profilePicture: String,
  followerCount: {
    type: Number,
    default: 0
  },
  followingCount: {
    type: Number,
    default: 0
  },
  bio: String,
  isVerified: {
    type: Boolean,
    default: false
  },
  
  // Platform-specific settings
  platformSettings: {
    // Facebook/Instagram specific
    pageId: String,
    businessAccountId: String,
    
    // Twitter specific
    twitterUserId: String,
    
    // LinkedIn specific
    linkedinPageId: String,
    linkedinOrganizationId: String,
    
    // YouTube specific
    channelId: String,
    
    // TikTok specific
    tiktokUserId: String,
    
    // Pinterest specific
    pinterestUserId: String
  },
  
  // Posting permissions and capabilities
  permissions: {
    canPost: {
      type: Boolean,
      default: true
    },
    canSchedule: {
      type: Boolean,
      default: true
    },
    canAnalyze: {
      type: Boolean,
      default: false
    },
    supportedContentTypes: [{
      type: String,
      enum: ['text', 'image', 'video', 'link', 'story', 'reel', 'carousel']
    }],
    maxVideoSize: Number, // in MB
    maxImageSize: Number, // in MB
    characterLimit: Number
  },
  
  // Connection status
  status: {
    type: String,
    enum: ['connected', 'disconnected', 'expired', 'error'],
    default: 'connected'
  },
  lastConnectionCheck: Date,
  connectionError: String,
  
  // Analytics tracking
  analytics: {
    lastSyncDate: Date,
    totalPosts: {
      type: Number,
      default: 0
    },
    averageEngagement: {
      type: Number,
      default: 0
    },
    bestPostingTimes: [{
      day: String,
      hour: Number,
      engagementRate: Number
    }]
  },
  
  // Posting schedule preferences
  defaultSchedule: {
    timezone: {
      type: String,
      default: 'UTC'
    },
    preferredTimes: [{
      day: {
        type: String,
        enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
      },
      times: [String] // HH:MM format
    }],
    autoPost: {
      type: Boolean,
      default: false
    }
  },
  
  // Timestamps
  connectedAt: {
    type: Date,
    default: Date.now
  },
  lastUsed: Date,
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Compound indexes for efficient queries
socialAccountSchema.index({ tenantId: 1, platform: 1 });
socialAccountSchema.index({ tenantId: 1, ownerType: 1, ownerId: 1 });
socialAccountSchema.index({ tenantId: 1, clientId: 1 }, { sparse: true });
socialAccountSchema.index({ platform: 1, platformAccountId: 1 }, { unique: true });
socialAccountSchema.index({ status: 1, lastConnectionCheck: 1 });

// Pre-save middleware to update timestamps
socialAccountSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  if (this.isModified('accessToken') || this.isModified('status')) {
    this.lastUsed = Date.now();
  }
  next();
});

// Instance methods
socialAccountSchema.methods.isTokenExpired = function() {
  if (!this.tokenExpiry) return false;
  return new Date() > this.tokenExpiry;
};

socialAccountSchema.methods.canPostContentType = function(contentType) {
  return this.permissions.supportedContentTypes.includes(contentType);
};

socialAccountSchema.methods.getCharacterLimit = function() {
  const limits = {
    twitter: 280,
    facebook: 63206,
    instagram: 2200,
    linkedin: 3000,
    youtube: 5000,
    tiktok: 150,
    pinterest: 500
  };
  
  return this.permissions.characterLimit || limits[this.platform] || 280;
};

socialAccountSchema.methods.updateAnalytics = async function(analyticsData) {
  this.analytics = {
    ...this.analytics,
    ...analyticsData,
    lastSyncDate: new Date()
  };
  return this.save();
};

socialAccountSchema.methods.checkConnection = async function() {
  // This would contain platform-specific connection validation
  // For now, we'll just update the last check time
  this.lastConnectionCheck = new Date();
  
  // In a real implementation, you would:
  // 1. Make a test API call to the platform
  // 2. Update status based on response
  // 3. Handle token refresh if needed
  
  return this.save();
};

// Static methods
socialAccountSchema.statics.findByTenant = function(tenantId, conditions = {}) {
  return this.find({ tenantId, ...conditions });
};

socialAccountSchema.statics.findByOwner = function(ownerType, ownerId, tenantId) {
  return this.find({ 
    tenantId,
    ownerType, 
    ownerId 
  });
};

socialAccountSchema.statics.findByClient = function(clientId, tenantId) {
  return this.find({ 
    tenantId,
    clientId 
  });
};

socialAccountSchema.statics.findByPlatform = function(platform, tenantId) {
  return this.find({ 
    tenantId,
    platform 
  });
};

socialAccountSchema.statics.findExpiredTokens = function() {
  return this.find({
    tokenExpiry: { $lt: new Date() },
    status: 'connected'
  });
};

// Virtual for display identifier
socialAccountSchema.virtual('displayId').get(function() {
  return `@${this.username}`;
});

// Virtual for platform display name
socialAccountSchema.virtual('platformDisplayName').get(function() {
  const names = {
    facebook: 'Facebook',
    twitter: 'Twitter',
    instagram: 'Instagram',
    linkedin: 'LinkedIn',
    youtube: 'YouTube',
    tiktok: 'TikTok',
    pinterest: 'Pinterest'
  };
  return names[this.platform] || this.platform;
});

// Ensure virtual fields are serialized
socialAccountSchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    // Remove sensitive information
    delete ret.accessToken;
    delete ret.refreshToken;
    delete ret.connectionError;
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('SocialAccount', socialAccountSchema);