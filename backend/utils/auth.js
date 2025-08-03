const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

// Generate JWT token
const generateToken = (userId, tenantId) => {
  return jwt.sign(
    { 
      userId, 
      tenantId,
      iat: Math.floor(Date.now() / 1000)
    },
    process.env.JWT_SECRET,
    { 
      expiresIn: process.env.JWT_EXPIRE || '7d',
      issuer: 'buffer-clone',
      audience: 'buffer-clone-users'
    }
  );
};

// Verify JWT token
const verifyToken = (token) => {
  try {
    return jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new Error('Invalid token');
  }
};

// Generate refresh token
const generateRefreshToken = () => {
  return crypto.randomBytes(40).toString('hex');
};

// Hash password
const hashPassword = async (password) => {
  const saltRounds = 12;
  return await bcrypt.hash(password, saltRounds);
};

// Compare password
const comparePassword = async (plainPassword, hashedPassword) => {
  return await bcrypt.compare(plainPassword, hashedPassword);
};

// Generate random token for email verification, password reset, etc.
const generateRandomToken = () => {
  return crypto.randomBytes(32).toString('hex');
};

// Generate tenant ID (used when creating new agencies or individual accounts)
const generateTenantId = () => {
  const mongoose = require('mongoose');
  return new mongoose.Types.ObjectId();
};

// Create user session data
const createUserSession = (user, token) => {
  return {
    user: {
      id: user._id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      fullName: user.getFullName(),
      userType: user.userType,
      role: user.role,
      avatar: user.avatar,
      tenantId: user.tenantId,
      agencyId: user.agencyId,
      isEmailVerified: user.isEmailVerified,
      timezone: user.timezone
    },
    token,
    expiresIn: process.env.JWT_EXPIRE || '7d'
  };
};

// Validate password strength
const validatePassword = (password) => {
  const minLength = 6;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumbers = /\d/.test(password);
  const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

  const errors = [];

  if (password.length < minLength) {
    errors.push(`Password must be at least ${minLength} characters long`);
  }

  if (!hasUpperCase) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!hasLowerCase) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!hasNumbers) {
    errors.push('Password must contain at least one number');
  }

  if (!hasSpecialChar) {
    errors.push('Password must contain at least one special character');
  }

  return {
    isValid: errors.length === 0,
    errors
  };
};

// Validate email format
const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

// Generate secure cookie options
const getCookieOptions = () => {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  };
};

// Extract user agent information
const extractUserAgent = (req) => {
  return {
    userAgent: req.get('User-Agent') || '',
    ip: req.ip || req.connection.remoteAddress || '',
    timestamp: new Date()
  };
};

// Rate limiting key generator
const generateRateLimitKey = (req, suffix = '') => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';
  const key = `${ip}:${Buffer.from(userAgent).toString('base64')}`;
  return suffix ? `${key}:${suffix}` : key;
};

module.exports = {
  generateToken,
  verifyToken,
  generateRefreshToken,
  hashPassword,
  comparePassword,
  generateRandomToken,
  generateTenantId,
  createUserSession,
  validatePassword,
  validateEmail,
  getCookieOptions,
  extractUserAgent,
  generateRateLimitKey
};