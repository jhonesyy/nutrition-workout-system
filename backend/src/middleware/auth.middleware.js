const jwt = require("jsonwebtoken");

/**
 * Authenticates JWT and normalizes the user object.
 * Supports both req.user.id and req.user.userId.
 */
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access token required"
    });
  }

  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET is not configured.");

    return res.status(500).json({
      success: false,
      message: "Authentication configuration error"
    });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
    if (err || !decoded || typeof decoded !== "object") {
      return res.status(403).json({
        success: false,
        message: "Invalid or expired token"
      });
    }

    const userId = decoded.userId ?? decoded.id ?? decoded.user_id;

    if (userId === undefined || userId === null || userId === "") {
      return res.status(403).json({
        success: false,
        message: "Invalid user identity in token"
      });
    }

    req.user = {
      id: userId,
      userId: userId,
      email: decoded.email,
      role: decoded.role
    };

    next();
  });
};

/**
 * Role-based authorization middleware.
 * Usage: authorizeRoles("admin", "super_admin", "gym_manager")
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Insufficient permissions."
      });
    }

    next();
  };
};

module.exports = {
  authenticateToken,
  authorizeRoles
};
