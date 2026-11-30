const authService = require('./auth.service');
const { success, error } = require('../../utils/response');

const register = async (req, res) => {
  try {
    const { email, password, full_name } = req.body;

    if (!email || !password || !full_name) {
      return error(res, 'Email, password, and full name are required', 400);
    }

    const user = await authService.registerUser({ email, password, full_name });

    return success(res, user, 'User registered successfully', 201);
  } catch (err) {
    return error(res, err.message, 400);
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return error(res, 'Email and password are required', 400);
    }

    const result = await authService.loginUser({ email, password });

    return success(res, result, 'Login successful');
  } catch (err) {
    return error(res, err.message, 401);
  }
};

const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return error(res, 'current_password and new_password are required', 400);
    }

    if (new_password.length < 6) {
      return error(res, 'New password must be at least 6 characters', 400);
    }

    await authService.changePassword(
      req.user.id,
      current_password,
      new_password
    );

    return success(res, null, 'Password changed successfully');
  } catch (err) {
    return error(res, err.message, 400);
  }
};

module.exports = {
  register,
  login,
  changePassword
};
