
const pool = require('../../config/db');
const { computeTargets } = require('../../services/nutritionCalc');

// Maximum values supported by NUMERIC(10,2).
const MAX_NUTRITION_VALUE = 99999999.99;

// ======================
// LOG A MEAL
// Catalog, custom, or AI-generated
// ======================
const logMeal = async (userId, data) => {
  const {
    food_id,
    food_name,
    meal_type,
    quantity,
    calories: inputCalories,
    protein_g: inputProtein,
    carbs_g: inputCarbs,
    fat_g: inputFat,
    notes,
    custom_items,
    source: inputSource
  } = data;

  const qty =
    quantity === undefined || quantity === null || quantity === ''
      ? 1
      : Number(quantity);

  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('Quantity must be a valid number greater than 0');
  }

  let calories;
  let protein_g;
  let carbs_g;
  let fat_g;
  let resolvedFoodId = null;
  let resolvedName;
  let source;

  const hasFoodId = food_id !== undefined &&
    food_id !== null &&
    food_id !== '';

  // ----- Path A: Catalog food -----
  if (hasFoodId) {
    const parsedFoodId = Number(food_id);

    if (!Number.isSafeInteger(parsedFoodId) || parsedFoodId <= 0) {
      throw new Error('Invalid food_id');
    }

    const foodResult = await pool.query(
      `SELECT id, name, calories, protein_g, carbs_g, fat_g
       FROM foods
       WHERE id = $1 AND is_active = true`,
      [parsedFoodId]
    );

    if (foodResult.rows.length === 0) {
      throw new Error('Food not found');
    }

    const food = foodResult.rows[0];

    resolvedFoodId = food.id;
    resolvedName = food.name;

    calories = Number(food.calories) * qty;
    protein_g = Number(food.protein_g) * qty;
    carbs_g = Number(food.carbs_g) * qty;
    fat_g = Number(food.fat_g) * qty;

    source = 'food_catalog';
  }

  // ----- Path B: Custom / AI-generated meal -----
  else {
    const name = typeof food_name === 'string'
      ? food_name.trim()
      : '';

    if (!name) {
      throw new Error('Either food_id or food_name is required');
    }

    const cal = Number(inputCalories);
    const pro = Number(inputProtein);
    const carb = Number(inputCarbs);
    const fat = Number(inputFat);

    const values = [cal, pro, carb, fat];

    if (values.some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error(
        'calories, protein_g, carbs_g and fat_g must be non-negative finite numbers'
      );
    }

    if (
      cal > 10000 ||
      pro > 500 ||
      carb > 1000 ||
      fat > 500
    ) {
      throw new Error('Nutritional values exceed reasonable limits');
    }

    resolvedFoodId = null;
    resolvedName = name.substring(0, 255);

    calories = cal * qty;
    protein_g = pro * qty;
    carbs_g = carb * qty;
    fat_g = fat * qty;

    source =
      inputSource === 'ai_generated' || inputSource === 'custom'
        ? inputSource
        : 'ai_generated';
  }

  // Validate calculated values before inserting into PostgreSQL.
  const nutritionValues = [
    calories,
    protein_g,
    carbs_g,
    fat_g
  ];

  if (
    nutritionValues.some(
      value =>
        !Number.isFinite(value) ||
        value < 0 ||
        value > MAX_NUTRITION_VALUE
    )
  ) {
    throw new Error('Calculated nutritional values are invalid or too large');
  }

  const result = await pool.query(
    `INSERT INTO meal_logs
      (
        user_id,
        food_id,
        food_name,
        meal_type,
        quantity,
        calories,
        protein_g,
        carbs_g,
        fat_g,
        source,
        notes,
        custom_items
      )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      userId,
      resolvedFoodId,
      resolvedName,
      meal_type || null,
      qty,
      calories,
      protein_g,
      carbs_g,
      fat_g,
      source,
      notes || null,
      custom_items ? JSON.stringify(custom_items) : null
    ]
  );

  return result.rows[0];
};

// ======================
// GET TODAY'S MEALS
// ======================
const getTodayMeals = async (userId) => {
  const result = await pool.query(
    `SELECT
        ml.id,
        ml.meal_type,
        ml.quantity,
        ml.calories,
        ml.protein_g,
        ml.carbs_g,
        ml.fat_g,
        ml.log_date,
        ml.created_at,
        ml.source,
        ml.notes,
        ml.food_id,
        COALESCE(ml.food_name, f.name) AS food_name,
        f.brand,
        f.serving_size
     FROM meal_logs ml
     LEFT JOIN foods f ON ml.food_id = f.id
     WHERE ml.user_id = $1
       AND ml.log_date = CURRENT_DATE
     ORDER BY ml.created_at ASC`,
    [userId]
  );

  return result.rows;
};

// ======================
// GET RECENT MEAL LOGS
// ======================
const getRecentMealLogs = async (limit = 50) => {
  const result = await pool.query(
    `SELECT
        ml.id,
        ml.user_id,
        u.email,
        u.full_name,
        ml.food_id,
        COALESCE(ml.food_name, f.name) AS food_name,
        ml.meal_type,
        ml.quantity,
        ml.source,
        ml.calories,
        ml.protein_g,
        ml.carbs_g,
        ml.fat_g,
        ml.log_date,
        ml.created_at
     FROM meal_logs ml
     JOIN users u ON u.id = ml.user_id
     LEFT JOIN foods f ON f.id = ml.food_id
     ORDER BY ml.created_at DESC
     LIMIT $1`,
    [limit]
  );

  return result.rows;
};

// ======================
// GET MEAL LOGS BY DATE
// ======================
const getMealLogsByDate = async (date) => {
  const result = await pool.query(
    `SELECT
        ml.id,
        ml.user_id,
        u.email,
        u.full_name,
        COALESCE(ml.food_name, f.name) AS food_name,
        ml.meal_type,
        ml.quantity,
        ml.source,
        ml.calories,
        ml.protein_g,
        ml.carbs_g,
        ml.fat_g,
        ml.log_date
     FROM meal_logs ml
     JOIN users u ON u.id = ml.user_id
     LEFT JOIN foods f ON f.id = ml.food_id
     WHERE ml.log_date = $1
     ORDER BY ml.created_at DESC`,
    [date]
  );

  return result.rows;
};

// ======================
// GET DAILY SUMMARY
// ======================
const getDailySummary = async (userId) => {
  const totalsResult = await pool.query(
    `SELECT
        CURRENT_DATE::text AS date,
        COALESCE(SUM(calories), 0) AS total_calories,
        COALESCE(SUM(protein_g), 0) AS total_protein,
        COALESCE(SUM(carbs_g), 0) AS total_carbs,
        COALESCE(SUM(fat_g), 0) AS total_fat
     FROM meal_logs
     WHERE user_id = $1
       AND log_date = CURRENT_DATE`,
    [userId]
  );

  const totals = totalsResult.rows[0];

  const profileResult = await pool.query(
    `SELECT
        age,
        sex,
        height_cm,
        weight_kg,
        activity_factor,
        goal_type
     FROM user_profiles
     WHERE user_id = $1`,
    [userId]
  );

  if (profileResult.rows.length === 0) {
    throw new Error(
      'Profile not found. Please complete your profile first.'
    );
  }

  const targets = computeTargets(profileResult.rows[0]);

  const consumed = {
    calories: Number(totals.total_calories),
    protein_g: Number(totals.total_protein),
    carbs_g: Number(totals.total_carbs),
    fat_g: Number(totals.total_fat)
  };

  return {
    date: totals.date,

    consumed,

    targets: {
      calories: targets.target_calories,
      protein_g: targets.protein_g,
      carbs_g: targets.carbs_g,
      fat_g: targets.fat_g
    },

    remaining: {
      calories: targets.target_calories - consumed.calories,
      protein_g: targets.protein_g - consumed.protein_g,
      carbs_g: targets.carbs_g - consumed.carbs_g,
      fat_g: targets.fat_g - consumed.fat_g
    }
  };
};

// ======================
// DELETE MEAL LOG
// ======================
const deleteMeal = async (userId, mealId) => {
  const result = await pool.query(
    `DELETE FROM meal_logs
     WHERE id = $1
       AND user_id = $2
     RETURNING *`,
    [mealId, userId]
  );

  return result.rows[0];
};

// ======================
// MEAL RECOMMENDATIONS
// ======================

const recommendMeals = async (userId) => {
  const summary = await getDailySummary(userId);
  const remaining = summary.remaining;

  const profileResult = await pool.query(
    `SELECT allergens, liked_foods, disliked_foods,
            dietary_preferences, dietary_restrictions
     FROM user_profiles
     WHERE user_id = $1`,
    [userId]
  );

  const profile = profileResult.rows[0] || {};

  const userAllergens = Array.isArray(profile.allergens) ? profile.allergens : [];
  const likedFoods = Array.isArray(profile.liked_foods)
    ? profile.liked_foods.map(v => String(v).toLowerCase().trim()) : [];
  const dislikedFoods = Array.isArray(profile.disliked_foods)
    ? profile.disliked_foods.map(v => String(v).toLowerCase().trim()) : [];
  const dietaryPreferences = Array.isArray(profile.dietary_preferences)
    ? profile.dietary_preferences.map(v => String(v).toLowerCase()) : [];
  const dietaryRestrictions = Array.isArray(profile.dietary_restrictions)
    ? profile.dietary_restrictions.map(v => String(v).toLowerCase()) : [];

  let foodQuery = `
    SELECT id, name, brand, serving_size, calories,
           protein_g, carbs_g, fat_g, allergen_tags
    FROM foods
    WHERE is_active = TRUE
  `;

  const values = [];

  if (userAllergens.length > 0) {
    values.push(userAllergens);
    foodQuery += ` AND NOT COALESCE(allergen_tags && $1, FALSE)`;
  }

  foodQuery += ` ORDER BY id`;

  const foodsResult = await pool.query(foodQuery, values);

  const safeFoods = foodsResult.rows.filter(food => {
    const searchable = `${String(food.name || "").toLowerCase()} ${String(food.brand || "").toLowerCase()}`;

    return !dislikedFoods.some(item =>
      item && searchable.includes(item)
    );
  });

  const shuffle = items => {
    const result = [...items];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  };

  const highProtein =
    dietaryPreferences.includes("high_protein") ||
    dietaryRestrictions.includes("high_protein");

  const usedFoodIds = new Set();

  const pickFoods = (candidates, limit) => {
    const available = shuffle(
      candidates.filter(food => !usedFoodIds.has(food.id))
    );

    available.sort((a, b) => {
      const score = food => {
        const searchable = `${String(food.name || "").toLowerCase()} ${String(food.brand || "").toLowerCase()}`;
        const liked = likedFoods.some(item => item && searchable.includes(item));
        const protein = Number(food.protein_g) || 0;

        return (liked ? 100 : 0) + (highProtein ? protein : 0);
      };

      return score(b) - score(a);
    });

    const selected = available.slice(0, limit);
    selected.forEach(food => usedFoodIds.add(food.id));

    return selected;
  };

  const breakfastCandidates = safeFoods.filter(food =>
    Number(food.calories) < 400 && Number(food.protein_g) >= 5
  );

  const mainCandidates = safeFoods.filter(food =>
    Number(food.protein_g) >= 15
  );

  const snackCandidates = safeFoods.filter(food =>
    Number(food.calories) < 200
  );

  const recommendations = [
    {
      meal_type: "breakfast",
      reason: "Personalized breakfast options",
      foods: pickFoods(breakfastCandidates, 3)
    },
    {
      meal_type: "lunch",
      reason: "High-protein lunch options",
      foods: pickFoods(mainCandidates, 4)
    },
    {
      meal_type: "dinner",
      reason: "Different options for your evening meal",
      foods: pickFoods(mainCandidates, 4)
    },
    {
      meal_type: "snack",
      reason: "Light snack options",
      foods: pickFoods(snackCandidates, 3)
    }
  ];

  return {
    remaining_macros: remaining,
    recommendations
  };
};


module.exports = {
  logMeal,
  getTodayMeals,
  getDailySummary,
  deleteMeal,
  recommendMeals,
  getRecentMealLogs,
  getMealLogsByDate
};
