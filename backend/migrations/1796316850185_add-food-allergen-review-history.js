exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE nutrition.food_allergen_reviews (
      food_id INTEGER PRIMARY KEY
        REFERENCES food_database.foods(id) ON DELETE RESTRICT,

      decision VARCHAR(20) NOT NULL
        CHECK (decision IN ('approved', 'corrected', 'rejected')),

      previous_allergen_tags TEXT[] NOT NULL DEFAULT '{}',
      final_allergen_tags TEXT[] NOT NULL DEFAULT '{}',

      reviewer_id INTEGER NOT NULL
        REFERENCES core.users(id) ON DELETE RESTRICT,

      decided_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      notes TEXT,

      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX food_allergen_reviews_reviewer_time_idx
      ON nutrition.food_allergen_reviews
        (reviewer_id, decided_at DESC);

    CREATE TABLE nutrition.food_allergen_review_history (
      id BIGSERIAL PRIMARY KEY,

      food_id INTEGER NOT NULL
        REFERENCES food_database.foods(id) ON DELETE RESTRICT,

      decision VARCHAR(20) NOT NULL
        CHECK (decision IN ('approved', 'corrected', 'rejected')),

      previous_allergen_tags TEXT[] NOT NULL DEFAULT '{}',
      proposed_allergen_tags TEXT[] NOT NULL DEFAULT '{}',
      final_allergen_tags TEXT[] NOT NULL DEFAULT '{}',

      reviewer_id INTEGER NOT NULL
        REFERENCES core.users(id) ON DELETE RESTRICT,

      decided_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      notes TEXT
    );

    CREATE INDEX food_allergen_review_history_food_time_idx
      ON nutrition.food_allergen_review_history
        (food_id, decided_at DESC, id DESC);

    CREATE INDEX food_allergen_review_history_reviewer_time_idx
      ON nutrition.food_allergen_review_history
        (reviewer_id, decided_at DESC);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM nutrition.food_allergen_reviews
      ) OR EXISTS (
        SELECT 1 FROM nutrition.food_allergen_review_history
      ) THEN
        RAISE EXCEPTION
          'Rollback blocked: allergen review records exist. Preserve review history.';
      END IF;
    END $$;

    DROP TABLE nutrition.food_allergen_review_history;
    DROP TABLE nutrition.food_allergen_reviews;
  `);
};