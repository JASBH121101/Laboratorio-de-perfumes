\
import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile } from "../src/js/features/essences/model.js";
import { renderEssenceCatalogResults, renderEssenceView } from "../src/js/features/essences/panel.js";

test("essence view exposes profile form and search catalog", () => {
  const markup = renderEssenceView({ essences: [], storageMode: "IndexedDB" });
  assert.match(markup, /id="essence-form"/);
  assert.match(markup, /id="essence-search"/);
  assert.match(markup, /name="audience"/);
  assert.match(markup, /Notas de salida/);
  assert.match(markup, /id="essence-catalog-results"/);
});

test("catalog renders profile, audience and pending research state", () => {
  const record = createEssenceProfile({ name: "Yara Candy", supplierName: "Aromáticos Nicaragua", audience: "women", family: "Gourmand" }, { id: "essence-yara", now: "2026-12-07T00:00:00.000Z" });
  const markup = renderEssenceCatalogResults({ essences: [record] });
  assert.match(markup, /Yara Candy/);
  assert.match(markup, /Aromáticos Nicaragua/);
  assert.match(markup, /Mujer/);
  assert.match(markup, /Pendiente de investigación/);
});

test("catalog HTML escapes user-provided content", () => {
  const record = createEssenceProfile({ name: "<img src=x onerror=alert(1)>" }, { id: "essence-xss", now: "2026-12-07T00:00:00.000Z" });
  const markup = renderEssenceCatalogResults({ essences: [record] });
  assert.doesNotMatch(markup, /<img src=x/);
  assert.match(markup, /&lt;img/);
});
