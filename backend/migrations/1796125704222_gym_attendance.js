exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE gym.attendance_tokens (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES core.users(id),
      token_hash CHAR(64) NOT NULL UNIQUE,
      code_hash CHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      revoked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE UNIQUE INDEX attendance_tokens_active_code_uidx
      ON gym.attendance_tokens (code_hash)
      WHERE used_at IS NULL AND revoked_at IS NULL;

    CREATE INDEX attendance_tokens_user_expiry_idx
      ON gym.attendance_tokens (user_id, expires_at);

    CREATE TABLE gym.gym_attendance (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES core.users(id),
      verified_by INTEGER NOT NULL REFERENCES core.users(id),
      token_id BIGINT NOT NULL UNIQUE
        REFERENCES gym.attendance_tokens(id),
      attendance_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      attendance_date DATE NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT gym_attendance_one_visit_per_day
        UNIQUE (user_id, attendance_date),

      CONSTRAINT gym_attendance_no_self_verification
        CHECK (user_id <> verified_by)
    );

    CREATE INDEX gym_attendance_date_idx
      ON gym.gym_attendance (attendance_date);

    CREATE INDEX gym_attendance_user_date_idx
      ON gym.gym_attendance (user_id, attendance_date);

    CREATE TABLE gym.attendance_challenge_awards (
      id BIGSERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES core.users(id),
      week_start DATE NOT NULL,
      week_end DATE NOT NULL,
      visit_count SMALLINT NOT NULL DEFAULT 0
        CHECK (visit_count BETWEEN 0 AND 7),
      points_awarded INTEGER NOT NULL DEFAULT 0
        CHECK (points_awarded >= 0),
      awarded_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

      CONSTRAINT attendance_challenge_one_award_per_week
        UNIQUE (user_id, week_start),

      CONSTRAINT attendance_challenge_valid_week
        CHECK (week_end >= week_start)
    );

    CREATE INDEX attendance_awards_week_idx
      ON gym.attendance_challenge_awards (week_start);

    CREATE TABLE gym.attendance_workout_logs (
      attendance_id BIGINT NOT NULL
        REFERENCES gym.gym_attendance(id) ON DELETE CASCADE,

      workout_log_id INTEGER NOT NULL
        REFERENCES workout.workout_logs(id) ON DELETE CASCADE,

      linked_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

      PRIMARY KEY (attendance_id, workout_log_id),

      CONSTRAINT attendance_workout_log_unique
        UNIQUE (workout_log_id)
    );

    CREATE TABLE gym.attendance_verification_attempts (
      id BIGSERIAL PRIMARY KEY,
      staff_user_id INTEGER NOT NULL
        REFERENCES core.users(id) ON DELETE CASCADE,
      attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      succeeded BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE INDEX attendance_verification_attempts_staff_time_idx
      ON gym.attendance_verification_attempts
        (staff_user_id, attempted_at DESC)
      WHERE succeeded = FALSE;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM gym.gym_attendance)
        OR EXISTS (SELECT 1 FROM gym.attendance_challenge_awards)
        OR EXISTS (SELECT 1 FROM gym.attendance_tokens)
        OR EXISTS (SELECT 1 FROM gym.attendance_workout_logs)
        OR EXISTS (SELECT 1 FROM gym.attendance_verification_attempts)
      THEN
        RAISE EXCEPTION
          'Rollback blocked: gym attendance data exists. Preserve historical records.';
      END IF;
    END $$;

    DROP TABLE gym.attendance_verification_attempts;
    DROP TABLE gym.attendance_workout_logs;
    DROP TABLE gym.attendance_challenge_awards;
    DROP TABLE gym.gym_attendance;
    DROP TABLE gym.attendance_tokens;
  `);
};
