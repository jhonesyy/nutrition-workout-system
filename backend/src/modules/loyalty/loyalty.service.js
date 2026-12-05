const pool = require('../../config/db');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// --------------------------------------------------
// Points balance
// --------------------------------------------------
const getPoints = async (userId) => {
  const result = await pool.query(
    `SELECT total_points, lifetime_points, updated_at
     FROM loyalty_points
     WHERE user_id = $1`,
    [userId]
  );

  if (result.rows.length === 0) {
    await pool.query(
      `INSERT INTO loyalty_points (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    return { total_points: 0, lifetime_points: 0 };
  }

  return result.rows[0];
};

// --------------------------------------------------
// OLD flow (optional keep): user generates personal QR
// --------------------------------------------------
const generateQRPayload = async (userId, rewardPoints = 50) => {
  const points = Number(rewardPoints);

  if (!Number.isSafeInteger(points) || points <= 0) {
    throw new Error('Invalid redemption points');
  }

  const memberId = Number(userId);

  if (!Number.isSafeInteger(memberId) || memberId <= 0) {
    throw new Error('Invalid member account');
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = Math.floor(Date.now() / 1000) + 15 * 60;

  const payload = {
    type: 'loyalty_redeem',
    userId: memberId,
    points,
    nonce,
    exp: expiresAt
  };

  const token = jwt.sign(payload, process.env.JWT_SECRET);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO loyalty_points (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [memberId]
    );

    await client.query(
      `INSERT INTO loyalty_transactions
         (user_id, points, type, description, reference_id, status, expires_at)
       VALUES ($1, $2, 'redeem', 'QR generated - pending scan', $3, 'pending', CURRENT_TIMESTAMP + INTERVAL '15 minutes')`,
      [memberId, -points, nonce]
    );

    await client.query('COMMIT');

    return {
      qr_token: token,
      reference_id: nonce,
      points,
      expires_in_seconds: 15 * 60,
      message: 'Show this QR to gym staff. Valid for 15 minutes.'
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
// Staff validates old-style user QR
const redeemQR = async (qrToken) => {
  let decoded;

  try {
    decoded = jwt.verify(qrToken, process.env.JWT_SECRET);
  } catch (err) {
    throw new Error('Invalid or expired QR code');
  }

  // sweep expired pending QRs first (separate txn; does not affect this QR's lock)
  await expirePendingQRs();

  if (
    decoded.type !== 'loyalty_redeem' ||
    !decoded.nonce ||
    !Number.isSafeInteger(Number(decoded.userId)) ||
    !Number.isSafeInteger(Number(decoded.points)) ||
    Number(decoded.userId) <= 0 ||
    Number(decoded.points) <= 0
  ) {
    throw new Error('Invalid QR type');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const transaction = await client.query(
      `SELECT id, user_id, points, description, status, expires_at
       FROM loyalty_transactions
       WHERE reference_id = $1
         AND user_id = $2
         AND type = 'redeem'
       FOR UPDATE`,
      [decoded.nonce, Number(decoded.userId)]
    );

    if (!transaction.rows.length) {
      throw new Error('QR redemption record not found');
    }

    const record = transaction.rows[0];

    if (
      Number(record.points) !== -Number(decoded.points) ||
      record.description !== 'QR generated - pending scan' ||
      record.status !== 'pending' ||
      !(record.expires_at === null || new Date(record.expires_at).getTime() > Date.now())
    ) {
      throw new Error('This QR code has already been used');
    }

    const balanceResult = await client.query(
      `SELECT total_points
       FROM loyalty_points
       WHERE user_id = $1
       FOR UPDATE`,
      [Number(decoded.userId)]
    );

    if (!balanceResult.rows.length) {
      throw new Error('Loyalty balance record not found for member');
    }

    const balance = Number(balanceResult.rows[0].total_points);

    if (balance < Number(decoded.points)) {
      throw new Error(`Not enough points. You have ${balance}, need ${Number(decoded.points)}`);
    }

    await client.query(
      `UPDATE loyalty_points
       SET total_points = total_points - $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2`,
      [Number(decoded.points), Number(decoded.userId)]
    );

    const updated = await client.query(
      `UPDATE loyalty_transactions
       SET status = 'completed',
           description = 'QR redeemed successfully',
           redeemed_at = CURRENT_TIMESTAMP
       WHERE id = $1
         AND status = 'pending'
         AND description = 'QR generated - pending scan'
       RETURNING id`,
      [record.id]
    );

    if (!updated.rows.length) {
      throw new Error('This QR code has already been used');
    }

    await client.query('COMMIT');

    return {
      success: true,
      user_id: Number(decoded.userId),
      points_redeemed: Number(decoded.points),
      message: 'Reward redeemed successfully'
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
// --------------------------------------------------
// NEW flow: Admin generates QR for a posted reward
// --------------------------------------------------
const generateRewardQR = async (rewardId) => {
  const result = await pool.query(
    `SELECT id, name, points_required, description, is_active
     FROM rewards
     WHERE id = $1`,
    [rewardId]
  );

  const reward = result.rows[0];
  if (!reward) {
    throw new Error('Reward not found');
  }
  if (!reward.is_active) {
    throw new Error('Reward is inactive');
  }

  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = Math.floor(Date.now() / 1000) + 30 * 60; // 30 min

  const payload = {
    type: 'reward_claim',
    reward_id: reward.id,
    reward_name: reward.name,
    points_required: reward.points_required,
    nonce,
    exp: expiresAt
  };

  const qr_token = jwt.sign(payload, process.env.JWT_SECRET);

  return {
    qr_token,
    reward_id: reward.id,
    reward_name: reward.name,
    points_required: reward.points_required,
    expires_in_seconds: 30 * 60,
    message: 'QR ready. Members scan this with NutriFit to claim the reward.'
  };
};

// --------------------------------------------------
// NEW flow: User scans admin QR in NutriFit app
// --------------------------------------------------
const scanRewardQR = async (userId, qrToken) => {
  let decoded;

  try {
    decoded = jwt.verify(qrToken, process.env.JWT_SECRET);
  } catch (err) {
    throw new Error('Invalid or expired QR code');
  }

  if (
    decoded.type !== 'reward_claim' ||
    !decoded.nonce ||
    !decoded.reward_id
  ) {
    throw new Error('Invalid QR type');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Serialize claims for this reward.
    const rewardResult = await client.query(
      `SELECT id, name, points_required, is_active
       FROM rewards
       WHERE id = $1
       FOR UPDATE`,
      [decoded.reward_id]
    );

    const reward = rewardResult.rows[0];

    if (!reward || !reward.is_active) {
      throw new Error('This reward is no longer available');
    }

    // Check token reuse inside the transaction.
    const used = await client.query(
      `SELECT id
       FROM loyalty_transactions
       WHERE reference_id = $1
         AND status = 'completed'
         AND description ILIKE 'Reward claimed:%'
       LIMIT 1`,
      [decoded.nonce]
    );

    if (used.rows.length > 0) {
      throw new Error('This QR code has already been used');
    }

    // Ensure the member has a points row.
    await client.query(
      `INSERT INTO loyalty_points (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );

    // Lock the member's balance before checking or deducting.
    const balanceResult = await client.query(
      `SELECT total_points
       FROM loyalty_points
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );

    if (!balanceResult.rows.length) {
      throw new Error('Loyalty balance record not found for member');
    }

    const currentPoints = Number(balanceResult.rows[0].total_points);
    const pointsNeeded = Number(reward.points_required);

    if (currentPoints < pointsNeeded) {
      throw new Error(
        `Not enough points. You have ${currentPoints}, need ${pointsNeeded}`
      );
    }

    await client.query(
      `UPDATE loyalty_points
       SET total_points = total_points - $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2`,
      [pointsNeeded, userId]
    );

    await client.query(
      `INSERT INTO loyalty_transactions
         (user_id, points, type, description, reference_id, status, redeemed_at)
       VALUES ($1, $2, 'redeem', $3, $4, 'completed', CURRENT_TIMESTAMP)`,
      [
        userId,
        -pointsNeeded,
        `Reward claimed: ${reward.name}`,
        decoded.nonce
      ]
    );

    await client.query('COMMIT');

    return {
      success: true,
      reward_id: reward.id,
      reward_name: reward.name,
      points_spent: pointsNeeded,
      remaining_points: currentPoints - pointsNeeded,
      message: `Successfully claimed: ${reward.name}`
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

// --------------------------------------------------
// Pending QR cancellation + expiration (no points deducted)
// --------------------------------------------------
const cancelPendingQR = async (userId, reference) => {
  const memberId = Number(userId);
  if (!Number.isSafeInteger(memberId) || memberId <= 0) throw new Error('Invalid member account');
  if (!reference) throw new Error('QR reference required');

  // sweep expired pending QRs first so past-due rows don't remain pending indefinitely
  await expirePendingQRs();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE loyalty_transactions
       SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP
       WHERE user_id = $1
         AND (reference_id = $2 OR id::text = $2)
         AND type = 'redeem'
         AND status = 'pending'
         AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
       RETURNING id`,
      [memberId, String(reference)]
    );
    if (!updated.rows.length) throw new Error('No pending QR to cancel');
    await client.query('COMMIT');
    return { success: true, cancelled_id: updated.rows[0].id };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const expirePendingQRs = async () => {
  const result = await pool.query(
    `UPDATE loyalty_transactions
     SET status = 'expired'
     WHERE type = 'redeem'
       AND status = 'pending'
       AND expires_at IS NOT NULL
       AND expires_at < CURRENT_TIMESTAMP
     RETURNING id`
  );
  return { expired: result.rows.length };
};

// --------------------------------------------------
// History / admin lists
// --------------------------------------------------
const getHistory = async (userId) => {
  const result = await pool.query(
    `SELECT id, reference_id, points, type, description, created_at, status, redeemed_at, cancelled_at, expires_at
     FROM loyalty_transactions
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 50`,
    [userId]
  );
  return result.rows;
};

const getAllTransactions = async (limit = 50) => {
  const result = await pool.query(
    `SELECT lt.id, lt.user_id, u.email, u.full_name,
            lt.points, lt.type, lt.description, lt.reference_id, lt.created_at,
            lt.status, lt.redeemed_at, lt.cancelled_at, lt.expires_at
     FROM loyalty_transactions lt
     JOIN users u ON u.id = lt.user_id
     ORDER BY lt.created_at DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
};

const getRecentRedemptions = async (limit = 20) => {
  const result = await pool.query(
    `SELECT lt.id, lt.user_id, u.email, u.full_name,
            lt.points, lt.type, lt.description, lt.reference_id, lt.created_at,
            lt.status, lt.redeemed_at, lt.cancelled_at, lt.expires_at
     FROM loyalty_transactions lt
     JOIN users u ON u.id = lt.user_id
     WHERE lt.type = 'redeem'
       AND lt.status = 'completed'
       AND lt.description <> 'QR generated - pending scan'
     ORDER BY COALESCE(lt.redeemed_at, lt.created_at) DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
};

module.exports = {
  getPoints,
  generateQRPayload,
  redeemQR,
  generateRewardQR,
  scanRewardQR,
  cancelPendingQR,
  expirePendingQRs,
  getHistory,
  getAllTransactions,
  getRecentRedemptions
};
