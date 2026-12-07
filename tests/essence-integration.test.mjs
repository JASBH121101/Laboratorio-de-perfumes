\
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
  assert.match(index, /essences\\.css/);
  assert.match(index, /essences\\/controller\\.js/);
  assert.match(sw, /shell-v53/);
  assert.match(sw, /features\\/essences\\/model\\.js/);
  assert.match(sw, /features\\/essences\\/repository\\.js/);
  assert.match(sw, /features\\/essences\\/panel\\.js/);
  assert.match(sw, /features\\/essences\\/controller\\.js/);
  assert.match(repository, /jb-perfume-lab-essence-catalog/);
  assert.match(controller, /data-delete-essence/);
});
