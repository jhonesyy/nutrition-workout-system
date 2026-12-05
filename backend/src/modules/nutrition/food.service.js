const pool = require('../../config/db');

const {
  parseAllergenList,
  isFoodSafeForAllergens
} = require('../../utils/allergen.utils');

const { analyze } = require('./allergen-suggestions');

const ALLOWED_ALLERGEN_TAGS = new Set([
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
  'gluten',
  'allergen_reviewed'
]);

const validateAllergenTags = (tags) => {
  if (!Array.isArray(tags)) {
    throw new Error('Allergen tags must be an array.');
  }

  const normalized = [
    ...new Set(
      tags
        .map(tag => String(tag || '').trim().toLowerCase())
        .filter(Boolean)
    )
  ];

  const unknown = normalized.filter(
    tag => !ALLOWED_ALLERGEN_TAGS.has(tag)
  );

  if (unknown.length > 0) {
    throw new Error(
      'Unsupported allergen classification: ' + unknown.join(', ')
    );
  }

  const classifications = normalized.filter(
    tag => tag !== 'allergen_reviewed'
  );

  if (
    classifications.includes('none') &&
    classifications.length > 1
  ) {
    throw new Error(
      'None cannot be combined with other allergen classifications.'
    );
  }

  if (
    classifications.includes('none') &&
    !normalized.includes('allergen_reviewed')
  ) {
    throw new Error(
      'None requires a completed allergen review.'
    );
  }

  if (
    normalized.includes('allergen_reviewed') &&
    classifications.length === 0
  ) {
    throw new Error(
      'A reviewed food must have at least one allergen classification or an explicit None classification.'
    );
  }

  return normalized;
};

const normalizeReviewedClassifications = (tags) => {
  if (!Array.isArray(tags)) {
    throw new Error('Final allergen classifications must be an array.');
  }

  const withoutMarker = tags.filter(
    tag => String(tag || '').trim().toLowerCase() !== 'allergen_reviewed'
  );

  return validateAllergenTags([
    ...withoutMarker,
    'allergen_reviewed'
  ]);
};

// Get all active foods with server-side search and pagination.
const getAllFoods = async (
  page = 1,
  search = '',
  limit = 50
) => {
  if (typeof page === 'string' && !/^\d+$/.test(page.trim())) {
    search = page;
    page = 1;
  }

  const parsedPage = Number.parseInt(page, 10);
  const parsedLimit = Number.parseInt(limit, 10);

  page = Number.isFinite(parsedPage) && parsedPage > 0
    ? parsedPage
    : 1;

  limit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), 100)
    : 50;

  search = String(search || '').trim();

  const values = [];
  let whereClause = 'WHERE is_active = true';

  if (search) {
    values.push(`%${search}%`);
    whereClause += ` AND (
      name ILIKE $${values.length}
      OR COALESCE(brand, '') ILIKE $${values.length}
    )`;
  }

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM foods
     ${whereClause}`,
    values
  );

  const total = countResult.rows[0]?.total || 0;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  // Keep requested pages inside the available range.
  page = Math.min(page, totalPages);

  const offset = (page - 1) * limit;
  const foodValues = [...values, limit, offset];

  const result = await pool.query(
    `SELECT id, name, brand, serving_size, calories, protein_g,
            carbs_g, fat_g, fiber_g, allergen_tags, source
     FROM foods
     ${whereClause}
     ORDER BY name ASC, id ASC
     LIMIT $${foodValues.length - 1}
     OFFSET $${foodValues.length}`,
    foodValues
  );

  return {
    foods: result.rows,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasPreviousPage: page > 1,
      hasNextPage: offset + result.rows.length < total
    }
  };
};

// Get single food by ID.
const getFoodById = async (id) => {
  const result = await pool.query(
    `SELECT *
     FROM foods
     WHERE id = $1 AND is_active = true`,
    [id]
  );

  return result.rows[0];
};

// Create a food with provisional classifications only.
// A new food cannot be marked reviewed or explicitly allergen-free here.
const createFood = async (data) => {
  const {
    name, brand, serving_size, calories, protein_g, carbs_g,
    fat_g, fiber_g, allergen_tags, source
  } = data;

  const initialTags = validateAllergenTags(allergen_tags || []);

  if (
    initialTags.includes('none') ||
    initialTags.includes('allergen_reviewed')
  ) {
    throw new Error(
      'New foods cannot be marked None or reviewed. Use the allergen review workflow after verifying ingredients and cross-contact.'
    );
  }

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
      initialTags,
      source || 'local'
    ]
  );

  return result.rows[0];
};

// Generic food editing cannot modify allergen classifications.
const updateFood = async (id, data) => {
  if (
    Object.prototype.hasOwnProperty.call(data || {}, 'allergen_tags')
  ) {
    throw new Error(
      'Allergen classifications can only be changed through the allergen review workflow.'
    );
  }

  const {
    name, brand, serving_size, calories, protein_g, carbs_g,
    fat_g, fiber_g, source, is_active
  } = data;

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
       source        = COALESCE($9, source),
       is_active     = COALESCE($10, is_active),
       updated_at    = CURRENT_TIMESTAMP
     WHERE id = $11
     RETURNING *`,
    [
      name, brand, serving_size, calories, protein_g, carbs_g,
      fat_g, fiber_g, source, is_active, id
    ]
  );

  return result.rows[0] || null;
};

