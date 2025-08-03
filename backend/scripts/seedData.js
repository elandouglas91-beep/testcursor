const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Import models
const User = require('../models/User');
const Agency = require('../models/Agency');
const Client = require('../models/Client');
const SocialAccount = require('../models/SocialAccount');
const Post = require('../models/Post');

// Connect to MongoDB
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/buffer-clone', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    console.log('MongoDB connected for seeding');
  } catch (error) {
    console.error('Database connection error:', error);
    process.exit(1);
  }
};

// Generate sample data
const generateSeedData = () => {
  // Generate tenant IDs
  const agencyTenantId = new mongoose.Types.ObjectId();
  const individualTenantId = new mongoose.Types.ObjectId();
  
  // Sample users
  const users = [
    // Agency users
    {
      _id: new mongoose.Types.ObjectId(),
      email: 'admin@agency.com',
      password: 'password123',
      firstName: 'John',
      lastName: 'Smith',
      userType: 'agency',
      role: 'admin',
      tenantId: agencyTenantId,
      isEmailVerified: true,
      avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150',
      timezone: 'America/New_York'
    },
    {
      _id: new mongoose.Types.ObjectId(),
      email: 'manager@agency.com',
      password: 'password123',
      firstName: 'Sarah',
      lastName: 'Johnson',
      userType: 'agency',
      role: 'member',
      tenantId: agencyTenantId,
      isEmailVerified: true,
      avatar: 'https://images.unsplash.com/photo-1494790108755-2616b612c8d4?w=150',
      timezone: 'America/New_York'
    },
    {
      _id: new mongoose.Types.ObjectId(),
      email: 'creator@agency.com',
      password: 'password123',
      firstName: 'Mike',
      lastName: 'Davis',
      userType: 'agency',
      role: 'member',
      tenantId: agencyTenantId,
      isEmailVerified: true,
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      timezone: 'America/New_York'
    },
    // Individual user
    {
      _id: new mongoose.Types.ObjectId(),
      email: 'individual@example.com',
      password: 'password123',
      firstName: 'Emma',
      lastName: 'Wilson',
      userType: 'individual',
      role: 'admin',
      tenantId: individualTenantId,
      isEmailVerified: true,
      avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150',
      timezone: 'America/Los_Angeles'
    }
  ];
  
  // Sample agency
  const agencies = [
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Digital Marketing Pro',
      description: 'Full-service digital marketing agency specializing in social media management',
      website: 'https://digitalmarketingpro.com',
      email: 'info@digitalmarketingpro.com',
      phone: '+1 (555) 123-4567',
      address: {
        street: '123 Marketing St',
        city: 'New York',
        state: 'NY',
        zipCode: '10001',
        country: 'USA'
      },
      tenantId: agencyTenantId,
      ownerId: users[0]._id, // John Smith
      settings: {
        timezone: 'America/New_York',
        brandColors: {
          primary: '#1976d2',
          secondary: '#dc004e'
        },
        defaultPostingTimes: [
          {
            day: 'monday',
            times: ['09:00', '14:00', '18:00']
          },
          {
            day: 'wednesday',
            times: ['10:00', '15:00']
          },
          {
            day: 'friday',
            times: ['09:00', '12:00', '17:00']
          }
        ]
      },
      subscription: {
        plan: 'professional',
        status: 'active',
        maxClients: 25,
        maxUsers: 10,
        maxPostsPerMonth: 500
      }
    }
  ];
  
  // Update users with agency references
  users[0].agencyId = agencies[0]._id;
  users[1].agencyId = agencies[0]._id;
  users[2].agencyId = agencies[0]._id;
  
  // Sample clients
  const clients = [
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'TechStart Inc',
      description: 'Innovative tech startup focused on AI solutions',
      industry: 'Technology',
      website: 'https://techstart.com',
      contactPerson: {
        name: 'Alex Chen',
        email: 'alex@techstart.com',
        phone: '+1 (555) 987-6543',
        position: 'Marketing Director'
      },
      tenantId: agencyTenantId,
      agencyId: agencies[0]._id,
      branding: {
        primaryColor: '#2196f3',
        secondaryColor: '#ff9800',
        brandVoice: 'professional',
        hashtags: ['#TechStart', '#AI', '#Innovation'],
        mentions: ['@TechStartInc']
      },
      settings: {
        timezone: 'America/New_York',
        autoApprovalRequired: true,
        contentCategories: ['product', 'educational', 'company_news']
      },
      assignedUsers: [
        {
          userId: users[0]._id,
          role: 'manager',
          permissions: {
            canCreate: true,
            canEdit: true,
            canApprove: true,
            canPublish: true
          }
        },
        {
          userId: users[1]._id,
          role: 'creator',
          permissions: {
            canCreate: true,
            canEdit: true,
            canApprove: false,
            canPublish: false
          }
        }
      ],
      contractStartDate: new Date('2024-01-01'),
      contractEndDate: new Date('2024-12-31'),
      monthlyBudget: 5000,
      tags: ['tech', 'startup', 'b2b']
    },
    {
      _id: new mongoose.Types.ObjectId(),
      name: 'Green Earth Cafe',
      description: 'Sustainable coffee shop chain promoting eco-friendly practices',
      industry: 'Food & Beverage',
      website: 'https://greenearthcafe.com',
      contactPerson: {
        name: 'Maria Rodriguez',
        email: 'maria@greenearthcafe.com',
        phone: '+1 (555) 456-7890',
        position: 'Owner'
      },
      tenantId: agencyTenantId,
      agencyId: agencies[0]._id,
      branding: {
        primaryColor: '#4caf50',
        secondaryColor: '#795548',
        brandVoice: 'friendly',
        hashtags: ['#GreenEarthCafe', '#Sustainable', '#Coffee'],
        mentions: ['@GreenEarthCafe']
      },
      settings: {
        timezone: 'America/New_York',
        autoApprovalRequired: false,
        contentCategories: ['promotional', 'behind_the_scenes', 'educational']
      },
      assignedUsers: [
        {
          userId: users[1]._id,
          role: 'manager',
          permissions: {
            canCreate: true,
            canEdit: true,
            canApprove: true,
            canPublish: true
          }
        },
        {
          userId: users[2]._id,
          role: 'creator',
          permissions: {
            canCreate: true,
            canEdit: true,
            canApprove: false,
            canPublish: false
          }
        }
      ],
      contractStartDate: new Date('2024-03-01'),
      monthlyBudget: 2500,
      tags: ['food', 'sustainability', 'local']
    }
  ];
  
  // Sample social accounts
  const socialAccounts = [
    // TechStart Inc accounts
    {
      _id: new mongoose.Types.ObjectId(),
      platform: 'twitter',
      platformAccountId: 'twitter_techstart_123',
      username: 'TechStartInc',
      displayName: 'TechStart Inc',
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[0]._id,
      ownerModel: 'Client',
      clientId: clients[0]._id,
      accessToken: 'stub_twitter_token_techstart',
      profilePicture: 'https://images.unsplash.com/photo-1518186285589-2f7649de83e0?w=150',
      followerCount: 12500,
      bio: 'Revolutionizing business with AI solutions 🚀 #TechStart #AI #Innovation',
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video'],
        characterLimit: 280
      }
    },
    {
      _id: new mongoose.Types.ObjectId(),
      platform: 'linkedin',
      platformAccountId: 'linkedin_techstart_456',
      username: 'techstart-inc',
      displayName: 'TechStart Inc',
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[0]._id,
      ownerModel: 'Client',
      clientId: clients[0]._id,
      accessToken: 'stub_linkedin_token_techstart',
      profilePicture: 'https://images.unsplash.com/photo-1518186285589-2f7649de83e0?w=150',
      followerCount: 8750,
      bio: 'Leading AI innovation in enterprise solutions',
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video', 'link'],
        characterLimit: 3000
      }
    },
    // Green Earth Cafe accounts
    {
      _id: new mongoose.Types.ObjectId(),
      platform: 'instagram',
      platformAccountId: 'instagram_greencafe_789',
      username: 'greenearthcafe',
      displayName: 'Green Earth Cafe',
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[1]._id,
      ownerModel: 'Client',
      clientId: clients[1]._id,
      accessToken: 'stub_instagram_token_greencafe',
      profilePicture: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=150',
      followerCount: 25000,
      bio: '☕ Sustainable coffee • 🌱 Eco-friendly • 📍 NYC',
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['image', 'video', 'story', 'reel'],
        characterLimit: 2200
      }
    },
    {
      _id: new mongoose.Types.ObjectId(),
      platform: 'facebook',
      platformAccountId: 'facebook_greencafe_012',
      username: 'GreenEarthCafeNYC',
      displayName: 'Green Earth Cafe',
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[1]._id,
      ownerModel: 'Client',
      clientId: clients[1]._id,
      accessToken: 'stub_facebook_token_greencafe',
      profilePicture: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=150',
      followerCount: 18500,
      bio: 'Your neighborhood sustainable coffee shop. Serving ethically sourced coffee since 2020.',
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video', 'link'],
        characterLimit: 63206
      }
    },
    // Individual user accounts
    {
      _id: new mongoose.Types.ObjectId(),
      platform: 'twitter',
      platformAccountId: 'twitter_emma_345',
      username: 'EmmaWilsonDesign',
      displayName: 'Emma Wilson',
      tenantId: individualTenantId,
      ownerType: 'user',
      ownerId: users[3]._id,
      ownerModel: 'User',
      accessToken: 'stub_twitter_token_emma',
      profilePicture: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150',
      followerCount: 3200,
      bio: '🎨 UI/UX Designer • 💡 Creative Problem Solver • 📍 Los Angeles',
      permissions: {
        canPost: true,
        canSchedule: true,
        canAnalyze: true,
        supportedContentTypes: ['text', 'image', 'video'],
        characterLimit: 280
      }
    }
  ];
  
  // Sample posts
  const posts = [
    // TechStart posts
    {
      _id: new mongoose.Types.ObjectId(),
      title: 'AI Revolution in Business',
      content: {
        text: 'The future of business is here! Our latest AI solution helps companies automate complex processes and increase efficiency by 40%. Ready to transform your business? 🚀',
        hashtags: ['TechStart', 'AI', 'Innovation', 'BusinessTransformation'],
        mentions: ['TechStartInc']
      },
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[0]._id,
      ownerModel: 'Client',
      clientId: clients[0]._id,
      authorId: users[1]._id,
      targetAccounts: [
        {
          socialAccountId: socialAccounts[0]._id,
          platform: 'twitter',
          status: 'published',
          publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          publishedPostId: 'twitter_post_123'
        },
        {
          socialAccountId: socialAccounts[1]._id,
          platform: 'linkedin',
          status: 'published',
          publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
          publishedPostId: 'linkedin_post_456'
        }
      ],
      scheduling: {
        scheduledFor: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        timezone: 'America/New_York'
      },
      status: 'published',
      category: 'promotional',
      tags: ['product-launch', 'ai'],
      analytics: {
        totalViews: 15420,
        totalLikes: 342,
        totalComments: 28,
        totalShares: 67,
        totalEngagement: 437,
        engagementRate: 2.8,
        platformAnalytics: [
          {
            platform: 'twitter',
            views: 8200,
            likes: 156,
            comments: 12,
            shares: 34,
            impressions: 8200,
            reach: 7100
          },
          {
            platform: 'linkedin',
            views: 7220,
            likes: 186,
            comments: 16,
            shares: 33,
            impressions: 7220,
            reach: 6800
          }
        ]
      },
      publishedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
    },
    // Green Earth Cafe posts
    {
      _id: new mongoose.Types.ObjectId(),
      title: 'Monday Morning Motivation',
      content: {
        text: 'Start your week right with our freshly roasted organic coffee! ☕ Every cup supports sustainable farming practices. What\'s your Monday motivation?',
        hashtags: ['GreenEarthCafe', 'MondayMotivation', 'SustainableCoffee', 'Organic'],
        mentions: ['GreenEarthCafe']
      },
      media: [
        {
          type: 'image',
          url: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=800',
          altText: 'Fresh coffee beans and brewing equipment'
        }
      ],
      tenantId: agencyTenantId,
      ownerType: 'client',
      ownerId: clients[1]._id,
      ownerModel: 'Client',
      clientId: clients[1]._id,
      authorId: users[2]._id,
      targetAccounts: [
        {
          socialAccountId: socialAccounts[2]._id,
          platform: 'instagram',
          status: 'scheduled',
          publishedAt: null
        },
        {
          socialAccountId: socialAccounts[3]._id,
          platform: 'facebook',
          status: 'scheduled',
          publishedAt: null
        }
      ],
      scheduling: {
        scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
        timezone: 'America/New_York'
      },
      status: 'scheduled',
      category: 'promotional',
      tags: ['coffee', 'monday'],
      createdAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000)
    },
    // Individual user post
    {
      _id: new mongoose.Types.ObjectId(),
      title: 'Design Tip Tuesday',
      content: {
        text: 'Design Tip Tuesday: White space is not wasted space! It helps create focus, improves readability, and gives your design room to breathe. Less is often more in UI design. 🎨',
        hashtags: ['DesignTip', 'UIDesign', 'UserExperience', 'DesignTuesday'],
        mentions: []
      },
      tenantId: individualTenantId,
      ownerType: 'user',
      ownerId: users[3]._id,
      ownerModel: 'User',
      authorId: users[3]._id,
      targetAccounts: [
        {
          socialAccountId: socialAccounts[4]._id,
          platform: 'twitter',
          status: 'published',
          publishedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
          publishedPostId: 'twitter_emma_789'
        }
      ],
      scheduling: {
        scheduledFor: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        timezone: 'America/Los_Angeles'
      },
      status: 'published',
      category: 'educational',
      tags: ['design', 'tips'],
      analytics: {
        totalViews: 2840,
        totalLikes: 89,
        totalComments: 7,
        totalShares: 12,
        totalEngagement: 108,
        engagementRate: 3.8,
        platformAnalytics: [
          {
            platform: 'twitter',
            views: 2840,
            likes: 89,
            comments: 7,
            shares: 12,
            impressions: 2840,
            reach: 2650
          }
        ]
      },
      publishedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000)
    }
  ];
  
  return {
    users,
    agencies,
    clients,
    socialAccounts,
    posts
  };
};

