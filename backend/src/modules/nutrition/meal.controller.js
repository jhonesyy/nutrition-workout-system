const mealService = require('./meal.service');
const fs = require('fs').promises;
const path = require('path');
const {
  success,
  created,
  badRequest,
  notFound,
  error
} = require('../../utils/response');

const createMealLog = async (req, res) => {
  try {
    const meal = await mealService.logMeal(req.user.id, req.body);
    return created(res, { meal }, 'Meal logged successfully');
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const getMeals = async (req, res) => {
  try {
    const meals = await mealService.getTodayMeals(req.user.id);
    return success(res, meals);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getSummary = async (req, res) => {
  try {
    const summary = await mealService.getDailySummary(req.user.id);
    return success(res, summary);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const removeMeal = async (req, res) => {
  try {
    const deleted = await mealService.deleteMeal(req.user.id, req.params.id);

    if (!deleted) {
      return notFound(res, 'Meal log not found');
    }

    return success(res, null, 'Meal log deleted successfully');
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getRecommendations = async (req, res) => {
  try {
    const result = await mealService.recommendMeals(req.user.id);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const getAdminMealLogs = async (req, res) => {
  try {
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), 100)
      : 50;

    const date = req.query.date;

    if (date) {
      const isValidDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
      const parsedDate = new Date(`${date}T00:00:00Z`);

      if (
        !isValidDate ||
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== date
      ) {
        return badRequest(res, 'Invalid date. Use YYYY-MM-DD format.');
      }
    }

    const logs = date
      ? await mealService.getMealLogsByDate(date)
      : await mealService.getRecentMealLogs(limit);

    return success(res, { logs });
  } catch (err) {
    console.error(err);
    return error(res, err.message);
  }
};

const getMealImages = async (req, res) => {
  try {
    const portalRoot = path.resolve(__dirname, '../../../../admin-portal/member-portal');
    const imageRoot = path.join(portalRoot, 'images/meals');
    const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
    const images = [];

    const scanDirectory = async (directory) => {
      const entries = await fs.readdir(directory, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(directory, entry.name);

        if (entry.isDirectory()) {
          await scanDirectory(fullPath);
        } else if (
          entry.isFile() &&
          allowedExtensions.has(path.extname(entry.name).toLowerCase())
        ) {
          images.push(
            path.relative(portalRoot, fullPath).split(path.sep).join('/')
          );
        }
      }
    };

    await scanDirectory(imageRoot);
    res.set('Cache-Control', 'no-store');
    return success(res, { images });
  } catch (err) {
    if (err.code === 'ENOENT') {
      return success(res, { images: [] });
    }

    console.error('Meal image scan failed:', err);
    return error(res, 'Unable to scan meal images.');
  }
};

module.exports = {
  createMealLog,
  getMeals,
  getSummary,
  removeMeal,
  getRecommendations,
  getAdminMealLogs,
  getMealImages
};