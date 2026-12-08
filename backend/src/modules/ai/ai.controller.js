const {
  generateMealPlan,
  generateWorkoutPlan,
} = require('../../services/aiRecommendationService');
const userService = require('../users/user.service');
const { getWorkoutAssessment } = require('../workouts/workout.assessment.service');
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
async function getCompletedWorkoutAssessment(userId) {
  try {
    const assessment = await getWorkoutAssessment(userId);
    return assessment?.assessment_status === 'completed' ? assessment : null;
  } catch (err) {
    console.warn('Failed to fetch workout assessment for AI context:', err.message);
    return null;
  }
}

// Helper: Build clean profile for AI
// ======================
function buildUserProfile(profile, calculations = null, assessment = null) {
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
    experienceLevel: assessment?.training_experience || 'not assessed',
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

    const assessment = await getCompletedWorkoutAssessment(userId);
    const userProfile = buildUserProfile(profile, calculations, assessment);

    const finalProfile = {
      ...userProfile,
      allergens: profile.allergens ?? []
    };

    if (!finalProfile.targetCalories && !finalProfile.tdee) {
      return badRequest(
        res,
        'Incomplete profile. Please update age, sex, height, weight, and activity level first.'
      );
    }

    const mealRequest =
      typeof req.body?.mealRequest === 'string'
        ? req.body.mealRequest.trim()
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

    const assessment = await getCompletedWorkoutAssessment(userId);
    const userProfile = buildUserProfile(profile, calculations, assessment);

    const finalProfile = {
      ...userProfile,
      allergens: profile.allergens ?? []
    };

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
    let userContext = { userId, experienceLevel: 'not assessed' };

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
          experienceLevel: (await getCompletedWorkoutAssessment(userId))?.training_experience || 'not assessed',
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
    // Preserve the real provider connection failure (e.g. ECONNREFUSED 127.0.0.1:8000)
    // instead of hiding it; response shape is unchanged.
    // Safe, sanitized user-facing error; keep detailed diagnostics server-side above.
    // Preserves safe provider connection failures such as ECONNREFUSED 127.0.0.1:8000.
    const safe = aiOrchestrator.sanitizeProviderError
      ? aiOrchestrator.sanitizeProviderError(err.message || 'Failed to get AI response')
      : (err.message || 'Failed to get AI response');
    return error(res, safe);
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

    let userContext = { userId, experienceLevel: 'not assessed' };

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
          experienceLevel: (await getCompletedWorkoutAssessment(userId))?.training_experience || 'not assessed',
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
exports.getAIConfig = async (req, res) => {
  try {
    const config = await aiOrchestrator.getConfig({ strict: true });

    return success(res, {
      default_provider: config.default_provider || 'custom',
      enabled_providers: String(
        config.enabled_providers || 'custom,groq,cloudflare'
      ).split(',').map((provider) => provider.trim()).filter(Boolean)
    });
  } catch (err) {
    console.error('Get AI Config Error:', err.message);
    return error(res, 'Failed to retrieve AI configuration');
  }
};

exports.updateAIConfig = async (req, res) => {
  try {
    const { default_provider, enabled_providers } = req.body;
    const validProviders = ['custom', 'groq', 'cloudflare'];

    if (!validProviders.includes(default_provider)) {
      return badRequest(res, 'A valid default_provider is required');
    }

    if (!Array.isArray(enabled_providers) || enabled_providers.length === 0) {
      return badRequest(res, 'enabled_providers must be a non-empty array');
    }

    const invalid = enabled_providers.filter(
      (provider) => !validProviders.includes(provider)
    );

    if (invalid.length > 0) {
      return badRequest(res, `Invalid providers: ${invalid.join(', ')}`);
    }

    if (!enabled_providers.includes(default_provider)) {
      return badRequest(res, 'The default provider must be enabled');
    }

    await aiOrchestrator.updateConfig(
      default_provider,
      [...new Set(enabled_providers)].join(',')
    );

    return success(res, null, 'AI configuration updated successfully');
  } catch (err) {
    console.error('Update AI Config Error:', err.message);
    return error(res, 'Failed to update AI configuration');
  }
};

// ============================================================
// SYSTEM MODE CONTROLLER HANDLERS
// ============================================================

const fs = require('fs');
const path = require('path');

const SYSTEM_MODE_IMAGE = 'images/nutrifit-system-mode.webp';

const SYSTEM_SOURCE_FILES = [
  'backend/src/modules/ai/ai.routes.js',
  'backend/src/modules/ai/ai.controller.js',
  'backend/src/services/aiOrchestrator.js',
  'backend/src/services/aiChatService.js',
  'backend/src/middleware/auth.middleware.js',
  'admin-portal/member-portal/ai-chat.html',
  'admin-portal/member-portal/ai-chat.js',
  'admin-portal/member-portal/ai-chat.css',
  'admin-portal/member-portal/api.js'
];

const SYSTEM_REPO_ROOT = path.resolve(__dirname, '../../../..');

async function getSystemSourceContext(message) {
  const text = String(message || '').toLowerCase();

  const selected = new Set([
    'backend/src/modules/ai/ai.routes.js',
    'backend/src/modules/ai/ai.controller.js'
  ]);

  if (/\b(auth|jwt|role|permission|access|security|login)\b/.test(text)) {
    selected.add('backend/src/middleware/auth.middleware.js');
  }

  if (/\b(database|schema|table|sql|query|conversation|history|postgres)\b/.test(text)) {
    selected.add('backend/src/services/aiChatService.js');
  }

  if (/\b(provider|groq|gemini|custom|fallback|orchestrator|model|prompt)\b/.test(text)) {
    selected.add('backend/src/services/aiOrchestrator.js');
  }

  if (/\b(frontend|browser|interface|html|css|javascript|chat|button|image|mode|member portal)\b/.test(text)) {
    selected.add('admin-portal/member-portal/ai-chat.html');
    selected.add('admin-portal/member-portal/ai-chat.js');
    selected.add('admin-portal/member-portal/ai-chat.css');
    selected.add('admin-portal/member-portal/api.js');
  }

  if (selected.size === 2) {
    selected.add('backend/src/services/aiOrchestrator.js');
    selected.add('backend/src/services/aiChatService.js');
    selected.add('backend/src/middleware/auth.middleware.js');
  }

  const sections = [];
  let totalLength = 0;
  const maxTotalLength = 5000;
  const maxFileLength = 1800;

  for (const relativePath of SYSTEM_SOURCE_FILES) {
    if (!selected.has(relativePath)) continue;

    const absolutePath = path.resolve(SYSTEM_REPO_ROOT, relativePath);

    if (!absolutePath.startsWith(SYSTEM_REPO_ROOT + path.sep)) {
      continue;
    }

    try {
      const source = await fs.promises.readFile(absolutePath, 'utf8');
      const remaining = maxTotalLength - totalLength;

      if (remaining <= 0) break;

      const snippet = source.slice(
        0,
        Math.min(maxFileLength, remaining)
      );

      sections.push(
        `FILE: ${relativePath}\n${snippet}`
      );

      totalLength += snippet.length;
    } catch (readError) {
      console.warn(
        '[System Mode] Could not read approved source:',
        relativePath,
        readError.message
      );
    }
  }

  return sections.join('\n\n====================\n\n');
}

exports.activateSystemMode = async (req, res) => {
  try {
    if (!req.user || !['admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'System Mode is restricted to administrators.'
      });
    }

    return success(res, {
      mode: 'system',
      image_url: SYSTEM_MODE_IMAGE
    }, 'System Mode activated.');
  } catch (err) {
    console.error('[System Mode Activation Error]:', err.message);
    return error(res, 'Failed to activate System Mode.');
  }
};

