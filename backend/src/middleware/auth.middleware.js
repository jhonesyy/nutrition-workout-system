const jwt = require('jsonwebtoken');
const pool = require('../config/db');

/**
 * Authenticates JWT and verifies that the account is still active.
 * After this middleware, use req.user.id and req.user.role.
 */
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Access token required'
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired token'
      });
    }

    const userId = decoded.userId || decoded.id || decoded.user_id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Invalid authentication token'
      });
    }

    try {
      const result = await pool.query(
        `SELECT id, email, role, is_active
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [userId]
      );

      const user = result.rows[0];

      if (!user || user.is_active !== true) {
        return res.status(401).json({
          success: false,
          message: 'Account is inactive or no longer exists'
        });
      }

      req.user = {
        id: user.id,
        userId: user.id,
        email: user.email,
        role: user.role
      };

      return next();
    } catch (dbError) {
      console.error('Authentication account lookup failed:', dbError.message);

      return res.status(503).json({
        success: false,
        message: 'Authentication service temporarily unavailable'
      });
    }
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

    return next();
  };
};

module.exports = {
  authenticateToken,
  authorizeRoles
};