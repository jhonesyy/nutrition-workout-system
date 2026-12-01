const userService = require('./user.service');
const {
  success,
  created,
  badRequest,
  notFound,
  error
} = require('../../utils/response');

// ======================
// USER (own profile)
// ======================

const getMyProfile = async (req, res) => {
  try {
    const profile = await userService.getProfile(req.user.id);

    if (!profile) {
      return notFound(res, 'User not found');
    }

    return success(res, profile);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const updateMyProfile = async (req, res) => {
  try {
    const updated = await userService.upsertProfile(req.user.id, req.body);

    return success(res, { profile: updated }, 'Profile updated successfully');
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getTDEE = async (req, res) => {
  try {
    const result = await userService.calculateTDEE(req.user.id);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

// ======================
// ADMIN FUNCTIONS
// ======================

const listUsers = async (req, res) => {
  try {
    const users = await userService.getAllUsers();
    return success(res, { users });
  } catch (err) {
    console.error(err);
    return error(res, err.message);
  }
};

const createStaffAccount = async (req, res) => {
  try {
    let { email, password, full_name, role } = req.body;

    if (!email || !password || !full_name || !role) {
      return badRequest(res, 'email, password, full_name and role are required');
    }

    email = String(email).trim().toLowerCase();
    full_name = String(full_name).trim();
    password = String(password);

    if (!email.includes('@')) {
      return badRequest(res, 'Please provide a valid email address');
    }

    if (password.length < 8) {
      return badRequest(res, 'Password must be at least 8 characters');
    }

    if (full_name.length < 2) {
      return badRequest(res, 'Full name must be at least 2 characters');
    }

    if (!['admin', 'gym_manager', 'user'].includes(role)) {
      return badRequest(res, 'Role must be admin, gym_manager, or user');
    }

    const user = await userService.createStaffUser({
      email,
      password,
      full_name,
      role
    });

    return created(res, { user }, 'Account created successfully');
  } catch (err) {
    console.error('Create account error:', err);
    return badRequest(res, err.message);
  }
};

const setUserActiveStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    if (typeof is_active !== 'boolean') {
      return badRequest(res, 'is_active must be true or false');
    }

    // Prevent admin from deactivating themselves
    if (Number(id) === req.user.id) {
      return badRequest(res, 'You cannot deactivate your own account');
    }

    const user = await userService.setActiveStatus(id, is_active);

    return success(
      res,
      { user },
      `User ${is_active ? 'activated' : 'deactivated'} successfully`
    );
  } catch (err) {
    console.error('Set user status error:', err);
    return badRequest(res, err.message);
  }
};

module.exports = {
  getMyProfile,
  updateMyProfile,
  getTDEE,
  listUsers,
  createStaffAccount,
  setUserActiveStatus
};