// Return name/brand-based suggestions without modifying foods.
const getFoodAllergenReviewQueue = async (search = '') => {
  const values = [];
  let searchClause = '';

  search = String(search || '').trim();

  if (search) {
    values.push(`%${search}%`);
    searchClause = `AND (
      f.name ILIKE $1
      OR COALESCE(f.brand, '') ILIKE $1
    )`;
  }

  const result = await pool.query(
    `SELECT
       f.id,
       f.name,
       f.brand,
       f.serving_size,
       f.allergen_tags,
       f.source,
       r.decision AS review_decision,
       r.previous_allergen_tags AS last_previous_tags,
       r.final_allergen_tags AS last_final_tags,
       r.reviewer_id,
       r.decided_at AS reviewed_at,
       r.notes AS review_notes,
       u.full_name AS reviewer_name
     FROM foods f
     LEFT JOIN nutrition.food_allergen_reviews r
       ON r.food_id = f.id
     LEFT JOIN core.users u
       ON u.id = r.reviewer_id
     WHERE f.is_active = true
       ${searchClause}
     ORDER BY f.id ASC`,
    values
  );

  return result.rows
    .map(food => {
      const analysis = analyze(food);


      let status = 'pending';

      if (food.review_decision) {
        status = food.review_decision;
      } else if (analysis.reviewed && analysis.conflicts.length > 0) {
        status = 'pending_conflict';
      } else if (analysis.reviewed) {
        status = 'already_reviewed';
      }

      return {
        id: food.id,
        name: food.name,
        brand: food.brand,
        serving_size: food.serving_size,
        source: food.source,
        existing_allergen_tags: analysis.existing,
        suggested: analysis.suggested,
        suggested_tags: analysis.suggested.map(item => item.tag),
        reviewed_marker: analysis.reviewed,
        has_none: analysis.hasNone,
        missing_from_existing: analysis.missingFromExisting,
        conflicts: analysis.conflicts,
        warnings: analysis.warnings,
        manual_review_required: true,
        suggestion_source: 'food_name_and_brand_only',
        ingredients_available: false,
        status,
        last_review: food.review_decision ? {
          decision: food.review_decision,
          previous_tags: food.last_previous_tags || [],
          final_tags: food.last_final_tags || [],
          reviewer_id: food.reviewer_id,
          reviewer_name: food.reviewer_name,
          reviewed_at: food.reviewed_at,
          notes: food.review_notes
        } : null
      };
    })
    .filter(Boolean);
};

