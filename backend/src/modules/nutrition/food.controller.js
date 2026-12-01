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
    const search = req.query.search || '';
    const foods = await foodService.getAllFoods(search);
    return success(res, foods);
  } catch (err) {
    console.error(err);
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
    return error(res, 'Server error');
  }
};

const updateFood = async (req, res) => {
  try {
    const food = await foodService.updateFood(req.params.id, req.body);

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

const getSafeFoodsForUser = async (req, res) => {
  try {
    const search = req.query.search || '';
    const foods = await foodService.getSafeFoods(req.user.id, search);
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
  getSafeFoodsForUser
};