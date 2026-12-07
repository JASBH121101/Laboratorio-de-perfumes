import { resolveView } from "../../core/navigation.js";
import { createEssenceProfile } from "./model.js";
import { createEssenceRepository } from "./repository.js";
import { renderEssenceCatalogResults, renderEssenceView } from "./panel.js";

const appRoot = document.querySelector("#app");
const repository = createEssenceRepository();
const state = { essences: [], editingId: null, showEssenceForm: false, query: "", error: "", storageMode: "IndexedDB" };
let ready = false;
let pendingLoad = false;

const active = () => resolveView(window.location.hash) === "essences";

function render() {
  if (!active()) return;
  const markup = renderEssenceView(state);
  const root = appRoot.querySelector("#essence-root");
  if (root) {
    if (root.outerHTML !== markup) root.outerHTML = markup;
  } else {
    const main = appRoot.querySelector("#main-content");
    if (main) main.innerHTML = markup;
  }
}

async function refresh() {
  try {
    state.essences = await repository.list();
    state.storageMode = repository.getStorageMode();
    state.error = "";
  } catch (error) {
    state.error = error instanceof Error ? error.message : "No se pudo leer el catálogo local.";
  }
  ready = true;
  render();
}

function handleError(error) {
  state.error = error instanceof Error ? error.message : "No se pudo completar la operación.";
  render();
}

async function save(event) {
  event.preventDefault();
  const form = event.target;
  if (!form.reportValidity()) return;
  try {
    const data = new FormData(form);
    const existing = state.essences.find((item) => item.id === state.editingId) ?? null;
    const record = createEssenceProfile({
      name: data.get("name"),
      supplierName: data.get("supplierName"),
      referencePerfume: data.get("referencePerfume"),
      audience: data.get("audience"),
      family: data.get("family"),
      subfamilies: data.get("subfamilies"),
      accords: data.get("accords"),
      topNotes: data.get("topNotes"),
      heartNotes: data.get("heartNotes"),
      baseNotes: data.get("baseNotes"),
      description: data.get("description")
    }, { existing });
    await repository.put(record);
    state.editingId = null;
    state.showEssenceForm = false;
    state.query = "";
    await refresh();
  } catch (error) { handleError(error); }
}

appRoot.addEventListener("submit", (event) => {
  if (event.target.id === "essence-form") void save(event);
});
appRoot.addEventListener("input", (event) => {
  if (event.target.id !== "essence-search") return;
  state.query = event.target.value;
  const results = appRoot.querySelector("#essence-catalog-results");
  if (results) results.innerHTML = renderEssenceCatalogResults(state);
});
appRoot.addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-edit-essence]");
  if (edit) {
    state.editingId = edit.dataset.editEssence;
    state.showEssenceForm = true;
    state.error = "";
    render();
    appRoot.querySelector("#essence-name")?.focus();
    return;
  }
  const remove = event.target.closest("[data-delete-essence]");
  if (remove) {
    const record = state.essences.find((item) => item.id === remove.dataset.deleteEssence);
    if (!record || !window.confirm("¿Eliminar " + record.identity.name + " del catálogo local? Esta acción no se puede deshacer.")) return;
    try {
      await repository.remove(record.id);
      if (state.editingId === record.id) state.editingId = null;
      await refresh();
    } catch (error) { handleError(error); }
    return;
  }
  if (event.target.closest("[data-new-essence]")) {
    state.editingId = null;
    state.showEssenceForm = true;
    state.error = "";
    render();
    appRoot.querySelector("#essence-name")?.focus();
  } else if (event.target.closest("[data-cancel-essence]")) {
    state.editingId = null;
    state.showEssenceForm = false;
    state.error = "";
    render();
  }
});

const observer = new MutationObserver(() => {
  if (!active() || pendingLoad || !appRoot.querySelector("#essence-root")) return;
  if (ready) render();
  else {
    pendingLoad = true;
    void refresh().finally(() => { pendingLoad = false; });
  }
});
const main = appRoot.querySelector("#main-content");
if (main) observer.observe(main, { childList: true });

window.addEventListener("hashchange", () => {
  if (!active()) return;
  if (ready) render();
  else {
    pendingLoad = true;
    void refresh().finally(() => { pendingLoad = false; });
  }
});
if (active()) {
  pendingLoad = true;
  void refresh().finally(() => { pendingLoad = false; });
}
