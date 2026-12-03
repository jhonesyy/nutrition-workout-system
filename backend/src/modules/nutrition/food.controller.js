const foodService = require('./food.service');

const {
  success,
  created,
  badRequest,
  notFound,
  error
} = require('../../utils/response');

const getFoods = async (req, res) => {
  try {
    const page = req.query.page || 1;
    const limit = req.query.limit || 50;
    const search = req.query.search || '';

    const result = await foodService.getAllFoods(
      page,
      search,
      limit
    );

    return success(res, result);
  } catch (err) {
    console.error('[Foods] Failed to load foods:', err);
    return error(res, 'Server error');
  }
};

const getFood = async (req, res) => {
  try {
    const food = await foodService.getFoodById(req.params.id);

    if (!food) {
      return notFound(res, 'Food not found');
    }

    return success(res, food);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const addFood = async (req, res) => {
  try {
    const food = await foodService.createFood(req.body);
    return created(res, { food }, 'Food added successfully');
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const updateFood = async (req, res) => {
  try {
    const food = await foodService.updateFood(
      req.params.id,
      req.body
    );

    if (!food) {
      return notFound(res, 'Food not found');
    }

    return success(res, { food }, 'Food updated successfully');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const deleteFood = async (req, res) => {
  try {
    const food = await foodService.softDeleteFood(req.params.id);

    if (!food) {
      return notFound(res, 'Food not found');
    }

    return success(res, null, 'Food deleted successfully');
  } catch (err) {
    return badRequest(res, err.message);
  }
};

const getFoodAllergenReviewQueue = async (req, res) => {
  try {
    const foods = await foodService.getFoodAllergenReviewQueue(
      req.query.search || ''
    );

    return success(res, foods);
  } catch (err) {
    console.error('[Foods] Failed to load allergen review queue:', err);
    return error(res, 'Failed to load allergen review queue');
  }
};

const reviewFoodAllergens = async (req, res) => {
  try {
    const result = await foodService.reviewFoodAllergens(
      req.params.id,
      req.user.id,
      req.body
    );

    return success(res, result, 'Allergen review saved successfully');
  } catch (err) {
    if (
      err.message === 'Active food not found.'
    ) {
      return notFound(res, err.message);
    }

    return badRequest(res, err.message);
  }
};
const getSafeFoodsForUser = async (req, res) => {
  try {
    const search = req.query.search || '';
    const foods = await foodService.getSafeFoods(
      req.user.id,
      search
    );

    return success(res, foods);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

module.exports = {
  getFoods,
  getFood,
  addFood,
  updateFood,
  deleteFood,
  getSafeFoodsForUser,
  getFoodAllergenReviewQueue,
  reviewFoodAllergens
};