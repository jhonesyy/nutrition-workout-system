
const pool = require('../../config/db');

// --------------------------------------------------
// WEEKLY CHALLENGE CONFIGURATION
// --------------------------------------------------

const POINTS = {
  easy: 10,
  medium: 20,
  hard: 35
};

const CHALLENGE_TEMPLATES = {
  easy: [
    {
      title: 'Start Strong',
      description: 'Complete your first workout day this week.'
    },
    {
      title: 'Build Your Habit',
      description: 'Get moving and complete at least one workout day.'
    },
    {
      title: 'Weekly Starter',
      description: 'Show up for one meaningful workout day.'
    }
  ],

  medium: [
    {
      title: 'Stay Consistent',
      description: 'Complete the required number of workout days this week.'
    },
    {
      title: 'Keep Moving',
      description: 'Stay active across multiple days this week.'
    },
    {
      title: 'Consistency Challenge',
      description: 'Build consistency by completing your weekly workout target.'
    }
  ],

  hard: [
    {
      title: 'Push Your Limits',
      description: 'Complete your full weekly workout challenge.'
    },
    {
      title: 'Weekly Warrior',
      description: 'Stay committed and complete your harder weekly target.'
    },
    {
      title: 'Strong Commitment',
      description: 'Finish your challenging weekly workout target.'
    }
  ]
};

// Targets based on assessment frequency.
const getTargets = (days) => {
  const targets = {
    2: { easy: 1, medium: 1, hard: 2 },
    3: { easy: 1, medium: 2, hard: 3 },
    4: { easy: 1, medium: 2, hard: 3 },
    5: { easy: 2, medium: 3, hard: 4 },
    6: { easy: 2, medium: 3, hard: 5 }
  };

  return targets[days] || null;
};

const randomItem = (items) =>
  items[Math.floor(Math.random() * items.length)];

// --------------------------------------------------
// PHILIPPINES WEEK CALCULATION
// Monday 00:00 through Sunday 23:59
// --------------------------------------------------

const getPhilippinesDate = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = {};

  for (const part of parts) {
    if (part.type !== 'literal') {
      values[part.type] = part.value;
    }
  }

  return `${values.year}-${values.month}-${values.day}`;
};

