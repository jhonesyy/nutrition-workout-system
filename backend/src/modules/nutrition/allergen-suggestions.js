const RULES = [
  {
    tag: 'milk',
    confidence: 'high',
    pattern: /\b(dairy|milk|cheese|yogurt|yoghurt|butter|cream|whey|casein|lactose|ghee|curd|ice cream)\b/i,
    reason: 'Food name contains a possible dairy ingredient.'
  },
  {
    tag: 'egg',
    confidence: 'high',
    pattern: /\b(egg|eggs|egg yolk|egg white)\b/i,
    reason: 'Food name identifies a possible egg ingredient.'
  },
  {
    tag: 'egg',
    confidence: 'medium',
    pattern: /\bmayonnaise\b/i,
    reason: 'Mayonnaise commonly contains egg; verify ingredients.'
  },
  {
    tag: 'fish',
    confidence: 'high',
    pattern: /\b(fish|salmon|tuna|sardine|mackerel|cod|tilapia|trout|anchovy|bangus|milkfish|herring|halibut|snapper|grouper|catfish|carp|marlin|eel)\b/i,
    reason: 'Food name identifies a fish or fish product.'
  },
  {
    tag: 'shellfish',
    confidence: 'high',
    pattern: /\b(shrimp|prawn|crab|lobster|crayfish|oyster|mussel|clam|scallop|abalone|squid|octopus)\b/i,
    reason: 'Food name identifies a shellfish or mollusc.'
  },
  {
    tag: 'seafood',
    confidence: 'medium',
    pattern: /\b(seafood|mixed seafood)\b/i,
    reason: 'Generic seafood term; exact ingredients are unknown.'
  },
  {
    tag: 'soy',
    confidence: 'high',
    pattern: /\b(soy|soya|soybean|tofu|tempeh|edamame|miso)\b/i,
    reason: 'Food name identifies soy or a soy-based food.'
  },
  {
    tag: 'peanut',
    confidence: 'high',
    pattern: /\b(peanut|groundnut)\b/i,
    reason: 'Food name identifies peanut.'
  },
  {
    tag: 'tree_nut',
    confidence: 'high',
    pattern: /\b(almond|cashew|walnut|pecan|pistachio|hazelnut|macadamia|brazil nut|chestnut|pine nut)\b/i,
    reason: 'Food name identifies a possible tree nut.'
  },
  {
    tag: 'wheat',
    confidence: 'high',
    pattern: /\b(wheat|wheat flour|durum)\b/i,
    reason: 'Food name identifies wheat.'
  },
  {
    tag: 'gluten',
    confidence: 'high',
    pattern: /\b(gluten|barley|rye|seitan)\b/i,
    reason: 'Food name identifies a possible gluten-containing ingredient.'
  }
];

