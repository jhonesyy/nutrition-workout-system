const loyaltyService = require('./loyalty.service');
const {
  success,
  created,
  badRequest,
  error
} = require('../../utils/response');

// -------------------- User --------------------
const getMyPoints = async (req, res) => {
  try {
    const points = await loyaltyService.getPoints(req.user.id);
    return success(res, points);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const getMyHistory = async (req, res) => {
  try {
    const history = await loyaltyService.getHistory(req.user.id);
    return success(res, history);
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const earnPoints = async (req, res) => {
  try {
    const { points, description } = req.body;

    if (!points || points <= 0) {
      return badRequest(res, 'Valid points required');
    }

    const result = await loyaltyService.addPoints(
      req.user.id,
      points,
      description || 'Manual points'
    );

    return success(res, result, 'Points added');
  } catch (err) {
    console.error(err);
    return error(res, 'Server error');
  }
};

const generateQR = async (req, res) => {
  try {
    const points = parseInt(req.body.points, 10) || 50;
    const result = await loyaltyService.generateQRPayload(req.user.id, points);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const redeemQR = async (req, res) => {
  try {
    const qrToken = req.body.qr_token || req.body.token;

    if (!qrToken) {
      return badRequest(res, 'qr_token is required');
    }

    const result = await loyaltyService.redeemQR(qrToken);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

// -------------------- NEW flow --------------------
const generateRewardQr = async (req, res) => {
  try {
    const rewardId = parseInt(req.body.reward_id, 10);

    if (!rewardId) {
      return badRequest(res, 'reward_id is required');
    }

    const result = await loyaltyService.generateRewardQR(rewardId);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

const scanReward = async (req, res) => {
  try {
    const qrToken = req.body.qr_token || req.body.token;

    if (!qrToken) {
      return badRequest(res, 'qr_token is required');
    }

    const result = await loyaltyService.scanRewardQR(req.user.id, qrToken);
    return success(res, result);
  } catch (err) {
    console.error(err);
    return badRequest(res, err.message);
  }
};

// -------------------- Admin lists --------------------
const getAllHistory = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const transactions = await loyaltyService.getAllTransactions(limit);
    return success(res, { transactions });
  } catch (err) {
    console.error(err);
    return error(res, err.message);
  }
};

const getRedemptions = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const redemptions = await loyaltyService.getRecentRedemptions(limit);
    return success(res, { redemptions });
  } catch (err) {
    console.error(err);
    return error(res, err.message);
  }
};

module.exports = {
  getMyPoints,
  getMyHistory,
  generateQR,
  redeemQR,
  earnPoints,
  getAllHistory,
  getRedemptions,
  generateRewardQr,
  scanReward
};