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
    const msg = err.message || 'Redemption failed';
    if (/already been used/i.test(msg)) return res.status(409).json({ success: false, message: msg });
    if (/not found|no longer available/i.test(msg)) return res.status(404).json({ success: false, message: msg });
    if (/not enough points/i.test(msg)) return badRequest(res, msg);
    if (/invalid or expired|invalid qr type|invalid.*qr/i.test(msg)) return badRequest(res, msg);
    return error(res, 'Redemption failed');
  }
};

const cancelQR = async (req, res) => {
  try {
    const reference = req.body.reference_id || req.body.qr_reference || req.body.nonce;
    if (!reference) return badRequest(res, 'reference_id is required');
    const result = await loyaltyService.cancelPendingQR(req.user.id, reference);
    return success(res, result);
  } catch (err) {
    console.error(err);
    const msg = err.message || 'Cancellation failed';
    if (/no pending qr to cancel/i.test(msg)) return res.status(409).json({ success: false, message: msg });
    if (/invalid member account/i.test(msg)) return badRequest(res, msg);
    return error(res, msg);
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
    const msg = err.message || 'Reward scan failed';
    if (/already been used/i.test(msg)) return res.status(409).json({ success: false, message: msg });
    if (/no longer available|reward not found|not found/i.test(msg)) return res.status(404).json({ success: false, message: msg });
    if (/not enough points/i.test(msg)) return badRequest(res, msg);
    if (/invalid or expired|invalid qr type|invalid.*qr/i.test(msg)) return badRequest(res, msg);
    return error(res, 'Reward scan failed');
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
  cancelQR,
  getAllHistory,
  getRedemptions,
  generateRewardQr,
  scanReward
};