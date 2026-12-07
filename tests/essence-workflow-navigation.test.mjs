import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createEssenceProfile } from "../src/js/features/essences/model.js";
import { renderEssenceView } from "../src/js/features/essences/panel.js";

test("catalog registration and saved essences start as compact expandable panels", () => {
  const empty = renderEssenceView({ essences: [], storageMode: "IndexedDB" });
  assert.match(empty, /data-essence-accordion="catalog-form"/);
  assert.match(empty, /data-essence-accordion="catalog-list"/);
  assert.match(empty, /<strong>Registrar esencia<\/strong>/);
  assert.match(empty, /<strong>Mis esencias<\/strong>/);
  assert.doesNotMatch(empty, /placeholder="Nombre del proveedor"/);
  assert.doesNotMatch(empty, /placeholder="Notas de salida"/);
  const record = createEssenceProfile({ name: "Santal 33" }, { id: "essence-santal", now: "2026-12-07T00:00:00.000Z" });
  const editing = renderEssenceView({ essences: [record], editingId: record.id, storageMode: "IndexedDB" });
  assert.match(editing, /data-essence-accordion="catalog-form" open/);
});

test("essence tasks are arranged in categories with independent nested sections", async () => {
  const [operations, advanced, maceration] = await Promise.all([
    readFile(new URL("../src/js/features/essences/operations.js", import.meta.url), "utf8"),
    readFile(new URL("../src/js/features/essences/advanced.js", import.meta.url), "utf8"),
    readFile(new URL("../src/js/features/essences/maceration-panel.js", import.meta.url), "utf8")
  ]);
  for (const title of ["Materias primas", "Compras y lotes", "Investigación y procedencia"]) {
    assert.ok(operations.includes(title), "Missing materials menu item: " + title);
  }
  for (const title of ["Documentación", "Fórmulas y producción", "Inventario y costos", "Control y respaldo",
    "Documentación técnica", "Hoja de formulación", "Preparar una producción", "Registro de fabricación",
    "Seguimiento de maceración", "Ingreso a inventario", "Costos de fabricación", "Control de existencias",
    "Resumen del inventario", "Respaldo y restauración", "Auditoría del laboratorio"]) {
    assert.ok(advanced.includes(title), "Missing workflow menu item: " + title);
  }
  assert.match(operations, /details class="essence-workflow-category"/);
  assert.match(operations, /essence-accordion-meta/);
  assert.match(advanced, /count === 1 \? ' área' : ' áreas'/);
  assert.match(operations, /essence-accordion-meta/);
  assert.match(advanced, /count === 1 \? ' área' : ' áreas'/);
  assert.match(operations, /details class="essence-workflow-item"/);
  assert.match(advanced, /rememberOpenWorkflowItems/);
  assert.match(advanced, /restoreOpenWorkflowItems/);
  assert.match(maceration, /Seguimiento de maceración por lote/);
});

test("form fields use a restrained underline style and menus preserve the current type scale", async () => {
  const css = await readFile(new URL("../src/css/essences.css", import.meta.url), "utf8");
  assert.match(css, /border: 0;\s*border-bottom: 1px solid rgba\(255,255,255/);
  assert.match(css, /min-height: 46px/);
  assert.match(css, /\.essence-workflow-category-content/);
  assert.match(css, /\.essence-workflow-item-content/);
  assert.match(css, /font-size: 14px/);
  assert.match(css, /outline: 2px solid rgba\(217,178,124/);

  assert.match(css, /\.essence-workflow-category-content\s*\{[^}]*gap:\s*10px/s);
  assert.match(css, /\.essence-workflow-item\s*\{[^}]*border:\s*1px solid/s);
  assert.match(css, /\.essence-workflow-item\s*\{[^}]*border-radius:\s*10px/s);
  assert.match(css, /\.essence-workflow-item\[open\]\s*>\s*summary/);
  assert.match(css, /\.essence-workflow-item-content\s*\{[^}]*padding:/s);
});
