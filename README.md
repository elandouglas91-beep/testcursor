# Buffer Clone - Multi-Tenant Social Media Management Platform

A full-stack social media scheduling and management platform built with the MERN stack (MongoDB, Express.js, React, Node.js). This application supports multi-tenant architecture with separate experiences for agencies managing multiple clients and individual users managing their own social accounts.

## 🚀 Features

### Core Features
- **Multi-Tenant Architecture**: Complete data isolation between agencies and individual users
- **Dual User Types**: Separate dashboards and workflows for agencies and individuals
- **Social Media Integration**: Connect and manage multiple social media platforms
- **Post Scheduling**: Create, schedule, and publish posts across platforms
- **Content Management**: Rich text editor with media upload support
- **Analytics Dashboard**: Performance metrics and engagement tracking
- **Team Collaboration**: Role-based access control for agency teams

### Authentication & Security
- **JWT Authentication**: Secure token-based authentication
- **Google OAuth**: Social login integration
- **Password Security**: Bcrypt hashing with strong password requirements
- **Role-Based Access**: Admin, manager, creator, and viewer roles
- **Tenant Isolation**: Strict data separation using tenantId

### Agency Features
- **Client Management**: Add, manage, and organize client accounts
- **Team Management**: Invite team members with specific roles and permissions
- **Subscription Management**: Multiple plan tiers with usage limits
- **Brand Management**: Client-specific branding and voice settings
- **Approval Workflows**: Content approval process for client posts

### Individual Features
- **Personal Dashboard**: Simplified interface for individual users
- **Direct Social Management**: Connect and manage personal social accounts
- **Personal Analytics**: Track performance of individual posts
- **Content Calendar**: Visual scheduling interface

### Technical Features
- **Responsive Design**: Mobile-first design with Material-UI
- **Real-time Updates**: Live dashboard updates
- **Error Handling**: Comprehensive error handling and user feedback
- **API Documentation**: RESTful API with clear endpoints
- **Database Optimization**: Indexed queries and efficient data structures

## 🛠 Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **MongoDB** - Database with Mongoose ODM
- **JWT** - Authentication tokens
- **Passport.js** - Google OAuth integration
- **Bcrypt** - Password hashing
- **Express Validator** - Input validation
- **Helmet** - Security middleware
- **Rate Limiting** - API protection

### Frontend
- **React** - UI library
- **Redux Toolkit** - State management
- **Material-UI** - Component library
- **React Router** - Client-side routing
- **Axios** - HTTP client
- **Redux Persist** - State persistence

### Development Tools
- **Nodemon** - Development server
- **Concurrently** - Run multiple scripts
- **ESLint** - Code linting
- **Prettier** - Code formatting

## 📦 Installation

### Prerequisites
- Node.js (v16 or higher)
- MongoDB (v5 or higher)
- npm or yarn

### Clone the Repository
```bash
git clone <repository-url>
cd buffer-clone
```

### Install Dependencies
```bash
# Install root dependencies
npm install

# Install backend dependencies
npm run install-server

# Install frontend dependencies
npm run install-client
```

### Environment Configuration

#### Backend Environment (.env)
Create a `.env` file in the `backend` directory:

```env
# Database
MONGODB_URI=mongodb://localhost:27017/buffer-clone

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
JWT_EXPIRE=7d

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Server
PORT=5000
NODE_ENV=development

# Frontend URL
CLIENT_URL=http://localhost:3000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

#### Frontend Environment (.env)
Create a `.env` file in the `frontend` directory:

```env
REACT_APP_API_URL=http://localhost:5000/api
```

### Database Setup

#### Start MongoDB
```bash
# Using MongoDB service (Linux/macOS)
sudo systemctl start mongod

# Using MongoDB Community Edition (macOS)
brew services start mongodb-community

# Using Docker
docker run -d -p 27017:27017 --name mongodb mongo:latest
```

#### Seed the Database
```bash
cd backend
npm run seed
```

This will create sample data including:
- Agency and individual user accounts
- Sample clients and social accounts
- Example posts and analytics data

## 🚀 Running the Application

### Development Mode
```bash
# Run both backend and frontend concurrently
npm run dev

# Or run separately
npm run server  # Backend only (port 5000)
npm run client  # Frontend only (port 3000)
```

### Production Mode
```bash
# Build frontend
npm run build

