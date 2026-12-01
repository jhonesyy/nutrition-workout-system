const healthService = require('./health.service');
const {
  success,
  badRequest,
  error
} = require('../../utils/response');

const sync = async (req, res) => {
  try {
    const { steps, active_calories } = req.body;

    const result = await healthService.syncActivity(req.user.id, {
      steps,
      active_calories
    });

    return success(res, { activity: result }, 'Activity synced successfully');
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const getToday = async (req, res) => {
  try {
    const activity = await healthService.getTodayActivity(req.user.id);
    return success(res, activity);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getHistory = async (req, res) => {
  try {
    const history = await healthService.getActivityHistory(req.user.id);
    return success(res, history);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

module.exports = {
  sync,
  getToday,
  getHistory
};