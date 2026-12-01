const pool = require('../../config/db');

const {
  parseAllergenList,
  isFoodSafeForAllergens
} = require('../../utils/allergen.utils');

const validateAllergenTags = (tags) => {
  if (!Array.isArray(tags)) {
    throw new Error('Allergen tags must be an array.');
  }

  const normalized = tags
    .map(tag => String(tag || '').trim().toLowerCase())
    .filter(Boolean);

  if (!normalized.includes('allergen_reviewed')) return;

  const classifications = normalized.filter(
    tag => tag !== 'allergen_reviewed'
  );

  if (classifications.length === 0) {
    throw new Error(
      'A reviewed food must have at least one allergen classification or an explicit None classification.'
    );
  }

  if (classifications.includes('none') && classifications.length > 1) {
    throw new Error(
      'None cannot be combined with other allergen classifications.'
    );
  }

  const allowed = new Set([
    'none',
    'milk', 'dairy', 'lactose',
    'egg',
    'fish',
    'shellfish',
    'seafood',
    'soy',
    'peanut',
    'tree_nut', 'nuts',
    'wheat',
    'gluten'
  ]);

  const unknown = classifications.filter(tag => !allowed.has(tag));

  if (unknown.length > 0) {
    throw new Error(
      'Unsupported allergen classification: ' + unknown.join(', ')
    );
  }
};

// Get all foods (with optional search)
const getAllFoods = async (search = '') => {
  let query = `
    SELECT id, name, brand, serving_size, calories, protein_g,
           carbs_g, fat_g, fiber_g, allergen_tags, source
    FROM foods
    WHERE is_active = true
  `;

  const values = [];

  if (search) {
    query += ` AND (name ILIKE $1 OR brand ILIKE $1)`;
    values.push(`%${search}%`);
  }

  query += ` ORDER BY name ASC LIMIT 100`;

  const result = await pool.query(query, values);
  return result.rows;
};

// Get single food by ID
const getFoodById = async (id) => {
  const result = await pool.query(
    `SELECT * FROM foods WHERE id = $1 AND is_active = true`,
    [id]
  );

  return result.rows[0];
};

// Create new food
const createFood = async (data) => {
  const {
    name, brand, serving_size, calories, protein_g, carbs_g,
    fat_g, fiber_g, allergen_tags, source
  } = data;

  validateAllergenTags(allergen_tags || []);

  const result = await pool.query(
    `INSERT INTO foods
      (name, brand, serving_size, calories, protein_g, carbs_g,
       fat_g, fiber_g, allergen_tags, source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      name,
      brand || null,
      serving_size || null,
      calories,
      protein_g,
      carbs_g,
      fat_g,
      fiber_g || 0,
      allergen_tags || [],
      source || 'local'
    ]
  );

  return result.rows[0];
};

// Update food
const updateFood = async (id, data) => {
  const {
    name, brand, serving_size, calories, protein_g, carbs_g,
    fat_g, fiber_g, allergen_tags, source, is_active
  } = data;

  if (allergen_tags !== undefined && allergen_tags !== null) {
    validateAllergenTags(allergen_tags);
  }

  const result = await pool.query(
    `UPDATE foods SET
       name          = COALESCE($1, name),
       brand         = COALESCE($2, brand),
       serving_size  = COALESCE($3, serving_size),
       calories      = COALESCE($4, calories),
       protein_g     = COALESCE($5, protein_g),
       carbs_g       = COALESCE($6, carbs_g),
       fat_g         = COALESCE($7, fat_g),
       fiber_g       = COALESCE($8, fiber_g),
       allergen_tags = COALESCE($9, allergen_tags),
       source        = COALESCE($10, source),
       is_active     = COALESCE($11, is_active),
       updated_at    = CURRENT_TIMESTAMP
     WHERE id = $12
     RETURNING *`,
    [
      name, brand, serving_size, calories, protein_g, carbs_g,
      fat_g, fiber_g, allergen_tags, source, is_active, id
    ]
  );

  return result.rows[0] || null;
};

// Soft delete food
const softDeleteFood = async (id) => {
  const result = await pool.query(
    `UPDATE foods
     SET is_active = false, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING id, name, is_active`,
    [id]
  );

  return result.rows[0] || null;
};

// Get foods safe for the authenticated user.
// If the user has allergens, only explicitly reviewed foods can pass.
const getSafeFoods = async (userId, search = '') => {
  const profileResult = await pool.query(
    `SELECT allergens
     FROM user_profiles
     WHERE user_id = $1`,
    [userId]
  );

  const userAllergens = parseAllergenList(
    profileResult.rows[0]?.allergens || []
  );

  let query = `
    SELECT id, name, brand, serving_size, calories, protein_g,
           carbs_g, fat_g, fiber_g, allergen_tags
    FROM foods
    WHERE is_active = true
  `;

  const values = [];

  if (search) {
    query += ` AND (name ILIKE $1 OR brand ILIKE $1)`;
    values.push(`%${search}%`);
  }

  query += ` ORDER BY name ASC`;

  const result = await pool.query(query, values);

  let foods = result.rows;

  if (userAllergens.length > 0) {
    foods = foods.filter((food) =>
      isFoodSafeForAllergens(food, userAllergens)
    );
  }

  return foods.slice(0, 100);
};

module.exports = {
  getAllFoods,
  getFoodById,
  createFood,
  getSafeFoods,
  updateFood,
  softDeleteFood
};
