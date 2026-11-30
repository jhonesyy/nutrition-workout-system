/**
 * Standard API response helpers
 * Usage:
 *   const { success, error } = require('../../utils/response');
 *   return success(res, user, 'User created', 201);
 *   return error(res, 'Email already exists', 400);
 */

const success = (res, data = null, message = 'Success', status = 200) => {
  return res.status(status).json({
    success: true,
    message,
    data
  });
};

const error = (res, message = 'Something went wrong', status = 500, details = null) => {
  const payload = {
    success: false,
    message
  };

  if (details && process.env.NODE_ENV !== 'production') {
    payload.error = details;
  }

  return res.status(status).json(payload);
};

module.exports = {
  success,
  error
};
