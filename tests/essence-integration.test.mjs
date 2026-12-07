import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolveView, VIEWS } from "../src/js/core/navigation.js";

test("essence catalog is a supported application route", () => {
  assert.ok(VIEWS.includes("essences"));
  assert.equal(resolveView("#essences"), "essences");
});

test("essence catalog is connected to the UI, PWA shell and free local storage", async () => {
  const [views, index, sw, controller, repository] = await Promise.all([
    readFile(new URL("../src/js/ui/views.js", import.meta.url), "utf8"),
    readFile(new URL("../index.html", import.meta.url), "utf8"),
    readFile(new URL("../sw.js", import.meta.url), "utf8"),
    readFile(new URL("../src/js/features/essences/controller.js", import.meta.url), "utf8"),
    readFile(new URL("../src/js/features/essences/repository.js", import.meta.url), "utf8")
  ]);
  assert.match(views, /renderEssenceView/);
  assert.match(views, /id: "essences"/);
  assert.ok(index.includes("essences.css"));
  assert.ok(index.includes("essences/controller.js"));
  assert.ok(index.includes("essences/advanced.js"));
  assert.ok(sw.includes("shell-v58"));
  assert.ok(sw.includes("features/essences/model.js"));
  assert.ok(sw.includes("features/essences/repository.js"));
  assert.ok(sw.includes("features/essences/panel.js"));
  assert.ok(sw.includes("features/essences/controller.js"));
  assert.ok(sw.includes("features/essences/operations.js"));
  assert.ok(sw.includes("features/essences/research.js"));
  assert.ok(sw.includes("features/essences/evidence-model.js"));
  assert.ok(sw.includes("features/essences/formula-model.js"));
  assert.ok(sw.includes("features/essences/advanced.js"));
  assert.ok(sw.includes("features/essences/finished-stock-model.js"));
  assert.ok(sw.includes("features/essences/production-cost-model.js"));
  assert.match(repository, /DOCUMENTS/);
  assert.match(repository, /FORMULAS/);
  assert.match(repository, /PRODUCTIONS/);
  assert.match(repository, /DB_VERSION=6/);
  assert.match(repository, /FINISHED_STOCK/);
  assert.match(repository, /COST_SHEETS/);
  assert.match(repository, /jb-perfume-lab-essence-catalog/);
  assert.match(controller, /data-delete-essence/);
});
