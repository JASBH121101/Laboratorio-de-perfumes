import { createEssenceLot, validateEssenceProfile } from "./model.js";
import { createEssenceRepository } from "./repository.js";
import { searchFreeEssenceSources } from "./research.js";

const app = document.querySelector("#app");
const repository = createEssenceRepository();
const state = { essences: [], lots: [], editingLot: null, results: [], query: "", loading: false, error: "", chosen: null };
let mountedRoot = null;
let loadingRecords = false;

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const formatNumber = (value) => new Intl.NumberFormat("es-NI", { maximumFractionDigits: 4 }).format(Number(value) || 0);
const formatMoney = (value, currency) => (currency === "NIO" ? "C$" : "$") +
  new Intl.NumberFormat("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(Number(value) || 0);
const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Fecha pendiente" :
    date.toLocaleDateString("es-NI", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
};

async function loadRecords() {
  const [essences, lots] = await Promise.all([repository.list(), repository.listLots()]);
  state.essences = essences;
  state.lots = lots;
  paint();
}

function renderLotCard(lot) {
  const essence = state.essences.find((item) => item.id === lot.essenceId);
  const parts = [
    '<article class="essence-lot-card">',
    '<div class="essence-lot-card-head"><div><span class="essence-kicker">LOTE INDIVIDUAL</span>',
    "<h3>", escapeHtml(essence?.identity.name ?? "Esencia no disponible"), "</h3>",
    "<p>", escapeHtml(lot.lotCode || "Sin código"), " · ", escapeHtml(formatDate(lot.purchasedAt)), "</p></div>",
    '<span class="essence-status">', formatNumber(lot.remainingMl), " ml disponibles</span></div>",
    '<div class="essence-lot-facts">',
    "<div><small>Comprado</small><strong>", formatNumber(lot.quantityMl), " ml</strong></div>",
    "<div><small>Costo total</small><strong>", formatMoney(lot.purchaseCost, lot.currency), "</strong></div>",
    "<div><small>Costo por ml</small><strong>", formatMoney(lot.purchaseCost / lot.quantityMl, lot.currency), "</strong></div>",
    "<div><small>Proveedor</small><strong>", escapeHtml(lot.supplierName || "Sin registrar"), "</strong></div>",
    "</div>",
    lot.notes ? '<p class="essence-description">' + escapeHtml(lot.notes) + "</p>" : "",
    '<div class="essence-card-actions"><button type="button" data-lot-edit="' + escapeHtml(lot.id) + '">Editar lote</button>',
    '<button type="button" class="essence-delete" data-lot-remove="' + escapeHtml(lot.id) + '">Eliminar</button></div>',
    "</article>"
  ];
  return parts.join("");
}

function renderLots() {
  const editing = state.lots.find((lot) => lot.id === state.editingLot) ?? null;
  const selectedId = editing?.essenceId ?? state.essences[0]?.id ?? "";
  const essenceOptions = state.essences.map((item) =>
    '<option value="' + escapeHtml(item.id) + '" ' + (item.id === selectedId ? "selected" : "") + ">" +
    escapeHtml(item.identity.name) + "</option>"
  ).join("");
  const cards = state.lots.map(renderLotCard).join("");
  const parts = [
    '<section class="essence-operations-section">',
    '<div class="essence-section-heading"><div><p class="eyebrow">COMPRAS DE MATERIAS PRIMAS</p>',
    "<h2>Compras y lotes de esencias</h2></div>",
    '<div class="essence-lot-workspace"><form id="essence-lot-form" class="essence-form-panel">',
    "<h3>", editing ? "Editar lote" : "Registrar compra", "</h3>",
    '<label for="lot-essence">Esencia <span>*</span></label><select id="lot-essence" name="essenceId" required>',
    essenceOptions, "</select>",
    '<label for="lot-code">Código de lote</label><input id="lot-code" name="lotCode" maxlength="60" value="',
    escapeHtml(editing?.lotCode ?? ""), '">',
    '<label for="lot-date">Fecha de compra <span>*</span></label><input id="lot-date" name="purchasedAt" type="date" required value="',
    escapeHtml(String(editing?.purchasedAt ?? new Date().toISOString()).slice(0, 10)), '">',
    '<div class="essence-input-grid"><div><label for="lot-quantity">Cantidad comprada (ml) <span>*</span></label>',
    '<input id="lot-quantity" name="quantityMl" type="number" min="0.001" step="0.001" required value="',
    escapeHtml(editing?.quantityMl ?? ""), '"></div><div><label for="lot-remaining">Saldo actual (ml) <span>*</span></label>',
    '<input id="lot-remaining" name="remainingMl" type="number" min="0" step="0.001" required value="',
    escapeHtml(editing?.remainingMl ?? ""), '"></div></div>',
    '<div class="essence-input-grid"><div><label for="lot-cost">Costo de compra <span>*</span></label>',
    '<input id="lot-cost" name="purchaseCost" type="number" min="0" step="0.01" required value="',
    escapeHtml(editing?.purchaseCost ?? ""), '"></div><div><label for="lot-currency">Moneda</label>',
    '<select id="lot-currency" name="currency"><option value="NIO" ',
    (editing?.currency ?? "NIO") === "NIO" ? "selected" : "", '>Córdobas (C$)</option><option value="USD" ',
    editing?.currency === "USD" ? "selected" : "", '>Dólares ($)</option></select></div></div>',
    '<details class="essence-optional-fields"><summary>Datos adicionales</summary>',
    '<label for="lot-supplier">Proveedor</label><input id="lot-supplier" name="supplierName" maxlength="100" value="',
    escapeHtml(editing?.supplierName ?? ""), '">',
    '<label for="lot-notes">Notas</label><textarea id="lot-notes" name="notes" rows="2" maxlength="600">',
    escapeHtml(editing?.notes ?? ""), "</textarea>",
    "</details>",
    '<div class="essence-form-actions"><button class="essence-primary" type="submit">',
    editing ? "Guardar cambios" : "＋ Registrar lote", "</button>",
    editing ? '<button type="button" class="essence-secondary" data-lot-cancel>Cancelar</button>' : "",
    "</div></form>",
    '<div class="essence-catalog-panel"><h3>Lotes registrados · ', state.lots.length, "</h3>",
    cards || '<div class="essence-empty"><strong>Sin compras registradas.</strong></div>',
    "</div></div>",
    
    "</section>"
  ];
  return parts.join("");
}

function renderResearch() {
  const options = state.essences.map((item) =>
    '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.identity.name) + "</option>"
  ).join("");
  const resultMarkup = state.results.map((item, index) => [
    '<article class="essence-research-item"><div><strong>', escapeHtml(item.title), "</strong><p>",
    escapeHtml(item.snippet || "Sin resumen disponible."), '</p><a href="', escapeHtml(item.url),
    '" target="_blank" rel="noopener noreferrer">Abrir fuente</a></div><button type="button" data-research-select="',
    index, '">Seleccionar fuente</button></article>'
  ].join("")).join("");
  const results = state.loading ? '<p role="status">Buscando fuentes gratuitas…</p>' :
    state.error ? '<p class="essence-error" role="alert">' + escapeHtml(state.error) + "</p>" :
    resultMarkup || '<p class="essence-muted">La búsqueda requiere conexión a internet.</p>';
  const chosenId = state.chosen?.essenceId ?? state.essences[0]?.id ?? "";
  const targetOptions = state.essences.map((item) =>
    '<option value="' + escapeHtml(item.id) + '" ' + (item.id === chosenId ? "selected" : "") + ">" +
    escapeHtml(item.identity.name) + "</option>"
  ).join("");
  const sourceName = state.chosen?.title ?? "";
  const sourceUrl = state.chosen?.url ?? "";
  return [
    '<section class="essence-research-section"><div class="essence-section-heading"><div>',
    '<p class="eyebrow">FUENTES Y PROCEDENCIA</p><h2>Investigación de esencias</h2>',
    "<p>Consultá fuentes públicas y elegí manualmente qué registrar.</p></div>",
    '<p class="essence-research-notice">La búsqueda consulta Wikipedia sin clave ni costo. Es una fuente informativa, no una ficha IFRA ni un certificado de proveedor o de seguridad. Los resultados no modifican notas automáticamente.</p>',
    '<div class="essence-research-workspace"><form id="essence-research-form" class="essence-form-panel">',
    '<label for="research-essence">Esencia</label><select name="essenceId" id="research-essence" required>',
    options, "</select>", '<label for="research-query">Búsqueda</label><input name="query" id="research-query" maxlength="180" required value="',
    escapeHtml(state.query), '" placeholder="Esencia, proveedor o perfume">',
    '<div class="essence-form-actions"><button class="essence-primary" type="submit">Buscar fuentes gratuitas</button></div></form>',
    '<div class="essence-catalog-panel"><h3>Resultados encontrados</h3>', results, "</div></div>",
    '<form id="essence-provenance-form" class="essence-form-panel"><h3>Actualizar procedencia manualmente</h3>',
    '<label for="prov-essence">Esencia</label><select name="essenceId" id="prov-essence" required>', targetOptions, "</select>",
    '<label for="prov-type">Tipo de fuente</label><select name="sourceType" id="prov-type">',
    '<option value="research">Investigación gratuita</option><option value="supplier">Proveedor</option><option value="manual">Registro manual</option></select>',
    '<label for="prov-name">Nombre de fuente</label><input name="sourceName" id="prov-name" maxlength="120" required value="',
    escapeHtml(sourceName), '">',
    '<label for="prov-url">URL</label><input name="sourceUrl" id="prov-url" type="url" maxlength="500" required value="',
    escapeHtml(sourceUrl), '" placeholder="https://…">',
    '<label for="prov-status">Estado</label><select name="status" id="prov-status">',
    '<option value="pending">Pendiente</option><option value="researched">Revisada manualmente</option>',
    '<option value="supplier-verified">Verificada por proveedor</option></select>',
    '<div class="essence-form-actions"><button class="essence-primary" type="submit">Guardar procedencia</button></div></form></section>'
  ].join("");
}

function renderWorkflowItem(key, title, hint, markup) {
  return '<details class="essence-workflow-item" data-essence-accordion="' + key + '">' +
    '<summary><span><strong>' + title + '</strong><small>' + hint + '</small></span></summary>' +
    '<div class="essence-workflow-item-content">' + markup + '</div></details>';
}

function renderWorkflowCategory(key, title, hint, content) {
  return '<details class="essence-workflow-category" data-essence-accordion="' + key + '">' +
    '<summary><span><strong>' + title + '</strong><small>' + hint + '</small></span><span class="essence-accordion-count">2 áreas</span></summary>' +
    '<div class="essence-workflow-category-content">' + content + '</div></details>';
}

function paint() {
  const host = mountedRoot?.querySelector("#essence-operations");
  if (!host) return;
  const openKeys = new Set([...host.querySelectorAll("details[data-essence-accordion][open]")]
    .map(item => item.dataset.essenceAccordion));
  const content = state.essences.length
    ? renderWorkflowItem("purchases", "Compras y lotes", "Registrar compras y consultar saldos", renderLots()) +
      renderWorkflowItem("research", "Investigación y procedencia", "Buscar fuentes y guardar referencias", renderResearch())
    : '<p class="essence-workflow-empty">Registrá una esencia para habilitar compras, lotes e investigación.</p>';
  host.innerHTML = renderWorkflowCategory("materials", "Materias primas", "Compras, lotes e investigación", content);
  for (const item of host.querySelectorAll("details[data-essence-accordion]")) {
    item.open = openKeys.has(item.dataset.essenceAccordion);
  }
}

async function attach(root) {
  if (!root || root === mountedRoot) return;
  mountedRoot = root;
  root.insertAdjacentHTML("beforeend", '<div id="essence-operations"></div>');
  if (loadingRecords) return;
  loadingRecords = true;
  try { await loadRecords(); }
  catch (error) {
    const host = mountedRoot?.querySelector("#essence-operations");
    if (host) host.textContent = error instanceof Error ? error.message : "No se pudo cargar compras e investigación.";
  } finally { loadingRecords = false; }
}

app.addEventListener("submit", async (event) => {
  if (event.target.id === "essence-lot-form") {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    const data = new FormData(event.target);
    const existing = state.lots.find((lot) => lot.id === state.editingLot) ?? null;
    try {
      const lot = createEssenceLot({
        essenceId: data.get("essenceId"), lotCode: data.get("lotCode"), purchasedAt: data.get("purchasedAt"),
        quantityMl: Number(data.get("quantityMl")), remainingMl: Number(data.get("remainingMl")),
        purchaseCost: Number(data.get("purchaseCost")), currency: data.get("currency"),
        supplierName: data.get("supplierName"), notes: data.get("notes")
      }, { existing });
      await repository.putLot(lot);
      state.editingLot = null;
      await loadRecords();
    } catch (error) { window.alert(error instanceof Error ? error.message : "No se pudo guardar el lote."); }
  } else if (event.target.id === "essence-research-form") {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    const data = new FormData(event.target);
    const essence = state.essences.find((item) => item.id === data.get("essenceId"));
    state.query = String(data.get("query") ?? "").trim();
    if (!essence) return;
    state.loading = true;
    state.error = "";
    paint();
    try {
      const response = await searchFreeEssenceSources(state.query, { limit: 5 });
      state.results = response.results;
      state.chosen = { essenceId: essence.id, status: "pending" };
    } catch (error) {
      state.results = [];
      state.error = error instanceof Error ? error.message : "La búsqueda gratuita falló.";
    } finally { state.loading = false; paint(); }
  } else if (event.target.id === "essence-provenance-form") {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    const data = new FormData(event.target);
    try {
      const existing = await repository.get(String(data.get("essenceId")));
      if (!existing) throw new Error("La esencia seleccionada ya no existe.");
      const status = String(data.get("status"));
      const sourceType = String(data.get("sourceType"));
      if (status === "supplier-verified" && sourceType !== "supplier") {
        throw new Error("Solo una fuente de proveedor puede marcarse como verificada por proveedor.");
      }
      const updated = validateEssenceProfile({
        ...existing,
        provenance: {
          status, sourceType, sourceName: data.get("sourceName"), sourceUrl: data.get("sourceUrl"),
          verifiedAt: status === "pending" ? null : new Date().toISOString()
        },
        updatedAt: new Date().toISOString()
      });
      await repository.put(updated);
      state.chosen = null;
      await loadRecords();
      window.alert("Procedencia guardada. Revisá manualmente las notas y los demás datos del perfil.");
    } catch (error) { window.alert(error instanceof Error ? error.message : "No se pudo guardar la procedencia."); }
  }
});

app.addEventListener("click", async (event) => {
  const edit = event.target.closest("[data-lot-edit]");
  if (edit) { state.editingLot = edit.dataset.lotEdit; paint(); return; }
  if (event.target.closest("[data-lot-cancel]")) { state.editingLot = null; paint(); return; }
  const remove = event.target.closest("[data-lot-remove]");
  if (remove) {
    const lot = state.lots.find((item) => item.id === remove.dataset.lotRemove);
    if (!lot || !window.confirm("¿Eliminar este lote?")) return;
    try { await repository.removeLot(lot.id); state.editingLot = null; await loadRecords(); }
    catch (error) { window.alert(error instanceof Error ? error.message : "No se pudo eliminar el lote."); }
    return;
  }
  const select = event.target.closest("[data-research-select]");
  if (select) {
    const item = state.results[Number(select.dataset.researchSelect)];
    const form = app.querySelector("#essence-research-form");
    const data = form ? new FormData(form) : null;
    if (item && data) {
      state.chosen = { essenceId: String(data.get("essenceId")), title: item.title, url: item.url, status: "pending" };
      paint();
      app.querySelector("#prov-name")?.focus();
    }
  }
});

const observer = new MutationObserver(() => {
  const root = app.querySelector("#essence-root");
  if (root && root !== mountedRoot) void attach(root);
  if (!root) mountedRoot = null;
});
observer.observe(app, { childList: true, subtree: true });
if (app.querySelector("#essence-root")) void attach(app.querySelector("#essence-root"));
