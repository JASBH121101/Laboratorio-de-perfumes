import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const paths = [
  "../src/js/features/essences/panel.js",
  "../src/js/features/essences/operations.js",
  "../src/js/features/essences/advanced.js",
  "../src/js/features/essences/maceration-panel.js"
];

test("essence sections use descriptive names instead of internal block numbers", async () => {
  const sources = await Promise.all(paths.map(path => readFile(new URL(path, import.meta.url), "utf8")));
  const joined = sources.join("\n");
  assert.doesNotMatch(joined, /\bBLOQUES?\s+\d+/i);
  assert.doesNotMatch(joined, /\bBloques?\s+\d+/);
  for (const label of [
    "Compras y lotes de esencias",
    "Investigación de esencias",
    "Documentación técnica",
    "Cálculo en mililitros",
    "Órdenes de fabricación",
    "Registro de fabricación",
    "Ingreso a inventario",
    "Costos de fabricación",
    "Control de existencias",
    "Resumen del inventario",
    "Respaldo y restauración",
    "Auditoría del laboratorio",
    "Seguimiento de maceración por lote"
  ]) assert.ok(joined.includes(label), \`Missing descriptive section name: \${label}\`);
});

test("essence workflow sections have clear outer panels and distinct headers", async () => {
  const css = await readFile(new URL("../src/css/essences.css", import.meta.url), "utf8");
  assert.match(css, /\.essence-operations-section,[\s\S]*border: 1px solid rgba\(217,178,124/);
  assert.match(css, /border-left: 3px solid rgba\(217,178,124/);
  assert.match(css, /\.essence-operations-section > \.essence-section-heading:first-child[\s\S]*border-bottom: 1px solid rgba\(217,178,124/);
  assert.match(css, /@media\(max-width:700px\)/);
});
