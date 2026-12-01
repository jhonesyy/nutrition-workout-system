const jwt = require('jsonwebtoken');

/**
 * Authenticates JWT and normalizes the user object.
 * After this middleware, ALWAYS use: req.user.id
 */
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token required'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }

    // Single source of truth
    req.user = {
      id: decoded.userId || decoded.id,   // support both old and new tokens temporarily
      email: decoded.email,
      role: decoded.role
    };

    next();
  });
};

/**
 * Role-based authorization middleware.
 * Usage: authorizeRoles('admin', 'super_admin', 'gym_manager')
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Insufficient permissions.'
      });
    }
    next();
  };
};

module.exports = {
  authenticateToken,
  authorizeRoles
};