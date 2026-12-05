const express = require('express');
const router = express.Router();
const {
  getSettings,
  updateSettings,
  listRewards,
  addReward,
  editReward,
  removeReward
} = require('./gym.controller');
const { authenticateToken, authorizeRoles } = require('../../middleware/auth.middleware');
const {
  createAttendanceToken,
  getAttendanceStatus,
  verifyAttendance,
  linkWorkout
} = require('./gym.attendance.controller');

// Public gym profile only. Reward catalogs contain member-facing and admin-only data.
router.get('/settings', getSettings);

// Members receive active rewards only; staff can also view inactive rewards.
router.get(
  '/rewards',
  authenticateToken,
  authorizeRoles('user', 'admin', 'super_admin', 'gym_manager'),
  listRewards
);

// Admin only
router.put(
  '/settings',
  authenticateToken,
  authorizeRoles('admin', 'super_admin', 'gym_manager'),
  updateSettings
);
router.post(
  '/rewards',
  authenticateToken,
  authorizeRoles('admin', 'super_admin', 'gym_manager'),
  addReward
);
router.put(
  '/rewards/:id',
  authenticateToken,
  authorizeRoles('admin', 'super_admin', 'gym_manager'),
  editReward
);
router.delete(
  '/rewards/:id',
  authenticateToken,
  authorizeRoles('admin', 'super_admin', 'gym_manager'),
  removeReward
);

// Member attendance: members generate their own short-lived credentials.
router.post(
  '/attendance/token',
  authenticateToken,
  authorizeRoles('user'),
  createAttendanceToken
);

router.get(
  '/attendance/status',
  authenticateToken,
  authorizeRoles('user'),
  getAttendanceStatus
);

// Staff-only attendance verification.
router.post(
  '/attendance/check-in',
  authenticateToken,
  authorizeRoles('admin', 'super_admin', 'gym_manager'),
  verifyAttendance
);

// Optional link between a member-owned workout log and verified attendance.
router.post(
  '/attendance/:attendanceId/link-workout',
  authenticateToken,
  authorizeRoles('user'),
  linkWorkout
);

module.exports = router;