exports.chatWithSystemAI = async (req, res) => {
  try {
    if (!req.user || !['admin', 'super_admin'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'System Mode is restricted to administrators.'
      });
    }

    const userId = req.user.id;
    const message = typeof req.body?.message === 'string'
      ? req.body.message.trim()
      : '';

    const requestedProvider = req.body?.provider || 'auto';
    const suppliedConversationId = req.body?.conversation_id;

    if (!message) {
      return badRequest(res, 'Message is required.');
    }

    if (message.length > 6000) {
      return badRequest(res, 'Message cannot exceed 6000 characters.');
    }

    const validUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (
      suppliedConversationId &&
      (
        typeof suppliedConversationId !== 'string' ||
        !validUuid.test(suppliedConversationId)
      )
    ) {
      return badRequest(res, 'Invalid System Mode conversation ID.');
    }

    const conversationId =
      suppliedConversationId || generateConversationId();

    const history = await getConversationHistory(
      userId,
      conversationId,
      2
    );

    const formattedHistory = history.map(row => ({
      role: row.role,
      content: String(row.message || '').slice(-1200)
    }));

    const sourceContext = await getSystemSourceContext(message);

    await saveConversation(
      userId,
      conversationId,
      'user',
      message,
      { mode: 'system' }
    );

    const normalizedSystemMessage = message
      .toLowerCase()
      .replace(/[.!?]+$/g, '')
      .trim();

    const systemQuickReplies = {
      'is albert einstein really dead': {
        response: 'im not dead hehe',
        image_url: 'images/ai1.jpg'
      },
      'activate bisaya mode': {
        response: 'unsa mani bai',
        image_url: 'images/ai2.jpg'
      },
      'nutrifit help me': {
        response: 'dont worry im here',
        image_url: 'images/ai3.jpg'
      }
    };

    const quickReply = systemQuickReplies[normalizedSystemMessage];

    if (quickReply) {
      await saveConversation(
        userId,
        conversationId,
        'assistant',
        quickReply.response,
        {
          mode: 'system',
          provider: 'system-trigger',
          model: null
        }
      );

      return success(res, {
        mode: 'system',
        conversation_id: conversationId,
        response: quickReply.response,
        provider: 'system-trigger',
        model: null,
        responseTimeMs: 0,
        image_response: true,
        image_url: quickReply.image_url
      });
    }

    const result = await aiOrchestrator.routeSystemAIRequest(
      requestedProvider,
      message,
      formattedHistory,
      sourceContext
    );

    if (!result.success) {
      return res.status(502).json({
        success: false,
        message: result.error || 'System AI providers failed.',
        conversation_id: conversationId
      });
    }

    await saveConversation(
      userId,
      conversationId,
      'assistant',
      result.response,
      {
        mode: 'system',
        provider: result.provider,
        model: result.model || null
      }
    );

    const imageRequested =
      /\b(show|send|display|give|make|create|generate|draw|render)\b.{0,50}\b(image|picture|photo|illustration|drawing)\b|\b(image|picture|photo|illustration|drawing)\b.{0,50}\b(show|send|display|give|make|create|generate|draw|render)\b/i.test(message);

    return success(res, {
      mode: 'system',
      conversation_id: conversationId,
      response: result.response,
      provider: result.provider,
      model: result.model || null,
      responseTimeMs: result.responseTimeMs || null,
      image_response: imageRequested,
      image_url: imageRequested ? SYSTEM_MODE_IMAGE : null
    });

  } catch (err) {
    console.error('[System Mode Chat Error]:', err.message);
    return error(res, 'Failed to process System Mode request.');
  }
};
