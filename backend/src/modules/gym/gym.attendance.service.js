const crypto = require('crypto');
const pool = require('../../config/db');

const ATTENDANCE_TOKEN_TTL_SECONDS = 60;
const WEEKLY_VISIT_TARGET = 3;
const WEEKLY_REWARD_POINTS = 35;
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MINUTES = 10;

const sha256 = value =>
  crypto.createHash('sha256').update(value).digest('hex');

const attendanceError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const issueAttendanceToken = async userId => {
  const memberId = Number(userId);

  if (!Number.isSafeInteger(memberId) || memberId <= 0) {
    throw attendanceError('Invalid member account.');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const code = String(crypto.randomInt(100000, 1000000));
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const member = await client.query(
      `SELECT id
       FROM core.users
       WHERE id = $1
         AND is_active = TRUE
         AND role = 'user'
       FOR UPDATE`,
      [memberId]
    );

    if (!member.rows.length) {
      throw attendanceError('Active member account not found.', 404);
    }

    await client.query(
      `UPDATE gym.attendance_tokens
       SET revoked_at = CURRENT_TIMESTAMP
       WHERE user_id = $1
         AND used_at IS NULL
         AND revoked_at IS NULL`,
      [memberId]
    );

    const inserted = await client.query(
      `INSERT INTO gym.attendance_tokens
         (user_id, token_hash, code_hash, expires_at)
       VALUES
         ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '60 seconds')
       RETURNING id, expires_at`,
      [memberId, sha256(rawToken), sha256(code)]
    );

    await client.query('COMMIT');

    return {
      token: rawToken,
      code,
      expires_at: inserted.rows[0].expires_at,
      expires_in_seconds: ATTENDANCE_TOKEN_TTL_SECONDS
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Separate committed transaction. Failed attempts survive verification rollback.
const startVerificationAttempt = async staffUserId => {
  const staffId = Number(staffUserId);

  if (!Number.isSafeInteger(staffId) || staffId <= 0) {
    throw attendanceError('Invalid staff account.', 400);
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Serialize rate-limit checks for this staff account.
    await client.query(
      'SELECT pg_advisory_xact_lock(72103, $1::integer)',
      [staffId]
    );

    await client.query(
      `DELETE FROM gym.attendance_verification_attempts
       WHERE staff_user_id = $1
         AND attempted_at < CURRENT_TIMESTAMP - INTERVAL '1 day'`,
      [staffId]
    );

    const countResult = await client.query(
      `SELECT COUNT(*)::integer AS failed_attempts
       FROM gym.attendance_verification_attempts
       WHERE staff_user_id = $1
         AND succeeded = FALSE
         AND attempted_at > CURRENT_TIMESTAMP
           - ($2::integer * INTERVAL '1 minute')`,
      [staffId, ATTEMPT_WINDOW_MINUTES]
    );

    if (countResult.rows[0].failed_attempts >= MAX_FAILED_ATTEMPTS) {
      throw attendanceError(
        'Too many failed verification attempts. Try again in 10 minutes.',
        429
      );
    }

    const inserted = await client.query(
      `INSERT INTO gym.attendance_verification_attempts (staff_user_id)
       VALUES ($1)
       RETURNING id`,
      [staffId]
    );

    await client.query('COMMIT');
    return inserted.rows[0].id;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const verifyAttendance = async (staffUserId, input = {}) => {
  const staffId = Number(staffUserId);

  // This record commits before credential validation.
  // Failed credentials therefore remain counted after rollback.
  const attemptId = await startVerificationAttempt(staffId);

  const token = typeof input.token === 'string' ? input.token.trim() : '';
  const code = typeof input.code === 'string' ? input.code.trim() : '';

  if ((!token && !code) || (token && code)) {
    throw attendanceError(
      'Provide either an attendance QR token or a six-digit code.'
    );
  }

  if (code && !/^\d{6}$/.test(code)) {
    throw attendanceError('Enter a valid six-digit attendance code.');
  }

  if (token && token.length > 256) {
    throw attendanceError('Invalid attendance QR token.');
  }

  const lookupHash = sha256(token || code);
  const lookupColumn = token ? 'token_hash' : 'code_hash';
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Initial lookup does not lock token. Lock order must be member then token,
    // matching token issuance and preventing lock-order deadlocks.
    const initialTokenResult = await client.query(
      `SELECT id, user_id
       FROM gym.attendance_tokens
       WHERE ${lookupColumn} = $1`,
      [lookupHash]
    );

    const initialToken = initialTokenResult.rows[0];

    if (!initialToken) {
      throw attendanceError('Invalid or expired attendance credential.', 401);
    }

    // Serialize check-ins for this member. This also protects weekly award count.
    const memberResult = await client.query(
      `SELECT id, full_name, email, is_active, role
       FROM core.users
       WHERE id = $1
       FOR UPDATE`,
      [initialToken.user_id]
    );

    const member = memberResult.rows[0];

    if (!member || member.role !== 'user' || member.is_active !== true) {
      throw attendanceError('Invalid or expired attendance credential.', 401);
    }

    // Re-read and lock token after locking member. Recheck all token state.
    const tokenResult = await client.query(
      `SELECT
         id,
         user_id,
         expires_at,
         used_at,
         revoked_at,
         (expires_at > CURRENT_TIMESTAMP) AS not_expired
       FROM gym.attendance_tokens
       WHERE id = $1
         AND ${lookupColumn} = $2
       FOR UPDATE`,
      [initialToken.id, lookupHash]
    );

    const attendanceToken = tokenResult.rows[0];

    if (
      !attendanceToken ||
      Number(attendanceToken.user_id) !== Number(member.id) ||
      attendanceToken.used_at ||
      attendanceToken.revoked_at ||
      attendanceToken.not_expired !== true
    ) {
      throw attendanceError('Invalid or expired attendance credential.', 401);
    }

    if (Number(member.id) === staffId) {
      throw attendanceError('You cannot verify your own attendance.', 403);
    }

    const attendanceResult = await client.query(
      `INSERT INTO gym.gym_attendance
         (user_id, verified_by, token_id, attendance_at, attendance_date)
       VALUES (
         $1,
         $2,
         $3,
         CURRENT_TIMESTAMP,
         (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila')::date
       )
       RETURNING id, attendance_at, attendance_date`,
      [member.id, staffId, attendanceToken.id]
    );

    await client.query(
      `UPDATE gym.attendance_tokens
       SET used_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [attendanceToken.id]
    );

    const weekResult = await client.query(
      `SELECT
         date_trunc(
           'week',
           CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila'
         )::date AS week_start`
    );

    const weekStart = weekResult.rows[0].week_start;

    const weekEndResult = await client.query(
      `SELECT ($1::date + 6)::date AS week_end`,
      [weekStart]
    );

    const weekEnd = weekEndResult.rows[0].week_end;

    const countResult = await client.query(
      `SELECT COUNT(DISTINCT attendance_date)::integer AS visit_count
       FROM gym.gym_attendance
       WHERE user_id = $1
         AND attendance_date BETWEEN $2::date AND $3::date`,
      [member.id, weekStart, weekEnd]
    );

    const visitCount = Number(countResult.rows[0].visit_count);

    await client.query(
      `INSERT INTO gym.attendance_challenge_awards
         (user_id, week_start, week_end, visit_count)
       VALUES ($1, $2::date, $3::date, $4)
       ON CONFLICT (user_id, week_start)
       DO UPDATE SET visit_count = EXCLUDED.visit_count`,
      [member.id, weekStart, weekEnd, visitCount]
    );

    const awardResult = await client.query(
      `SELECT *
       FROM gym.attendance_challenge_awards
       WHERE user_id = $1
         AND week_start = $2::date
       FOR UPDATE`,
      [member.id, weekStart]
    );

    const award = awardResult.rows[0];
    let pointsAwarded = false;

    if (visitCount >= WEEKLY_VISIT_TARGET && !award.awarded_at) {
      await client.query(
        `INSERT INTO loyalty.loyalty_points
           (user_id, total_points, lifetime_points)
         VALUES ($1, 0, 0)
         ON CONFLICT (user_id) DO NOTHING`,
        [member.id]
      );

      await client.query(
        `UPDATE loyalty.loyalty_points
         SET total_points = total_points + $1,
             lifetime_points = lifetime_points + $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE user_id = $2`,
        [WEEKLY_REWARD_POINTS, member.id]
      );

      await client.query(
        `INSERT INTO loyalty.loyalty_transactions
           (user_id, points, type, description, reference_id)
         VALUES ($1, $2, 'earn', $3, $4)`,
        [
          member.id,
          WEEKLY_REWARD_POINTS,
          'Gym attendance challenge: 3 verified visits',
          `gym-attendance:${member.id}:${weekStart}`
        ]
      );

      await client.query(
        `UPDATE gym.attendance_challenge_awards
         SET points_awarded = $1,
             awarded_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [WEEKLY_REWARD_POINTS, award.id]
      );

      pointsAwarded = true;
    }

    const balanceResult = await client.query(
      `SELECT total_points
       FROM loyalty.loyalty_points
       WHERE user_id = $1`,
      [member.id]
    );

    // Mark successful attempt in same transaction as attendance.
    await client.query(
      `UPDATE gym.attendance_verification_attempts
       SET succeeded = TRUE
       WHERE id = $1 AND staff_user_id = $2`,
      [attemptId, staffId]
    );

    await client.query('COMMIT');

    return {
      attendance: attendanceResult.rows[0],
      member: {
        id: member.id,
        full_name: member.full_name,
        email: member.email
      },
      weekly_challenge: {
        week_start: weekStart,
        week_end: weekEnd,
        visits: visitCount,
        target: WEEKLY_VISIT_TARGET,
        reward_points: WEEKLY_REWARD_POINTS,
        points_awarded: pointsAwarded
      },
      total_points: Number(balanceResult.rows[0]?.total_points || 0)
    };
  } catch (error) {
    await client.query('ROLLBACK');

    if (
      error.code === '23505' &&
      error.constraint === 'gym_attendance_one_visit_per_day'
    ) {
      throw attendanceError(
        'This member already has a verified visit today.',
        409
      );
    }

    throw error;
  } finally {
    client.release();
  }
};

const getAttendanceStatus = async userId => {
  const result = await pool.query(
    `WITH local_week AS (
       SELECT
         date_trunc(
           'week',
           CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Manila'
         )::date AS week_start
     ),
     week_dates AS (
       SELECT
         week_start,
         (week_start + 6)::date AS week_end
       FROM local_week
     )
     SELECT
       wd.week_start,
       wd.week_end,
       COUNT(DISTINCT a.attendance_date)::integer AS visits,
       COALESCE(MAX(c.points_awarded), 0)::integer AS points_awarded,
       BOOL_OR(c.awarded_at IS NOT NULL) AS challenge_completed,
       COALESCE(
         json_agg(
           json_build_object(
             'attendance_id', a.id,
             'attendance_date', a.attendance_date,
             'attendance_at', a.attendance_at
           )
           ORDER BY a.attendance_date
         ) FILTER (WHERE a.id IS NOT NULL),
         '[]'::json
       ) AS attendance_history
     FROM week_dates wd
     LEFT JOIN gym.gym_attendance a
       ON a.user_id = $1
      AND a.attendance_date BETWEEN wd.week_start AND wd.week_end
     LEFT JOIN gym.attendance_challenge_awards c
       ON c.user_id = $1
      AND c.week_start = wd.week_start
     GROUP BY wd.week_start, wd.week_end`,
    [userId]
  );

  const row = result.rows[0];

  return {
    week_start: row.week_start,
    week_end: row.week_end,
    visits: Number(row.visits || 0),
    target: WEEKLY_VISIT_TARGET,
    reward_points: WEEKLY_REWARD_POINTS,
    points_awarded: Number(row.points_awarded || 0),
    challenge_completed: row.challenge_completed === true,
    attendance_history: row.attendance_history || []
  };
};

const linkWorkoutToAttendance = async (userId, attendanceId, workoutLogId) => {
  const memberId = Number(userId);
  const visitId = Number(attendanceId);
  const logId = Number(workoutLogId);

  if (
    !Number.isSafeInteger(memberId) || memberId <= 0 ||
    !Number.isSafeInteger(visitId) || visitId <= 0 ||
    !Number.isSafeInteger(logId) || logId <= 0
  ) {
    throw attendanceError('Valid attendance and workout IDs are required.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const attendance = await client.query(
      `SELECT id, attendance_date
       FROM gym.gym_attendance
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [visitId, memberId]
    );

    if (!attendance.rows.length) {
      throw attendanceError('Verified gym attendance was not found.', 404);
    }

    const workout = await client.query(
      `SELECT id
       FROM workout.workout_logs
       WHERE id = $1
         AND user_id = $2
         AND log_date = $3::date`,
      [logId, memberId, attendance.rows[0].attendance_date]
    );

    if (!workout.rows.length) {
      throw attendanceError(
        'Workout log was not found for this account and attendance date.',
        404
      );
    }

    const linked = await client.query(
      `INSERT INTO gym.attendance_workout_logs
         (attendance_id, workout_log_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING
       RETURNING attendance_id, workout_log_id, linked_at`,
      [visitId, logId]
    );

    if (!linked.rows.length) {
      throw attendanceError(
        'This workout is already linked to a gym visit.',
        409
      );
    }

    await client.query('COMMIT');
    return linked.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  issueAttendanceToken,
  verifyAttendance,
  getAttendanceStatus,
  linkWorkoutToAttendance
};
