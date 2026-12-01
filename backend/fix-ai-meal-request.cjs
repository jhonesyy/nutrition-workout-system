const fs = require("fs");

const file = "src/modules/ai/ai.controller.js";
let source = fs.readFileSync(file, "utf8");

const oldCode = `const mealRequest =
      typeof requestBody.mealRequest === 'string'
        ? requestBody.mealRequest.trim()
        : '';`;

const newCode = `const mealRequest =
      typeof req.body?.mealRequest === 'string'
        ? req.body.mealRequest.trim()
        : '';`;

const count = source.split(oldCode).length - 1;

if (count !== 1) {
  throw new Error(`Expected exactly 1 matching block, found ${count}. No file changed.`);
}

const backup = `${file}.backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;

fs.copyFileSync(file, backup);
source = source.replace(oldCode, newCode);
fs.writeFileSync(file, source, "utf8");

console.log("PATCH APPLIED");
console.log("Backup:", backup);