// Review one food. No bulk operation exists.
const reviewFoodAllergens = async (foodId, reviewerId, payload = {}) => {
  const decision = String(payload.decision || '').trim().toLowerCase();
  const reviewConfirmed = payload.reviewConfirmed === true;
  const notes = String(payload.notes || '').trim() || null;

  if (!['approved', 'corrected', 'rejected'].includes(decision)) {
    throw new Error('Decision must be approved, corrected, or rejected.');
  }

  if (!Number.isInteger(Number(reviewerId)) || Number(reviewerId) < 1) {
    throw new Error('A valid authenticated reviewer is required.');
  }

  if (notes && notes.length > 2000) {
    throw new Error('Review notes cannot exceed 2000 characters.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const foodResult = await client.query(
      `SELECT id, name, brand, allergen_tags
       FROM foods
       WHERE id = $1 AND is_active = true
       FOR UPDATE`,
      [foodId]
    );

    const food = foodResult.rows[0];

    if (!food) {
      throw new Error('Active food not found.');
    }

    const analysis = analyze(food);
    const suggestedTags = analysis.suggested.map(item => item.tag);

    if (suggestedTags.length === 0 && decision !== 'corrected') {
      throw new Error(
        'This food has no current name/brand suggestion to approve or reject. Use Corrected to enter verified classifications.'
      );
    }

    const previousTags = Array.isArray(food.allergen_tags)
      ? food.allergen_tags
      : [];

    let finalTags = previousTags;

    if (decision === 'approved') {
      if (!reviewConfirmed) {
        throw new Error(
          'Confirm that you reviewed the actual ingredients and cross-contact information before approval.'
        );
      }

      if (analysis.hasNone) {
        throw new Error(
          'Existing None conflicts with the suggestion. Use Corrected after reviewing the actual ingredients.'
        );
      }

      const existingClassifications = previousTags.filter(tag =>
        String(tag).trim().toLowerCase() !== 'allergen_reviewed'
      );

      finalTags = normalizeReviewedClassifications([
        ...existingClassifications,
        ...suggestedTags
      ]);
    }

    if (decision === 'corrected') {
      if (!reviewConfirmed) {
        throw new Error(
          'Confirm that you reviewed the actual ingredients and cross-contact information before saving a correction.'
        );
      }

      if (!Array.isArray(payload.finalAllergenTags)) {
        throw new Error(
          'Corrected review requires finalAllergenTags as an array. Use ["none"] only after verifying the food is free from relevant allergens and cross-contact.'
        );
      }

      finalTags = normalizeReviewedClassifications(
        payload.finalAllergenTags
      );
    }

    if (decision === 'rejected') {
      // Rejecting a suggestion does not mean the food is allergen-free.
      // Preserve its existing classifications and review marker exactly.
      finalTags = previousTags;
    }

    if (decision !== 'rejected') {
      await client.query(
        `UPDATE foods
         SET allergen_tags = $1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [finalTags, food.id]
      );
    }

    await client.query(
      `INSERT INTO nutrition.food_allergen_review_history
        (
          food_id,
          decision,
          previous_allergen_tags,
          proposed_allergen_tags,
          final_allergen_tags,
          reviewer_id,
          decided_at,
          notes
        )
       VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, $7)`,
      [
        food.id,
        decision,
        previousTags,
        suggestedTags,
        finalTags,
        Number(reviewerId),
        notes
      ]
    );

    await client.query(
      `INSERT INTO nutrition.food_allergen_reviews
        (
          food_id,
          decision,
          previous_allergen_tags,
          final_allergen_tags,
          reviewer_id,
          decided_at,
          notes
        )
       VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, $6)
       ON CONFLICT (food_id)
       DO UPDATE SET
         decision = EXCLUDED.decision,
         previous_allergen_tags = EXCLUDED.previous_allergen_tags,
         final_allergen_tags = EXCLUDED.final_allergen_tags,
         reviewer_id = EXCLUDED.reviewer_id,
         decided_at = CURRENT_TIMESTAMP,
         notes = EXCLUDED.notes,
         updated_at = CURRENT_TIMESTAMP`,
      [
        food.id,
        decision,
        previousTags,
        finalTags,
        Number(reviewerId),
        notes
      ]
    );

    await client.query('COMMIT');

    return {
      food_id: food.id,
      decision,
      previous_allergen_tags: previousTags,
      proposed_allergen_tags: suggestedTags,
      final_allergen_tags: finalTags,
      reviewer_id: Number(reviewerId),
      notes
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Soft delete food.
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
    values.push(`%${String(search).trim()}%`);
    query += ` AND (
      name ILIKE $1
      OR COALESCE(brand, '') ILIKE $1
    )`;
  }

  query += ` ORDER BY name ASC, id ASC`;

  const result = await pool.query(query, values);

  let foods = result.rows;

  if (userAllergens.length > 0) {
    foods = foods.filter(food =>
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
  softDeleteFood,
  getFoodAllergenReviewQueue,
  reviewFoodAllergens
};