const {
  generateMealPlan,
  generateWorkoutPlan,
} = require('../../services/aiRecommendationService');
const userService = require('../users/user.service');
const pool = require('../../config/db');
const aiOrchestrator = require('../../services/aiOrchestrator');
const { 
  saveConversation, 
  getConversationHistory, 
  generateConversationId 
} = require('../../services/aiChatService');
const {
  success,
  badRequest,
  notFound,
  error
} = require('../../utils/response');

// ======================
// Helper: Build clean profile for AI
// ======================
function buildUserProfile(profile, calculations = null) {
  const calc = calculations?.calculations || {};
  const macros = calculations?.macros || {};

  return {
    age: profile.age,
    gender: profile.sex,
    heightCm: profile.height_cm,
    weightKg: profile.weight_kg,
    activityLevel: profile.activity_factor,
    goal: profile.goal_type || 'Recomposition',
    goalCategory: profile.goal_category,
    tdee: calc.tdee || null,
    bmr: calc.bmr || null,
    targetCalories: calc.target_calories || calc.tdee || null,
    protein_g: macros.protein_g || null,
    carbs_g: macros.carbs_g || null,
    fat_g: macros.fat_g || null,
    allergens: profile.allergens || [],
    experienceLevel: 'intermediate',
    availableEquipment: ['barbell', 'dumbbells', 'cable machine', 'bodyweight', 'machines'],
    preferredSplit: 'Push Pull Legs',
    daysPerWeek: 4,
    preferredCuisine: 'Filipino + International',
    gym: 'House of Strength GYM',
  };
}

