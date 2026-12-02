const pool = require('../../config/db');
const loyaltyService = require('../loyalty/loyalty.service');

const STEP_GOAL = 8000;
const POINTS_FOR_GOAL = 20;

// Award the daily step bonus at most once per member per day.
// The unique reference_id makes this safe under concurrent syncs.
const awardDailyStepBonus = async (userId, stepsValue) => {
  if (stepsValue < STEP_GOAL) return null;

  const referenceId = `steps_${userId}_${new Date()
    .toISOString()
    .slice(0, 10)}`;

  const existing = await pool.query(
    `SELECT id FROM loyalty_transactions WHERE reference_id = $1 LIMIT 1`,
    [referenceId]
  );

  if (existing.rows.length > 0) return null;

  return loyaltyService.addPoints(
    userId,
    POINTS_FOR_GOAL,
    `Daily step goal reached (${stepsValue} steps)`,
    referenceId
  );
};

// Sync / upsert today's activity data
const syncActivity = async (userId, { steps, active_calories }) => {
  const stepsValue = parseInt(steps) || 0;
  const caloriesValue = parseFloat(active_calories) || 0;

  const result = await pool.query(
    `INSERT INTO health_activity_logs (user_id, steps, active_calories, log_date)
     VALUES ($1, $2, $3, CURRENT_DATE)
     ON CONFLICT (user_id, log_date)
     DO UPDATE SET
       steps = EXCLUDED.steps,
       active_calories = EXCLUDED.active_calories,
       updated_at = CURRENT_TIMESTAMP
     RETURNING *`,
    [userId, stepsValue, caloriesValue]
  );

  try {
    await awardDailyStepBonus(userId, stepsValue);
  } catch (bonusError) {
    // A points failure must not fail the activity sync itself.
    console.error('Daily step reward failed:', bonusError.message);
  }

  return result.rows[0];
};

// Get today's activity
const getTodayActivity = async (userId) => {
  const result = await pool.query(
    `SELECT steps, active_calories, log_date, updated_at
     FROM health_activity_logs
     WHERE user_id = $1 AND log_date = CURRENT_DATE`,
    [userId]
  );

  if (result.rows.length === 0) {
    return { steps: 0, active_calories: 0, log_date: new Date().toISOString().slice(0, 10) };
  }

  return result.rows[0];
};

// Get activity history (last 7 days)
const getActivityHistory = async (userId) => {
  const result = await pool.query(
    `SELECT log_date, steps, active_calories
     FROM health_activity_logs
     WHERE user_id = $1
     ORDER BY log_date DESC
     LIMIT 7`,
    [userId]
  );
  return result.rows;
};

module.exports = {
  syncActivity,
  getTodayActivity,
  getActivityHistory
};