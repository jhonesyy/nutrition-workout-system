const workoutService = require('./workout.service');
const weeklyChallengeService = require('./weekly-challenge.service');
const {
  success,
  created,
  badRequest,
  notFound,
  error
} = require('../../utils/response');

// ======================
// ADMIN / GENERAL
// ======================

const getExercises = async (req, res) => {
  try {
    const exercises = await workoutService.getAllExercises(req.query);
    return success(res, { exercises });
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getExercise = async (req, res) => {
  try {
    const exercise = await workoutService.getExerciseById(req.params.id);

    if (!exercise) {
      return notFound(res, 'Exercise not found');
    }

    return success(res, exercise);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const addExercise = async (req, res) => {
  try {
    const exercise = await workoutService.createExercise(req.body);
    return created(res, { exercise }, 'Exercise created');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const updateExercise = async (req, res) => {
  try {
    const exercise = await workoutService.updateExercise(req.params.id, req.body);

    if (!exercise) {
      return notFound(res, 'Exercise not found');
    }

    return success(res, { exercise }, 'Exercise updated');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const deleteExercise = async (req, res) => {
  try {
    const exercise = await workoutService.deleteExercise(req.params.id);

    if (!exercise) {
      return notFound(res, 'Exercise not found');
    }

    return success(res, null, 'Exercise deleted');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const getAdminLogs = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const logs = await workoutService.getAdminWorkoutLogs(limit);
    return success(res, { logs });
  } catch (err) {
    return error(res, err.message);
  }
};

// ======================
// MEMBER
// ======================

const getMyWorkoutPlan = async (req, res) => {
  try {
    const plan = await workoutService.generateWorkoutPlan(
      req.user.id,
      req.query.refresh === '1'
    );
    return success(res, plan);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const getMyWeeklyChallenges = async (req, res) => {
  try {
    const result = await weeklyChallengeService.getWeeklyChallenges(req.user.id);
    return success(res, result);
  } catch (err) {
    console.error('Weekly challenge error:', err);
    return badRequest(res, err.message);
  }
};

const getAdminWeeklyChallenges = async (req, res) => {
  try {
    const result = await weeklyChallengeService.getChallengeReviewList(
      req.query.week_start
    );
    return success(res, result);
  } catch (err) {
    console.error('Weekly challenge review error:', err);
    return badRequest(res, err.message);
  }
};

const verifyWeeklyChallenge = async (req, res) => {
  try {
    const result = await weeklyChallengeService.verifyChallenge(
      req.params.id,
      req.user.id
    );
    return success(
      res,
      result,
      'Weekly challenge verified and points awarded'
    );
  } catch (err) {
    console.error('Weekly challenge verification error:', err);
    return badRequest(res, err.message);
  }
};

const logWorkout = async (req, res) => {
  try {
    const log = await workoutService.logWorkout(req.user.id, req.body);

    // Challenge processing must never break a successful workout log.
    try {
      await weeklyChallengeService.updateProgressFromWorkoutLog(req.user.id, log);
    } catch (challengeError) {
      console.error('Weekly challenge progress update failed:', challengeError);
    }

    return created(res, { log }, 'Workout logged');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const getWeeklyStats = async (req, res) => {
  try {
    const stats = await workoutService.getWeeklyWorkoutStats(req.user.id);
    return success(res, stats);
  } catch (err) {
    console.error('Weekly workout stats error:', err);
    return error(res, 'Unable to load weekly workout statistics');
  }
};

const getMyLogs = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const logs = await workoutService.getMyWorkoutLogs(req.user.id, limit);
    return success(res, { history: logs });
  } catch (err) {
    return error(res, err.message);
  }
};

const getWorkoutRecommendations = async (req, res) => {
  try {
    const result = await workoutService.recommendWorkouts(req.user.id);
    return success(res, result);
  } catch (err) {
    console.error('Recommendation error:', err);
    return badRequest(res, err.message);
  }
};

// Alias
const getHistory = getMyLogs;

module.exports = {
  getExercises,
  getExercise,
  getMyWorkoutPlan,
  getMyWeeklyChallenges,
  getAdminWeeklyChallenges,
  verifyWeeklyChallenge,
  addExercise,
  updateExercise,
  deleteExercise,
  logWorkout,
  getMyLogs,
  getWeeklyStats,
  getHistory,
  getAdminLogs,
  getWorkoutRecommendations
};