// ======================
// POST /api/ai/meal-plan
// ======================
exports.generateMealPlan = async (req, res) => {
  try {
    const userId = req.user.id;
    const profile = await userService.getProfile(userId);

    if (!profile) {
      return notFound(res, 'User profile not found');
    }

    let calculations = null;
    try {
      calculations = await userService.calculateTDEE(userId);
    } catch (err) {
      console.warn('TDEE calculation failed:', err.message);
    }

    const userProfile = buildUserProfile(profile, calculations);
    const overrides = req.body || {};
    const finalProfile = { ...userProfile, ...overrides };

    if (!finalProfile.targetCalories && !finalProfile.tdee) {
      return badRequest(
        res,
        'Incomplete profile. Please update age, sex, height, weight, and activity level first.'
      );
    }

    const mealRequest =
      typeof overrides.mealRequest === 'string'
        ? overrides.mealRequest.trim()
        : '';

    if (mealRequest.length > 600) {
      return badRequest(res, 'Custom meal request must be 600 characters or fewer.');
    }

    const plan = await generateMealPlan(finalProfile, mealRequest);

    // Save generated plan (non-blocking if it fails)
    try {
      await pool.query(
        `INSERT INTO generated_meal_plans 
          (user_id, goal_type, goal_category, target_calories, protein_g, carbs_g, fat_g, allergens, plan_data, is_public)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          userId,
          finalProfile.goal || null,
          finalProfile.goalCategory || null,
          plan.dailySummary?.targetCalories || finalProfile.targetCalories || null,
          plan.dailySummary?.protein_g || finalProfile.protein_g || null,
          plan.dailySummary?.carbs_g || finalProfile.carbs_g || null,
          plan.dailySummary?.fat_g || finalProfile.fat_g || null,
          finalProfile.allergens || [],
          JSON.stringify(plan),
          false
        ]
      );
    } catch (saveError) {
      console.error('Failed to save meal plan:', saveError.message);
    }

    return success(res, plan, 'Meal plan generated successfully');
  } catch (err) {
    console.error('AI Meal Plan Error:', err.message);
    return error(res, 'Failed to generate meal plan');
  }
};

// ======================
// POST /api/ai/workout-plan
// ======================
exports.generateWorkoutPlan = async (req, res) => {
  try {
    const userId = req.user.id;
    const profile = await userService.getProfile(userId);

    if (!profile) {
      return notFound(res, 'User profile not found');
    }

    let calculations = null;
    try {
      calculations = await userService.calculateTDEE(userId);
    } catch (err) {
      console.warn('TDEE calculation failed:', err.message);
    }

    const userProfile = buildUserProfile(profile, calculations);
    const overrides = req.body || {};
    const finalProfile = { ...userProfile, ...overrides };

    const plan = await generateWorkoutPlan(finalProfile);

    return success(res, plan, 'Workout plan generated successfully');
  } catch (err) {
    console.error('AI Workout Plan Error:', err.message);
    return error(res, 'Failed to generate workout plan');
  }
};

// ======================
// POST /api/ai/chat
// ======================
exports.chatWithAI = async (req, res) => {
  try {
    const userId = req.user.id;
    const { message, conversation_id: providedConvId, provider } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return badRequest(res, 'Message is required');
    }

    const conversationId = providedConvId || generateConversationId();

    // Build user context for the AI
    let userContext = { userId };

    try {
      const profile = await userService.getProfile(userId);
      if (profile) {
        let calculations = null;
        try {
          calculations = await userService.calculateTDEE(userId);
        } catch (_) {}

        const calc = calculations?.calculations || {};
        const macros = calculations?.macros || {};

        userContext = {
          ...userContext,
          fullName: profile.full_name || null,
          age: profile.age ?? null,
          gender: profile.sex ?? null,
          heightCm: profile.height_cm ?? null,
          weightKg: profile.weight_kg ?? null,
          activityLevel: profile.activity_factor ?? null,
          goal: profile.goal_type || 'general fitness',
          goalCategory: profile.goal_category || null,
          allergens: profile.allergens || [],
          experienceLevel: 'intermediate',
          tdee: calc.tdee ?? null,
          bmr: calc.bmr ?? null,
          targetCalories: calc.target_calories ?? calc.tdee ?? null,
          protein_g: macros.protein_g ?? null,
          carbs_g: macros.carbs_g ?? null,
          fat_g: macros.fat_g ?? null,
        };
      }
    } catch (err) {
      console.warn('Failed to fetch user profile for AI context:', err.message);
    }

    const history = await getConversationHistory(userId, conversationId, 6);
    const formattedHistory = history.map((row) => ({
      role: row.role,
      content: row.message
    }));

    // Save user message
    await saveConversation(userId, conversationId, 'user', message.trim());

    // Call AI
    const aiResult = await aiOrchestrator.routeAIRequest(
      provider,
      message.trim(),
      formattedHistory,
      userContext
    );

    if (!aiResult.success) {
      throw new Error(aiResult.error || 'AI failed to generate a response');
    }

    // Save AI response
    await saveConversation(userId, conversationId, 'assistant', aiResult.response, {
      model: aiResult.model,
      provider: aiResult.provider,
      responseTimeMs: aiResult.responseTimeMs
    });

    return success(res, {
      conversation_id: conversationId,
      response: aiResult.response,
      model: aiResult.model,
      provider: aiResult.provider
    });
  } catch (err) {
    console.error('AI Chat Error:', err.message);
    return error(res, 'Failed to get AI response');
  }
};

// ======================
// GET /api/ai/history/:conversation_id
// ======================
exports.getHistory = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversation_id } = req.params;

    const history = await getConversationHistory(userId, conversation_id, 50);

    return success(res, history);
  } catch (err) {
    console.error('Get History Error:', err.message);
    return error(res, 'Failed to retrieve history');
  }
};

// ======================
// POST /api/ai/compare
// ======================
exports.compareAI = async (req, res) => {
  try {
    const userId = req.user.id;
    const { message, conversation_id: providedConvId } = req.body;

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return badRequest(res, 'Message is required');
    }

    const conversationId = providedConvId || generateConversationId();

    let userContext = { userId };

    try {
      const profile = await userService.getProfile(userId);
      if (profile) {
        let calculations = null;
        try {
          calculations = await userService.calculateTDEE(userId);
        } catch (_) {}

        const calc = calculations?.calculations || {};
        const macros = calculations?.macros || {};

        userContext = {
          ...userContext,
          fullName: profile.full_name || null,
          age: profile.age ?? null,
          gender: profile.sex ?? null,
          heightCm: profile.height_cm ?? null,
          weightKg: profile.weight_kg ?? null,
          activityLevel: profile.activity_factor ?? null,
          goal: profile.goal_type || 'general fitness',
          goalCategory: profile.goal_category || null,
          allergens: profile.allergens || [],
          experienceLevel: 'intermediate',
          tdee: calc.tdee ?? null,
          bmr: calc.bmr ?? null,
          targetCalories: calc.target_calories ?? calc.tdee ?? null,
          protein_g: macros.protein_g ?? null,
          carbs_g: macros.carbs_g ?? null,
          fat_g: macros.fat_g ?? null,
        };
      }
    } catch (err) {
      console.warn('Failed to fetch user profile:', err.message);
    }

    const history = await getConversationHistory(userId, conversationId, 4);
    const formattedHistory = history.map((row) => ({
      role: row.role,
      content: row.message
    }));

    const results = await aiOrchestrator.compareProviders(
      message.trim(),
      formattedHistory,
      userContext
    );

    const primaryResult = results.find((r) => r.success);

    if (primaryResult) {
      await saveConversation(userId, conversationId, 'user', message.trim());
      await saveConversation(userId, conversationId, 'assistant', primaryResult.response, {
        model: primaryResult.model,
        provider: primaryResult.provider,
        isComparison: true
      });
    }

    return success(res, {
      conversation_id: conversationId,
      results
    });
  } catch (err) {
    console.error('AI Compare Error:', err.message);
    return error(res, 'Failed to compare AI providers');
  }
};

// ======================
// GET /api/ai/admin/metrics
// ======================
exports.getAIMetrics = async (req, res) => {
  try {
    const metrics = await aiOrchestrator.getMetrics();
    return success(res, metrics);
  } catch (err) {
    console.error('Get AI Metrics Error:', err.message);
    return error(res, 'Failed to retrieve AI metrics');
  }
};

// ======================
// POST /api/ai/admin/config
// ======================
exports.updateAIConfig = async (req, res) => {
  try {
    const { default_provider, enabled_providers } = req.body;

    const validProviders = ['custom', 'groq', 'gemini'];

    if (default_provider && !validProviders.includes(default_provider)) {
      return badRequest(res, 'Invalid default provider');
    }

    if (enabled_providers) {
      if (!Array.isArray(enabled_providers)) {
        return badRequest(res, 'enabled_providers must be an array');
      }

      const invalid = enabled_providers.filter((p) => !validProviders.includes(p));
      if (invalid.length > 0) {
        return badRequest(res, `Invalid providers: ${invalid.join(', ')}`);
      }
    }

    await aiOrchestrator.updateConfig(
      default_provider || 'custom',
      enabled_providers ? enabled_providers.join(',') : 'custom,groq,gemini'
    );

    return success(res, null, 'AI configuration updated successfully');
  } catch (err) {
    console.error('Update AI Config Error:', err.message);
    return error(res, 'Failed to update AI configuration');
  }
};