/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.up = (pgm) => {
  // ============================================================
  // 1. USERS
  // ============================================================
  pgm.createTable('users', {
    id: { type: 'serial', primaryKey: true },
    email: { type: 'varchar(255)', notNull: true, unique: true },
    password_hash: { type: 'varchar(255)', notNull: true },
    full_name: { type: 'varchar(255)', notNull: true },
    role: {
      type: 'varchar(50)',
      notNull: true,
      default: 'user',
      check: "role IN ('user', 'admin', 'gym_manager', 'super_admin')"
    },
    is_active: { type: 'boolean', notNull: true, default: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('users', 'email');
  pgm.createIndex('users', 'role');
  pgm.createIndex('users', 'is_active');

  // ============================================================
  // 2. USER PROFILES
  // ============================================================
  pgm.createTable('user_profiles', {
    id: { type: 'serial', primaryKey: true },
    user_id: {
      type: 'integer',
      notNull: true,
      unique: true,
      references: 'users',
      onDelete: 'CASCADE'
    },
    age: { type: 'integer' },
    sex: { type: 'varchar(20)' },
    height_cm: { type: 'numeric(6,2)' },
    weight_kg: { type: 'numeric(6,2)' },
    activity_factor: { type: 'numeric(4,2)', default: 1.2 },
    goal_type: { type: 'varchar(100)' },
    goal_category: { type: 'varchar(100)' },
    allergens: { type: 'text[]', default: '{}' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('user_profiles', 'user_id');

  // ============================================================
  // 3. LOYALTY POINTS
  // ============================================================
  pgm.createTable('loyalty_points', {
    id: { type: 'serial', primaryKey: true },
    user_id: {
      type: 'integer',
      notNull: true,
      unique: true,
      references: 'users',
      onDelete: 'CASCADE'
    },
    total_points: { type: 'integer', notNull: true, default: 0 },
    lifetime_points: { type: 'integer', notNull: true, default: 0 },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('loyalty_points', 'user_id');

  // ============================================================
  // 4. LOYALTY TRANSACTIONS
  // ============================================================
  pgm.createTable('loyalty_transactions', {
    id: { type: 'serial', primaryKey: true },
    user_id: {
      type: 'integer',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE'
    },
    points: { type: 'integer', notNull: true },
    type: {
      type: 'varchar(20)',
      notNull: true,
      check: "type IN ('earn', 'redeem')"
    },
    description: { type: 'text' },
    reference_id: { type: 'varchar(255)' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('loyalty_transactions', 'user_id');
  pgm.createIndex('loyalty_transactions', 'reference_id');
  pgm.createIndex('loyalty_transactions', 'created_at');

  // ============================================================
  // 5. FOODS
  // ============================================================
  pgm.createTable('foods', {
    id: { type: 'serial', primaryKey: true },
    name: { type: 'varchar(255)', notNull: true },
    brand: { type: 'varchar(255)' },
    serving_size: { type: 'varchar(100)' },
    calories: { type: 'numeric(10,2)', notNull: true, default: 0 },
    protein_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    carbs_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    fat_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    fiber_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    allergen_tags: { type: 'text[]', notNull: true, default: '{}' },
    source: { type: 'varchar(100)', default: 'local' },
    is_active: { type: 'boolean', notNull: true, default: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('foods', 'name');
  pgm.createIndex('foods', 'is_active');
  pgm.createIndex('foods', 'allergen_tags', { method: 'gin' });

  // ============================================================
  // 6. EXERCISES
  // ============================================================
  pgm.createTable('exercises', {
    id: { type: 'serial', primaryKey: true },
    name: { type: 'varchar(255)', notNull: true },
    muscle_group: { type: 'varchar(100)' },
    equipment: { type: 'varchar(255)' },
    difficulty: {
      type: 'varchar(50)',
      check: "difficulty IS NULL OR difficulty IN ('Beginner', 'Intermediate', 'Advanced')"
    },
    default_sets: { type: 'integer' },
    default_reps: { type: 'varchar(50)' },
    rest_seconds: { type: 'integer' },
    common_errors: { type: 'text' },
    form_tips: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('exercises', 'muscle_group');
  pgm.createIndex('exercises', 'difficulty');

  // ============================================================
  // 7. MEAL LOGS
  // ============================================================
  pgm.createTable('meal_logs', {
    id: { type: 'serial', primaryKey: true },
    user_id: {
      type: 'integer',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE'
    },
    food_id: {
      type: 'integer',
      notNull: true,
      references: 'foods',
      onDelete: 'RESTRICT'
    },
    meal_type: { type: 'varchar(50)' },
    quantity: { type: 'numeric(8,2)', notNull: true, default: 1 },
    calories: { type: 'numeric(10,2)', notNull: true, default: 0 },
    protein_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    carbs_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    fat_g: { type: 'numeric(10,2)', notNull: true, default: 0 },
    log_date: { type: 'date', notNull: true, default: pgm.func('CURRENT_DATE') },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('meal_logs', ['user_id', 'log_date']);
  pgm.createIndex('meal_logs', 'food_id');

  // ============================================================
  // 8. HEALTH ACTIVITY LOGS
  // ============================================================
  pgm.createTable('health_activity_logs', {
    id: { type: 'serial', primaryKey: true },
    user_id: {
      type: 'integer',
      notNull: true,
      references: 'users',
      onDelete: 'CASCADE'
    },
    steps: { type: 'integer', notNull: true, default: 0 },
    active_calories: { type: 'numeric(10,2)', notNull: true, default: 0 },
    log_date: { type: 'date', notNull: true, default: pgm.func('CURRENT_DATE') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.createIndex('health_activity_logs', ['user_id', 'log_date']);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @param run {() => void | undefined}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropTable('health_activity_logs');
  pgm.dropTable('meal_logs');
  pgm.dropTable('exercises');
  pgm.dropTable('foods');
  pgm.dropTable('loyalty_transactions');
  pgm.dropTable('loyalty_points');
  pgm.dropTable('user_profiles');
  pgm.dropTable('users');
};