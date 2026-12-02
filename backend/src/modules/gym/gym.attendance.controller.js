const attendanceService = require('./gym.attendance.service');

const handleError = (res, error) => {
  console.error('Gym attendance error:', error);

  const status = Number.isInteger(error.status)
    ? error.status
    : 500;

  const message = status >= 500
    ? 'Unable to process gym attendance.'
    : error.message;

  return res.status(status).json({
    success: false,
    message
  });
};

const createAttendanceToken = async (req, res) => {
  try {
    const result = await attendanceService.issueAttendanceToken(req.user.id);

    return res.status(201).json({
      success: true,
      message: 'Attendance QR and code generated.',
      attendance: result
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const getAttendanceStatus = async (req, res) => {
  try {
    const result = await attendanceService.getAttendanceStatus(req.user.id);

    return res.json({
      success: true,
      attendance: result
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const verifyAttendance = async (req, res) => {
  try {
    const result = await attendanceService.verifyAttendance(
      req.user.id,
      req.body
    );

    return res.json({
      success: true,
      message: 'Gym attendance verified.',
      result
    });
  } catch (error) {
    return handleError(res, error);
  }
};

const linkWorkout = async (req, res) => {
  try {
    const attendanceId = Number(req.params.attendanceId);
    const workoutLogId = Number(req.body.workout_log_id);

    if (
      !Number.isSafeInteger(attendanceId) || attendanceId <= 0 ||
      !Number.isSafeInteger(workoutLogId) || workoutLogId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Valid attendance ID and workout log ID are required.'
      });
    }

    const result = await attendanceService.linkWorkoutToAttendance(
      req.user.id,
      attendanceId,
      workoutLogId
    );

    return res.status(201).json({
      success: true,
      message: 'Workout linked to verified gym attendance.',
      link: result
    });
  } catch (error) {
    return handleError(res, error);
  }
};

module.exports = {
  createAttendanceToken,
  getAttendanceStatus,
  verifyAttendance,
  linkWorkout
};
