const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');
const { analyze } = require('../src/modules/nutrition/allergen-suggestions');



function csv(value) {
  const text = value === null || value === undefined
    ? ''
    : Array.isArray(value)
      ? value.join('; ')
      : String(value);

  return '"' + text.replace(/"/g, '""') + '"';
}



async function main() {
  const result = await pool.query(`
    SELECT id, name, brand, serving_size, allergen_tags, source
    FROM foods
    WHERE is_active = true
    ORDER BY id ASC
  `);

  const rows = result.rows;
  const outputDir = path.join(__dirname, '..', 'reports');
  fs.mkdirSync(outputDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(
    outputDir,
    `food-allergen-audit-final-review-${timestamp}.csv`
  );

  const headers = [
    'food_id',
    'food_name',
    'brand',
    'serving_size',
    'source',
    'existing_allergen_tags',
    'suggested_allergens',
    'confidence',
    'suggestion_reasons',
    'existing_reviewed_marker',
    'existing_none_marker',
    'suggestions_missing_from_existing',
    'conflict_detected',
    'conflict_details',
    'exclusion_warnings',
    'manual_review_required',
    'audit_note'
  ];

  const lines = [headers.map(csv).join(',')];

  let withSuggestions = 0;
  let withoutSuggestions = 0;
  let reviewedCount = 0;
  let noneCount = 0;
  let conflictCount = 0;
  let warningCount = 0;

  for (const food of rows) {
    const analysis = analyze(food);

    if (analysis.suggested.length) withSuggestions++;
    else withoutSuggestions++;

    if (analysis.reviewed) reviewedCount++;
    if (analysis.hasNone) noneCount++;
    if (analysis.conflicts.length) conflictCount++;
    if (analysis.warnings.length) warningCount++;

    const values = [
      food.id,
      food.name,
      food.brand,
      food.serving_size,
      food.source,
      analysis.existing,
      analysis.suggested.map(item => item.tag),
      analysis.suggested.map(item => `${item.tag}:${item.confidence}`),
      analysis.suggested.flatMap(item => item.reasons),
      analysis.reviewed ? 'yes' : 'no',
      analysis.hasNone ? 'yes' : 'no',
      analysis.missingFromExisting,
      analysis.conflicts.length ? 'yes' : 'no',
      analysis.conflicts,
      analysis.warnings,
      'yes',
      analysis.suggested.length
        ? 'Name/brand suggestion only. Verify ingredients and cross-contact.'
        : 'No allergen identified from name/brand. This does NOT mean allergen-free.'
    ];

    lines.push(values.map(csv).join(','));
  }

  fs.writeFileSync(outputPath, '\uFEFF' + lines.join('\r\n'), 'utf8');

  console.log('\n===== FINAL REVIEW ALLERGEN AUDIT =====');
  console.log('Active foods scanned:', rows.length);
  console.log('Foods with suggestions:', withSuggestions);
  console.log('Foods without suggestions:', withoutSuggestions);
  console.log('Existing reviewed markers:', reviewedCount);
  console.log('Existing None classifications:', noneCount);
  console.log('Foods with reviewed-classification conflicts:', conflictCount);
  console.log('Foods with exclusion warnings:', warningCount);
  console.log('\nCSV report:', outputPath);
  console.log('\nREAD-ONLY AUDIT. No food records were changed.');
}

main()
  .catch(error => {
    console.error('\nAllergen audit failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });