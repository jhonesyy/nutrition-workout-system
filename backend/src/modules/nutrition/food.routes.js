const express = require('express');
const router = express.Router();

const {
  getFoods,
  getFood,
  addFood,
  updateFood,
  deleteFood,
  getSafeFoodsForUser,
  getFoodAllergenReviewQueue,
  reviewFoodAllergens
} = require('./food.controller');

const { authenticateToken, authorizeRoles } = require('../../middleware/auth.middleware');

router.get(
  '/review-queue',
  authenticateToken,
  authorizeRoles('admin', 'super_admin'),
  getFoodAllergenReviewQueue
);

router.post(
  '/:id/review',
  authenticateToken,
  authorizeRoles('admin', 'super_admin'),
  reviewFoodAllergens
);
router.get(
  '/',
  authenticateToken,
  authorizeRoles('admin', 'super_admin'),
  getFoods
);

router.get('/safe/list', authenticateToken, getSafeFoodsForUser);

router.post('/', authenticateToken, authorizeRoles('admin', 'super_admin'), addFood);

router.put('/:id', authenticateToken, authorizeRoles('admin', 'super_admin'), updateFood);

router.delete('/:id', authenticateToken, authorizeRoles('admin', 'super_admin'), deleteFood);

router.get(
  '/:id',
  authenticateToken,
  authorizeRoles('admin', 'super_admin'),
  getFood
);

module.exports = router;