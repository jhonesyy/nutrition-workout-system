const authService = require('./auth.service');
const { success, created, badRequest, unauthorized, error } = require('../../utils/response');

const register = async (req, res) => {
  try {
    const { email, password, full_name, date_of_birth } = req.body;

    if (!email || !password || !full_name || !date_of_birth) {
      return badRequest(res, 'Email, password, full name, and date of birth are required');
    }

    if (password.length < 8) {
      return badRequest(res, 'Password must be at least 8 characters');
    }

    const user = await authService.registerUser({ email, password, full_name, date_of_birth });

    return created(res, { user }, 'User registered successfully');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return badRequest(res, 'Email and password are required');
    }

    const result = await authService.loginUser({ email, password });

    return success(res, result, 'Login successful');
  } catch (err) {
    return unauthorized(res, err.message);
  }
};

const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return badRequest(res, 'current_password and new_password are required');
    }

    if (new_password.length < 8) {
      return badRequest(res, 'New password must be at least 8 characters');
    }

    // ✅ Now using the standardized req.user.id
    await authService.changePassword(
      req.user.id,
      current_password,
      new_password
    );

    return success(res, null, 'Password changed successfully');
  } catch (err) {
    const message = err.message || '';
    if (message === 'User not found') {
      return notFound(res, 'User not found');
    }
    if (message === 'Current password is incorrect') {
      return unauthorized(res, 'Current password is incorrect');
    }
    if (
      message === 'current_password and new_password are required' ||
      message === 'New password must be at least 8 characters'
    ) {
      return badRequest(res, message);
    }
    return badRequest(res, err.message);
  }
};

module.exports = {
  register,
  login,
  changePassword
};
