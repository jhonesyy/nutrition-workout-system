const mealService = require('./meal.service');

const createMealLog = async (req, res) => {
  try {
    const meal = await mealService.logMeal(req.user.userId, req.body);
    res.status(201).json({
      message: 'Meal logged successfully',
      meal
    });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message });
  }
};

const getMeals = async (req, res) => {
  try {
    const meals = await mealService.getTodayMeals(req.user.userId);
    res.json(meals);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getSummary = async (req, res) => {
  try {
    const summary = await mealService.getDailySummary(req.user.userId);
    res.json(summary);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message });
  }
};

const removeMeal = async (req, res) => {
  try {
    const deleted = await mealService.deleteMeal(req.user.userId, req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Meal log not found' });
    }
    res.json({ message: 'Meal log deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getRecommendations = async (req, res) => {
  try {
    const result = await mealService.recommendMeals(req.user.userId);
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: error.message });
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
        return res.status(400).json({
          message: 'Invalid date. Use YYYY-MM-DD format.'
        });
      }
    }

    const logs = date
      ? await mealService.getMealLogsByDate(date)
      : await mealService.getRecentMealLogs(limit);

    res.json({ logs });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

const fs = require('fs').promises;
const path = require('path');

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
    res.json({ images });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return res.json({ images: [] });
    }

    console.error('Meal image scan failed:', error);
    res.status(500).json({ message: 'Unable to scan meal images.' });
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