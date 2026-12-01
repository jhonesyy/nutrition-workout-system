'use strict';

const ALLERGEN_KEYWORDS = {
  milk: [
    'milk', 'dairy', 'cheese', 'cheddar', 'yogurt', 'yoghurt',
    'cream', 'butter', 'whey', 'casein', 'lactose'
  ],
  egg: ['egg', 'eggs', 'mayonnaise', 'mayo'],
  fish: [
    'fish', 'tuna', 'salmon', 'tilapia', 'bangus', 'milkfish',
    'sardine', 'sardines', 'anchovy', 'anchovies', 'mackerel'
  ],
  shellfish: [
    'shrimp', 'prawn', 'crab', 'lobster', 'clam', 'mussel',
    'oyster', 'scallop', 'shellfish'
  ],
  seafood: [
    'shrimp', 'prawn', 'crab', 'lobster', 'clam', 'mussel',
    'oyster', 'scallop', 'shellfish', 'fish', 'tuna', 'salmon',
    'tilapia', 'bangus', 'milkfish', 'sardine', 'sardines',
    'anchovy', 'anchovies', 'mackerel'
  ],
  soy: ['soy', 'soya', 'tofu', 'tempeh', 'edamame', 'soybean'],
  peanut: ['peanut', 'peanuts', 'groundnut'],
  tree_nut: [
    'almond', 'almonds', 'cashew', 'cashews', 'walnut', 'walnuts',
    'pistachio', 'pistachios', 'hazelnut', 'hazelnuts',
    'pecan', 'pecans', 'macadamia'
  ],
  wheat: ['wheat', 'flour', 'bread', 'pasta', 'noodle', 'noodles'],
  gluten: [
    'wheat', 'bread', 'pasta', 'noodle', 'noodles',
    'flour', 'barley', 'rye'
  ]
};

const ALLERGEN_ALIASES = {
  dairy: 'milk',
  lactose: 'milk',
  seafoods: 'seafood',
  nuts: 'tree_nut'
};

const ALLERGEN_GROUPS = {
  milk: ['milk', 'dairy', 'lactose'],
  egg: ['egg'],
  fish: ['fish', 'seafood'],
  shellfish: ['shellfish', 'seafood'],
  seafood: ['seafood', 'fish', 'shellfish'],
  soy: ['soy'],
  peanut: ['peanut'],
  tree_nut: ['tree_nut', 'nuts'],
  wheat: ['wheat', 'gluten'],
  gluten: ['gluten', 'wheat']
};

function normalizeAllergen(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_')
    .replace(/\s+/g, '_');

  if (!normalized || normalized === 'none') return '';

  return ALLERGEN_ALIASES[normalized] || normalized;
}

function parseAllergenList(value) {
  let values = [];

  if (Array.isArray(value)) {
    values = value;
  } else if (typeof value === 'string') {
    const trimmed = value.trim();

    if (!trimmed) return [];

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        values = Array.isArray(parsed) ? parsed : [];
      } catch {
        values = trimmed.replace(/^\[|\]$/g, '').split(',');
      }
    } else {
      values = trimmed.split(',');
    }
  }

  return [...new Set(
    values.map(normalizeAllergen).filter(Boolean)
  )];
}

function getFoodAllergenTags(food) {
  let tags = food?.allergen_tags;

  if (typeof tags === 'string') {
    const trimmed = tags.trim();

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      tags = trimmed.slice(1, -1).split(',');
    } else {
      tags = trimmed.split(',');
    }
  }

  if (!Array.isArray(tags)) return [];

  return [...new Set(
    tags
      .map((tag) => String(tag || '').replace(/^"|"$/g, '').trim().toLowerCase())
      .filter(Boolean)
  )];
}

function foodHasReviewedAllergens(food) {
  return getFoodAllergenTags(food).includes('allergen_reviewed');
}

function allergenTagMatches(requested, foodTag) {
  const requestedGroup = ALLERGEN_GROUPS[requested] || [requested];
  const foodGroup = ALLERGEN_GROUPS[foodTag] || [foodTag];

  return requestedGroup.some((tag) => foodGroup.includes(tag));
}

function foodMatchesAllergens(food, allergens) {
  const requestedAllergens = parseAllergenList(allergens);

  if (requestedAllergens.length === 0) return false;

  const foodTags = getFoodAllergenTags(food)
    .filter((tag) => tag !== 'allergen_reviewed' && tag !== 'none');

  for (const allergen of requestedAllergens) {
    if (foodTags.some((tag) => {
      const normalizedTag = normalizeAllergen(tag);
      return normalizedTag && allergenTagMatches(allergen, normalizedTag);
    })) {
      return true;
    }
  }

  let searchableText = [food?.name, food?.brand]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  searchableText = searchableText
    .replace(/\bcoconut\s+milk\b/g, 'coconut')
    .replace(/\bcocomilk\b/g, 'coconut');

  for (const allergen of requestedAllergens) {
    const keywords = ALLERGEN_KEYWORDS[allergen] || [];

    for (const keyword of keywords) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`\\b${escaped}\\b`, 'i');

      if (pattern.test(searchableText)) return true;
    }
  }

  return false;
}

function isFoodSafeForAllergens(food, allergens) {
  const requestedAllergens = parseAllergenList(allergens);

  if (requestedAllergens.length === 0) return true;

  return foodHasReviewedAllergens(food) &&
    !foodMatchesAllergens(food, requestedAllergens);
}

module.exports = {
  normalizeAllergen,
  parseAllergenList,
  getFoodAllergenTags,
  foodHasReviewedAllergens,
  foodMatchesAllergens,
  isFoodSafeForAllergens
};