function analyze(food) {
  const name = String(food.name || '');
  const brand = String(food.brand || '');
  const normalized = `${name} ${brand}`.toLowerCase();

  const suggestions = new Map();
  const warnings = [];

  const exclusions = {
    humanMilk: /\b(?:human\s+milk|milk\s*,?\s*human)\b/i.test(normalized),
    nonDairy: /\b(non[- ]?dairy|dairy[- ]?free)\b/i.test(normalized),
    plantMilk: /\b(soy|soya|soybean|almond|oat|coconut|rice)\s+milk\b/i.test(normalized),
    milkfish: /\bmilk\s+fish\b/i.test(normalized),
    soyCheese: /\b(soy|soya|soybean)\s+cheese\b/i.test(normalized),
    soyPudding: /\b(soy|soya|soybean)\s+pudding\b/i.test(normalized),
    peanutButter: /\b(peanut|groundnut)\s+butter\b/i.test(normalized),
    coconutCurd: /\bcoconut\b.*\b(cream curd|latik)\b|\b(cream curd|latik)\b.*\bcoconut\b/i.test(normalized),
    seaHareEgg: /\b(egg|eggs)\b.*\b(sea hare|sea slug)\b|\b(sea hare|sea slug)\b.*\b(egg|eggs)\b/i.test(normalized),
    waterChestnut: /\bwater chestnut\b/i.test(normalized),
    antEgg: /\beggs?\s*,?\s*ant\b|\bant\s+eggs?\b/i.test(normalized),
    cashewFruitOrLeaves: /\bcashew\b.*\b(fruit|leaves?|lvs?|young\s+leaves?|young\s+lvs?)\b|\b(fruit|leaves?|lvs?|young\s+leaves?|young\s+lvs?)\b.*\bcashew\b/i.test(normalized)
  };

  if (exclusions.humanMilk) {
    warnings.push('Human milk detected. Dairy suggestion suppressed.');
  }
  if (exclusions.nonDairy) {
    warnings.push('Non-dairy wording detected. Dairy suggestion suppressed.');
  }
  if (exclusions.plantMilk) {
    warnings.push('Plant-based milk wording detected. Dairy suggestion suppressed.');
  }
  if (exclusions.milkfish) {
    warnings.push('Milk fish wording detected. Dairy suggestion suppressed; fish evaluated separately.');
  }
  if (exclusions.soyCheese || exclusions.soyPudding) {
    warnings.push('Soy-based cheese or pudding wording detected. Dairy suggestion suppressed; soy evaluated separately.');
  }
  if (exclusions.peanutButter) {
    warnings.push('Peanut butter wording detected. Dairy suggestion suppressed; peanut evaluated separately.');
  }
  if (exclusions.coconutCurd) {
    warnings.push('Coconut-based curd/latik wording detected. Dairy suggestion suppressed.');
  }
  if (exclusions.antEgg) {
    warnings.push('Ant egg wording detected. Bird-egg suggestion suppressed.');
  }
  if (exclusions.seaHareEgg) {
    warnings.push('Sea hare/sea slug egg wording detected. Bird-egg suggestion suppressed.');
  }
  if (exclusions.waterChestnut) {
    warnings.push('Water chestnut detected. Tree-nut suggestion suppressed.');
  }
  if (exclusions.cashewFruitOrLeaves) {
    warnings.push('Cashew fruit or leaves detected. Tree-nut suggestion suppressed.');
  }

  for (const rule of RULES) {
    if (!rule.pattern.test(normalized)) continue;

    if (
      rule.tag === 'milk' &&
      (
        exclusions.humanMilk ||
        exclusions.nonDairy ||
        exclusions.plantMilk ||
        exclusions.milkfish ||
        exclusions.soyCheese ||
        exclusions.soyPudding ||
        exclusions.peanutButter ||
        exclusions.coconutCurd
      )
    ) {
      continue;
    }

    if (rule.tag === 'egg' && (exclusions.seaHareEgg || exclusions.antEgg)) {
      continue;
    }

    if (
      rule.tag === 'tree_nut' &&
      (exclusions.waterChestnut || exclusions.cashewFruitOrLeaves)
    ) {
      continue;
    }

    if (!suggestions.has(rule.tag)) {
      suggestions.set(rule.tag, {
        tag: rule.tag,
        confidence: rule.confidence,
        reasons: [rule.reason]
      });
    } else {
      suggestions.get(rule.tag).reasons.push(rule.reason);
    }
  }

  const existing = Array.isArray(food.allergen_tags)
    ? food.allergen_tags
    : [];

  const existingNormalized = existing.map(tag =>
    String(tag).trim().toLowerCase()
  );

  const suggested = [...suggestions.values()];
  const suggestedTags = suggested.map(item => item.tag);

  const reviewed = existingNormalized.includes('allergen_reviewed');
  const hasNone = existingNormalized.includes('none');

  const missingFromExisting = suggestedTags.filter(tag =>
    !existingNormalized.includes(tag)
  );

  const conflicts = [];

  if (hasNone && suggestedTags.length > 0) {
    conflicts.push('Existing None classification conflicts with name-based suggestions.');
  }

  if (reviewed && missingFromExisting.length > 0) {
    conflicts.push(
      `Reviewed classification does not contain suggested tag(s): ${missingFromExisting.join('; ')}.`
    );
  }

  return {
    suggested,
    existing,
    reviewed,
    hasNone,
    warnings,
    conflicts,
    missingFromExisting
  };
}

module.exports = { RULES, analyze };