const getWeekForDate = (isoDate) => {
  const date = new Date(`${isoDate}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid week start date.');
  }

  const day = date.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;

  date.setUTCDate(date.getUTCDate() - daysSinceMonday);

  const weekStart = date.toISOString().slice(0, 10);

  date.setUTCDate(date.getUTCDate() + 6);

  const weekEnd = date.toISOString().slice(0, 10);

  return { weekStart, weekEnd };
};

const getCurrentWeek = () => getWeekForDate(getPhilippinesDate());

const resolveWeek = (weekStart) => {
  if (!weekStart) {
    return getCurrentWeek();
  }

  const value = String(weekStart).trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Week start must use YYYY-MM-DD format.');
  }

  return getWeekForDate(value);
};

// --------------------------------------------------
// WORKOUT-DAY PROGRESS
// Progress is calculated from logs, but points are only
// awarded after staff verify the challenge.
// --------------------------------------------------

const countWorkoutDays = async (db, userId, weekStart, weekEnd) => {
  const result = await db.query(
    `SELECT COUNT(
       DISTINCT (created_at AT TIME ZONE 'Asia/Manila')::date
     )::integer AS workout_days
     FROM workout.workout_logs
     WHERE user_id = $1
       AND (created_at AT TIME ZONE 'Asia/Manila')::date
           BETWEEN $2::date AND $3::date
       AND (
         COALESCE(sets_completed, 0) > 0
         OR COALESCE(duration_minutes, 0) > 0
       )`,
    [userId, weekStart, weekEnd]
  );

  return Number(result.rows[0]?.workout_days || 0);
};

const syncChallengeProgress = async (
  client,
  userId,
  setId,
  weekStart,
  weekEnd
) => {
  const workoutDays = await countWorkoutDays(
    client,
    userId,
    weekStart,
    weekEnd
  );

  await client.query(
    `UPDATE workout.weekly_challenges
     SET current_progress = LEAST($1::integer, target_workout_days)
     WHERE challenge_set_id = $2
       AND status = 'active'`,
    [workoutDays, setId]
  );

  return workoutDays;
};

// --------------------------------------------------
// CREATE OR RETRIEVE WEEKLY CHALLENGES
// --------------------------------------------------

const getWeeklyChallenges = async (userId) => {
  const assessmentResult = await pool.query(
    `SELECT workout_days_per_week, assessment_status
     FROM workout.user_workout_assessments
     WHERE user_id = $1`,
    [userId]
  );

  const assessment = assessmentResult.rows[0];

  if (!assessment || assessment.assessment_status !== 'completed') {
    throw new Error(
      'Complete your workout assessment before accessing weekly challenges.'
    );
  }

  const targets = getTargets(
    Number(assessment.workout_days_per_week)
  );

  if (!targets) {
    throw new Error('Invalid weekly workout frequency in assessment.');
  }

  const { weekStart, weekEnd } = getCurrentWeek();

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Expire unfinished challenges from previous weeks.
    await client.query(
      `UPDATE workout.weekly_challenges wc
       SET status = 'expired'
       FROM workout.weekly_challenge_sets ws
       WHERE wc.challenge_set_id = ws.id
         AND ws.user_id = $1
         AND ws.week_start < $2
         AND wc.status = 'active'`,
      [userId, weekStart]
    );

    // Create one challenge set per user per week.
    const setResult = await client.query(
      `INSERT INTO workout.weekly_challenge_sets (
         user_id,
         week_start,
         week_end
       )
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, week_start)
       DO NOTHING
       RETURNING id`,
      [userId, weekStart, weekEnd]
    );

    let setId = setResult.rows[0]?.id;

    if (!setId) {
      const existingSet = await client.query(
        `SELECT id
         FROM workout.weekly_challenge_sets
         WHERE user_id = $1
           AND week_start = $2
         FOR UPDATE`,
        [userId, weekStart]
      );

      setId = existingSet.rows[0].id;
    }

    // Generate exactly three challenges only once.
    const existingChallenges = await client.query(
      `SELECT id
       FROM workout.weekly_challenges
       WHERE challenge_set_id = $1`,
      [setId]
    );

    if (existingChallenges.rows.length === 0) {
      for (const difficulty of ['easy', 'medium', 'hard']) {
        const template = randomItem(
          CHALLENGE_TEMPLATES[difficulty]
        );

        await client.query(
          `INSERT INTO workout.weekly_challenges (
             challenge_set_id,
             challenge_type,
             title,
             description,
             difficulty,
             target_workout_days,
             reward_points
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            setId,
            difficulty,
            template.title,
            template.description,
            difficulty,
            targets[difficulty],
            POINTS[difficulty]
          ]
        );
      }
    }

    // Keep displayed progress in sync with saved workout logs.
    await syncChallengeProgress(
      client,
      userId,
      setId,
      weekStart,
      weekEnd
    );

    await client.query('COMMIT');

    const result = await pool.query(
      `SELECT
         ws.week_start,
         ws.week_end,
         wc.id,
         wc.challenge_type,
         wc.title,
         wc.description,
         wc.difficulty,
         wc.target_workout_days,
         wc.reward_points,
         wc.current_progress,
         wc.status,
         wc.completed_at,
         wc.points_awarded,
         (
           wc.status = 'active'
           AND wc.points_awarded = FALSE
           AND wc.current_progress >= wc.target_workout_days
         ) AS ready_for_verification
       FROM workout.weekly_challenge_sets ws
       JOIN workout.weekly_challenges wc
         ON wc.challenge_set_id = ws.id
       WHERE ws.id = $1
       ORDER BY
         CASE wc.difficulty
           WHEN 'easy' THEN 1
           WHEN 'medium' THEN 2
           WHEN 'hard' THEN 3
         END`,
      [setId]
    );

    return {
      week_start: weekStart,
      week_end: weekEnd,
      challenges: result.rows
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// --------------------------------------------------
// UPDATE DISPLAY PROGRESS
// Called after a workout log is successfully inserted.
// Points are intentionally not awarded here.
// --------------------------------------------------

const updateProgressFromWorkoutLog = async (userId, log) => {
  if (!log || !log.created_at) return [];

  const hasActivity =
    Number(log.sets_completed || 0) > 0 ||
    Number(log.duration_minutes || 0) > 0;

  if (!hasActivity) return [];

  const { weekStart, weekEnd } = getCurrentWeek();

  // Use the server-generated creation timestamp in Philippines time.
  const createdDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(log.created_at));

  if (createdDate < weekStart || createdDate > weekEnd) {
    return [];
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const setResult = await client.query(
      `SELECT id
       FROM workout.weekly_challenge_sets
       WHERE user_id = $1
         AND week_start = $2
       FOR UPDATE`,
      [userId, weekStart]
    );

    if (setResult.rows.length === 0) {
      await client.query('COMMIT');
      return [];
    }

    await syncChallengeProgress(
      client,
      userId,
      setResult.rows[0].id,
      weekStart,
      weekEnd
    );

    await client.query('COMMIT');
    return [];

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// --------------------------------------------------
// STAFF REVIEW
// Staff see the stored progress plus the workout days
// found in the logs before approving any award.
// --------------------------------------------------

const getChallengeReviewList = async (weekStartInput) => {
  const { weekStart, weekEnd } = resolveWeek(weekStartInput);

  const result = await pool.query(
    `SELECT
       wc.id,
       wc.challenge_set_id,
       ws.user_id,
       ws.week_start,
       ws.week_end,
       u.full_name,
       u.email,
       wc.challenge_type,
       wc.title,
       wc.description,
       wc.difficulty,
       wc.target_workout_days,
       wc.reward_points,
       wc.current_progress,
       wc.status,
       wc.completed_at,
       wc.points_awarded,
       COALESCE(activity.workout_days, 0)::integer AS workout_days,
       (
         wc.status IN ('active', 'expired')
         AND wc.points_awarded = FALSE
         AND COALESCE(activity.workout_days, 0) >= wc.target_workout_days
       ) AS ready_for_verification
     FROM workout.weekly_challenges wc
     JOIN workout.weekly_challenge_sets ws
       ON ws.id = wc.challenge_set_id
     JOIN core.users u
       ON u.id = ws.user_id
     LEFT JOIN LATERAL (
       SELECT COUNT(
         DISTINCT (wl.created_at AT TIME ZONE 'Asia/Manila')::date
       )::integer AS workout_days
       FROM workout.workout_logs wl
       WHERE wl.user_id = ws.user_id
         AND (wl.created_at AT TIME ZONE 'Asia/Manila')::date
             BETWEEN ws.week_start AND ws.week_end
         AND (
           COALESCE(wl.sets_completed, 0) > 0
           OR COALESCE(wl.duration_minutes, 0) > 0
         )
     ) activity ON TRUE
     WHERE ws.week_start = $1::date
     ORDER BY
       (
         wc.status IN ('active', 'expired')
         AND wc.points_awarded = FALSE
         AND COALESCE(activity.workout_days, 0) >= wc.target_workout_days
       ) DESC,
       u.full_name,
       CASE wc.difficulty
         WHEN 'easy' THEN 1
         WHEN 'medium' THEN 2
         WHEN 'hard' THEN 3
       END`,
    [weekStart]
  );

  return {
    week_start: weekStart,
    week_end: weekEnd,
    challenges: result.rows
  };
};

// --------------------------------------------------
// STAFF VERIFICATION AND AWARD
// The challenge row is locked so points can only be
// credited once, even if staff click twice.
// --------------------------------------------------

const verifyChallenge = async (challengeId, staffUserId) => {
  const id = Number(challengeId);
  const staffId = Number(staffUserId);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Invalid weekly challenge.');
  }

  if (!Number.isSafeInteger(staffId) || staffId <= 0) {
    throw new Error('Invalid staff account.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const challengeResult = await client.query(
      `SELECT
         wc.*,
         ws.user_id,
         ws.week_start,
         ws.week_end,
         u.full_name,
         u.email
       FROM workout.weekly_challenges wc
       JOIN workout.weekly_challenge_sets ws
         ON ws.id = wc.challenge_set_id
       JOIN core.users u
         ON u.id = ws.user_id
       WHERE wc.id = $1
       FOR UPDATE OF wc`,
      [id]
    );

    const challenge = challengeResult.rows[0];

    if (!challenge) {
      throw new Error('Weekly challenge not found.');
    }

    if (challenge.points_awarded || challenge.status === 'completed') {
      throw new Error('This weekly challenge has already been awarded.');
    }

    if (!['active', 'expired'].includes(challenge.status)) {
      throw new Error('Only active or expired weekly challenges can be verified.');
    }

    const workoutDays = await countWorkoutDays(
      client,
      challenge.user_id,
      challenge.week_start,
      challenge.week_end
    );

    const target = Number(challenge.target_workout_days);

    if (workoutDays < target) {
      throw new Error(
        `Member has completed ${workoutDays} of ${target} required workout days.`
      );
    }

    const referenceId = `weekly-challenge:${challenge.id}`;

    // Guard against a leftover transaction from an older award attempt.
    const existingAward = await client.query(
      `SELECT id
       FROM loyalty.loyalty_transactions
       WHERE reference_id = $1
       LIMIT 1`,
      [referenceId]
    );

    if (existingAward.rows.length > 0) {
      throw new Error('This weekly challenge award is already recorded.');
    }

    await client.query(
      `INSERT INTO loyalty.loyalty_points (
         user_id,
         total_points,
         lifetime_points
       )
       VALUES ($1, 0, 0)
       ON CONFLICT (user_id)
       DO NOTHING`,
      [challenge.user_id]
    );

    const points = Number(challenge.reward_points);

    await client.query(
      `UPDATE loyalty.loyalty_points
       SET total_points = total_points + $1,
           lifetime_points = lifetime_points + $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE user_id = $2`,
      [points, challenge.user_id]
    );

    await client.query(
      `INSERT INTO loyalty.loyalty_transactions (
         user_id,
         points,
         type,
         description,
         reference_id
       )
       VALUES ($1, $2, 'earn', $3, $4)`,
      [
        challenge.user_id,
        points,
        `Weekly workout challenge verified by staff: ${challenge.title}`,
        referenceId
      ]
    );

    const updatedResult = await client.query(
      `UPDATE workout.weekly_challenges
       SET current_progress = $1,
           status = 'completed',
           completed_at = CURRENT_TIMESTAMP,
           points_awarded = TRUE
       WHERE id = $2
       RETURNING
         id,
         challenge_set_id,
         challenge_type,
         title,
         description,
         difficulty,
         target_workout_days,
         reward_points,
         current_progress,
         status,
         completed_at,
         points_awarded`,
      [target, challenge.id]
    );

    const balanceResult = await client.query(
      `SELECT total_points, lifetime_points
       FROM loyalty.loyalty_points
       WHERE user_id = $1`,
      [challenge.user_id]
    );

    await client.query('COMMIT');

    return {
      challenge: updatedResult.rows[0],
      member: {
        id: challenge.user_id,
        full_name: challenge.full_name,
        email: challenge.email
      },
      week_start: challenge.week_start,
      week_end: challenge.week_end,
      workout_days: workoutDays,
      points_awarded: points,
      total_points: Number(balanceResult.rows[0]?.total_points || 0),
      lifetime_points: Number(
        balanceResult.rows[0]?.lifetime_points || 0
      ),
      verified_by: staffId
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  getWeeklyChallenges,
  updateProgressFromWorkoutLog,
  getChallengeReviewList,
  verifyChallenge
};