# Start production server
npm start
```

## 🔐 Test Accounts

After running the seed script, you can use these test accounts:

### Agency Accounts
- **Admin**: admin@agency.com / password123
- **Manager**: manager@agency.com / password123  
- **Creator**: creator@agency.com / password123

### Individual Account
- **Individual User**: individual@example.com / password123

## 📚 API Documentation

### Authentication Endpoints
```
POST /api/auth/register     - Register new user
POST /api/auth/login        - User login
GET  /api/auth/me          - Get current user
POST /api/auth/logout      - User logout
GET  /api/auth/google      - Google OAuth login
```

### User Management
```
GET  /api/users/profile    - Get user profile
PUT  /api/users/profile    - Update profile
GET  /api/users/team       - Get team members (agency)
POST /api/users/invite     - Invite team member (agency admin)
```

### Posts Management
```
GET    /api/posts          - Get posts with filtering
POST   /api/posts          - Create new post
GET    /api/posts/:id      - Get single post
PUT    /api/posts/:id      - Update post
DELETE /api/posts/:id      - Delete post
POST   /api/posts/:id/schedule - Schedule post
POST   /api/posts/:id/publish  - Publish post immediately
```

### Social Accounts
```
GET    /api/social-accounts     - Get connected accounts
POST   /api/social-accounts     - Connect new account
PUT    /api/social-accounts/:id - Update account settings
DELETE /api/social-accounts/:id - Disconnect account
```

### Clients (Agency Only)
```
GET    /api/clients        - Get clients
POST   /api/clients        - Create client
GET    /api/clients/:id    - Get single client
PUT    /api/clients/:id    - Update client
DELETE /api/clients/:id    - Delete client
```

### Analytics
```
GET /api/analytics/overview        - Get analytics overview
GET /api/analytics/posts/:id       - Get post analytics
GET /api/analytics/best-times      - Get optimal posting times
GET /api/analytics/content-performance - Content analysis
```

## 🏗 Project Structure

```
buffer-clone/
├── backend/
│   ├── middleware/          # Authentication, error handling
│   ├── models/             # Mongoose schemas
│   ├── routes/             # API routes
│   ├── scripts/            # Database seeding
│   ├── utils/              # Utility functions
│   └── server.js           # Express server
│
├── frontend/
│   ├── public/             # Static files
│   ├── src/
│   │   ├── components/     # Reusable components
│   │   ├── pages/          # Page components
│   │   ├── services/       # API services
│   │   ├── store/          # Redux store and slices
│   │   ├── theme/          # Material-UI theme
│   │   └── utils/          # Utility functions
│   └── package.json
│
├── package.json            # Root package.json
└── README.md
```

## 🎨 UI/UX Features

### Design System
- **Material Design**: Consistent Google Material Design principles
- **Responsive Layout**: Mobile-first approach with breakpoints
- **Dark/Light Theme**: Theme switching capability
- **Accessibility**: WCAG 2.1 compliance
- **Custom Components**: Branded components with consistent styling

### User Experience
- **Intuitive Navigation**: Clear navigation patterns
- **Real-time Feedback**: Loading states and error messages
- **Keyboard Shortcuts**: Power user features
- **Drag & Drop**: Intuitive content management
- **Progressive Enhancement**: Works without JavaScript

## 🔒 Security Features

### Authentication Security
- **JWT Tokens**: Secure, stateless authentication
- **Token Expiration**: Configurable token lifetime
- **Password Hashing**: Bcrypt with salt rounds
- **Rate Limiting**: API endpoint protection
- **CORS Protection**: Cross-origin request security

### Data Security
- **Tenant Isolation**: Complete data separation
- **Input Validation**: Server-side validation for all inputs
- **SQL Injection Prevention**: Mongoose ODM protection
- **XSS Protection**: Input sanitization
- **HTTPS Enforcement**: Production security headers

## 📊 Multi-Tenant Architecture

### Tenant Isolation
- **Database Level**: tenantId in all collections
- **API Level**: Middleware enforces tenant context
- **UI Level**: Role-based component rendering
- **Route Level**: Access control per endpoint

### Data Models
- **Users**: Linked to tenants with roles
- **Agencies**: Tenant owners with settings
- **Clients**: Agency-specific client management
- **Posts**: Tenant-isolated content
- **Social Accounts**: Platform connections per tenant

## 🚢 Deployment

### Environment Setup
1. **Database**: Set up MongoDB Atlas or self-hosted MongoDB
2. **Environment Variables**: Configure production environment
3. **Build Process**: Create optimized production build
4. **Server Setup**: Configure reverse proxy (Nginx)
5. **SSL Certificate**: Enable HTTPS
6. **Monitoring**: Set up logging and monitoring

### Deployment Options

#### Docker Deployment
```bash
# Build and run with Docker Compose
docker-compose up -d
```

#### Heroku Deployment
```bash
# Deploy to Heroku
heroku create your-app-name
git push heroku main
```

#### AWS/Digital Ocean
- Set up EC2/Droplet instance
- Configure MongoDB
- Set up environment variables
- Configure reverse proxy
- Enable SSL

## 🧪 Testing

### Backend Testing
```bash
cd backend
npm test
```

### Frontend Testing
```bash
cd frontend
npm test
```

### End-to-End Testing
```bash
npm run test:e2e
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow ESLint configuration
- Write tests for new features
- Update documentation
- Follow semantic commit messages
- Ensure mobile responsiveness

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

### Common Issues

#### Database Connection Issues
```bash
# Check MongoDB status
sudo systemctl status mongod

# Restart MongoDB
sudo systemctl restart mongod
```

#### Port Conflicts
```bash
# Check if ports are in use
lsof -i :3000
lsof -i :5000

# Kill processes if needed
kill -9 <PID>
```

#### Environment Variables
- Ensure all required environment variables are set
- Check for typos in variable names
- Verify file permissions

### Getting Help
- Create an issue for bugs
- Check existing issues first
- Provide detailed error messages
- Include system information

## 🗺 Roadmap

### Version 2.0 Features
- [ ] Real social media API integrations
- [ ] Advanced analytics and reporting
- [ ] Content templates and AI suggestions
- [ ] Team collaboration features
- [ ] Mobile app (React Native)
- [ ] Webhook integrations
- [ ] Advanced scheduling options
- [ ] White-label solutions

### Performance Improvements
- [ ] Database query optimization
- [ ] Caching implementation
- [ ] CDN integration
- [ ] Image optimization
- [ ] Bundle size reduction

---

## 📞 Contact

For questions, suggestions, or support, please reach out through:
- GitHub Issues
- Email: [your-email@example.com]
- Documentation: [project-docs-url]

---

**Built with ❤️ using the MERN stack**