const mongoose = require('mongoose');

const agencySchema = new mongoose.Schema({
  // Basic agency information
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  website: {
    type: String,
    trim: true
  },
  
  // Contact information
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  
  // Address
  address: {
    street: String,
    city: String,
    state: String,
    zipCode: String,
    country: String
  },
  
  // Tenant isolation
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    unique: true,
    index: true
  },
  
  // Agency settings
  settings: {
    timezone: {
      type: String,
      default: 'UTC'
    },
    defaultPostingTimes: [{
      day: {
        type: String,
        enum: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
      },
      times: [String] // Array of times in HH:MM format
    }],
    brandColors: {
      primary: {
        type: String,
        default: '#1976d2'
      },
      secondary: {
        type: String,
        default: '#dc004e'
      }
    },
    logo: String,
    autoApprovalRequired: {
      type: Boolean,
      default: false
    }
  },
  
  // Subscription and billing
  subscription: {
    plan: {
      type: String,
      enum: ['free', 'basic', 'professional', 'enterprise'],
      default: 'free'
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended', 'cancelled'],
      default: 'active'
    },
    startDate: {
      type: Date,
      default: Date.now
    },
    endDate: Date,
    maxClients: {
      type: Number,
      default: 1
    },
    maxUsers: {
      type: Number,
      default: 1
    },
    maxPostsPerMonth: {
      type: Number,
      default: 10
    }
  },
  
  // Owner information
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  
  // Status
  isActive: {
    type: Boolean,
    default: true
  },
  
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

// Indexes
agencySchema.index({ tenantId: 1 });
agencySchema.index({ ownerId: 1 });
agencySchema.index({ 'subscription.status': 1 });

// Pre-save middleware to update timestamps
agencySchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Instance methods
agencySchema.methods.canAddClient = function() {
  const Client = mongoose.model('Client');
  return Client.countDocuments({ tenantId: this.tenantId })
    .then(count => count < this.subscription.maxClients);
};

agencySchema.methods.canAddUser = function() {
  const User = mongoose.model('User');
  return User.countDocuments({ tenantId: this.tenantId })
    .then(count => count < this.subscription.maxUsers);
};

agencySchema.methods.getRemainingPosts = async function() {
  const Post = mongoose.model('Post');
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);
  
  const postsThisMonth = await Post.countDocuments({
    tenantId: this.tenantId,
    createdAt: { $gte: startOfMonth }
  });
  
  return Math.max(0, this.subscription.maxPostsPerMonth - postsThisMonth);
};

// Static methods
agencySchema.statics.findByTenant = function(tenantId) {
  return this.findOne({ tenantId });
};

// Virtual for full address
agencySchema.virtual('fullAddress').get(function() {
  if (!this.address || !this.address.street) return '';
  
  const parts = [
    this.address.street,
    this.address.city,
    this.address.state,
    this.address.zipCode,
    this.address.country
  ].filter(Boolean);
  
  return parts.join(', ');
});

// Ensure virtual fields are serialized
agencySchema.set('toJSON', {
  virtuals: true,
  transform: function(doc, ret) {
    delete ret.__v;
    return ret;
  }
});

module.exports = mongoose.model('Agency', agencySchema);