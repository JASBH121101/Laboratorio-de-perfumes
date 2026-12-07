import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const essenceModules = [
  "advanced.js",
  "audit.js",
  "backup.js",
  "controller.js",
  "evidence-model.js",
  "finished-stock-model.js",
  "formula-model.js",
  "inventory-model.js",
  "maceration-model.js",
  "maceration-panel.js",
  "model.js",
  "operations.js",
  "panel.js",
  "production-cost-model.js",
  "production-model.js",
  "repository.js",
  "research.js"
];

test("all essence text fields are free of example placeholders", async () => {
  const files = await Promise.all(essenceModules.map(name =>
    readFile(new URL("../src/js/features/essences/" + name, import.meta.url), "utf8")
  ));
  for (let i = 0; i < files.length; i++) {
    assert.doesNotMatch(files[i], /\\bplaceholder\\s*=/i, essenceModules[i] + " still contains a placeholder");
  }
  const combined = files.join("\\n");
  for (const example of ["Santal 33", "Le Labo", "Prueba amaderada", "JB-2026-001", "https://…"]) {
    assert.ok(!combined.includes(example), "Example text still appears in an essence field: " + example);
  }
});