// Hash passwords
const hashPasswords = async (users) => {
  for (let user of users) {
    if (user.password) {
      user.password = await bcrypt.hash(user.password, 12);
    }
  }
  return users;
};

// Seed the database
const seedDatabase = async () => {
  try {
    console.log('🌱 Starting database seeding...');
    
    // Clear existing data
    console.log('🗑️  Clearing existing data...');
    await Promise.all([
      User.deleteMany({}),
      Agency.deleteMany({}),
      Client.deleteMany({}),
      SocialAccount.deleteMany({}),
      Post.deleteMany({})
    ]);
    
    // Generate seed data
    console.log('📊 Generating seed data...');
    const seedData = generateSeedData();
    
    // Hash passwords
    console.log('🔐 Hashing passwords...');
    seedData.users = await hashPasswords(seedData.users);
    
    // Insert data in order (respecting dependencies)
    console.log('👥 Creating users...');
    await User.insertMany(seedData.users);
    
    console.log('🏢 Creating agencies...');
    await Agency.insertMany(seedData.agencies);
    
    console.log('👤 Creating clients...');
    await Client.insertMany(seedData.clients);
    
    console.log('📱 Creating social accounts...');
    await SocialAccount.insertMany(seedData.socialAccounts);
    
    console.log('📝 Creating posts...');
    await Post.insertMany(seedData.posts);
    
    console.log('✅ Database seeding completed successfully!');
    
    // Log summary
    console.log('\n📈 Seeding Summary:');
    console.log(`   Users: ${seedData.users.length}`);
    console.log(`   Agencies: ${seedData.agencies.length}`);
    console.log(`   Clients: ${seedData.clients.length}`);
    console.log(`   Social Accounts: ${seedData.socialAccounts.length}`);
    console.log(`   Posts: ${seedData.posts.length}`);
    
    console.log('\n🔑 Test Accounts:');
    console.log('   Agency Admin: admin@agency.com / password123');
    console.log('   Agency Manager: manager@agency.com / password123');
    console.log('   Agency Creator: creator@agency.com / password123');
    console.log('   Individual User: individual@example.com / password123');
    
  } catch (error) {
    console.error('❌ Error seeding database:', error);
    throw error;
  }
};

// Run seeding if called directly
if (require.main === module) {
  connectDB()
    .then(seedDatabase)
    .then(() => {
      console.log('🎉 Seeding process completed!');
      process.exit(0);
    })
    .catch((error) => {
      console.error('💥 Seeding failed:', error);
      process.exit(1);
    });
}

module.exports = {
  connectDB,
  seedDatabase,
  generateSeedData
};