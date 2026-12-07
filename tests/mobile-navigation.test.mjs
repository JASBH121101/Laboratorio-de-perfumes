import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mobile navigation uses an accessible slide-out drawer instead of a fixed bottom bar", async () => {
  const [views, app, styles] = await Promise.all([
    readFile(new URL("../src/js/ui/views.js", import.meta.url), "utf8"),
    readFile(new URL("../src/js/app.js", import.meta.url), "utf8"),
    readFile(new URL("../src/css/styles.css", import.meta.url), "utf8")
  ]);
  assert.match(views, /mobile-menu-trigger[\s\S]*aria-controls="mobile-navigation"/);
  assert.match(views, /id="mobile-navigation"[\s\S]*role="dialog"[\s\S]*aria-modal="true"/);
  assert.doesNotMatch(views, /class="mobile-nav"/);
  for (const route of ["home", "lab", "notes", "projects", "essences"]) {
    assert.ok(views.includes(`{ id: "${route}"`), `Missing route: ${route}`);
  }
  assert.match(app, /function openMobileNavigation\(/);
  assert.match(app, /function closeMobileNavigation\(/);
  assert.match(app, /navigationAction === "toggle-navigation"/);
  assert.match(app, /event.key === "Escape"/);
  assert.match(app, /event.key !== "Tab"/);
  assert.match(app, /focusMainAfterNavigation/);
  assert.match(styles, /\.mobile-drawer-backdrop\.is-open/);
  assert.match(styles, /\.mobile-drawer\.is-open/);
  assert.match(styles, /translateX\(-105%\)/);
});

test("mobile page content no longer reserves vertical space for bottom navigation", async () => {
  const styles = await readFile(new URL("../src/css/styles.css", import.meta.url), "utf8");
  assert.doesNotMatch(styles, /calc\(92px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(styles, /padding: 19px 15px calc\(28px \+ env\(safe-area-inset-bottom\)\)/);
});
