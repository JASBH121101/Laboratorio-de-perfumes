\
const esc = (value = "") => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const AUDIENCE_LABELS = Object.freeze({ men: "Hombre", women: "Mujer", unisex: "Unisex", unspecified: "Sin definir" });
const terms = (items = []) => Array.isArray(items) ? items.join(", ") : "";
const normalizeSearch = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es").trim();

function renderTerms(items) {
  return items?.length ? items.map((item) => '<span class="essence-tag">' + esc(item) + "</span>").join("") : '<span class="essence-muted">Sin registrar</span>';
}
export function renderEssenceCatalogResults(state = {}) {
  const query = normalizeSearch(state.query);
  const records = (state.essences ?? []).filter((record) => {
    const haystack = [
      record.identity.name, record.identity.supplierName, record.identity.referencePerfume,
      record.identity.audience, record.olfactory.family, ...(record.olfactory.accords ?? []),
      ...(record.olfactory.subfamilies ?? [])
    ].join(" ");
    return !query || normalizeSearch(haystack).includes(query);
  });
  const cards = records.map((record) => `
    <article class="essence-card">
      <div class="essence-card-head"><div>
        <span class="essence-kicker">${esc(AUDIENCE_LABELS[record.identity.audience] ?? "Sin definir")} · PERFIL BÁSICO</span>
        <h3>${esc(record.identity.name)}</h3>
        <p>${esc(record.identity.supplierName || "Proveedor pendiente")}${record.identity.referencePerfume ? " · Inspiración: " + esc(record.identity.referencePerfume) : ""}</p>
      </div><span class="essence-status">Pendiente de investigación</span></div>
      <div class="essence-card-facts">
        <div><small>Familia olfativa</small><strong>${esc(record.olfactory.family || "Pendiente")}</strong></div>
        <div><small>Acordes declarados</small><div class="essence-tags">${renderTerms(record.olfactory.accords)}</div></div>
      </div>
      <div class="essence-card-notes">
        <div><small>Salida</small><span>${renderTerms(record.olfactory.notes.top)}</span></div>
        <div><small>Corazón</small><span>${renderTerms(record.olfactory.notes.heart)}</span></div>
        <div><small>Fondo</small><span>${renderTerms(record.olfactory.notes.base)}</span></div>
      </div>
      ${record.olfactory.description ? '<p class="essence-description">' + esc(record.olfactory.description) + "</p>" : ""}
      <div class="essence-card-actions">
        <button type="button" data-edit-essence="${esc(record.id)}">Editar perfil</button>
        <button type="button" class="essence-delete" data-delete-essence="${esc(record.id)}">Eliminar</button>
      </div>
    </article>
  `).join("");
  const empty = state.essences?.length
    ? '<div class="essence-empty"><strong>No hay coincidencias.</strong><p>Probá con otro nombre, proveedor o acorde.</p></div>'
    : '<div class="essence-empty"><strong>Tu catálogo aún está vacío.</strong><p>Registrá tu primera esencia. Los datos se guardan en este dispositivo y podrás completar su investigación en los siguientes bloques.</p></div>';
  return '<div class="essence-results-meta"><span>' + records.length + (records.length === 1 ? " esencia" : " esencias") + '</span><span>Datos locales · sin cuenta</span></div><div class="essence-list">' + (cards || empty) + "</div>";
}

export function renderEssenceView(state = {}) {
  const editing = (state.essences ?? []).find((record) => record.id === state.editingId) ?? null;
  const profile = editing?.olfactory ?? {};
  const identity = editing?.identity ?? {};
  const notes = profile.notes ?? {};
  return `
    <div id="essence-root">
      <section class="page-intro essence-page-intro">
        <p class="eyebrow">JB PERFUME LAB · BLOQUES 01–02</p>
        <h1>Catálogo de <em>esencias</em></h1>
        <p>Registrá cada esencia que adquirís y mantené separado el perfil olfativo de sus futuras compras y lotes.</p>
      </section>
      <div class="essence-boundary-note"><strong>Registro inicial, no una ficha técnica certificada.</strong>
        <span>Las notas y familias se guardan como datos declarados. La investigación, documentos del proveedor, límites técnicos, cantidades y lotes se incorporarán en bloques posteriores.</span>
      </div>
      ${state.error ? '<p class="essence-error" role="alert">' + esc(state.error) + "</p>" : ""}
      <div class="essence-workspace">
        <section class="essence-form-panel">
          <div class="essence-panel-heading"><div><p class="eyebrow">${editing ? "EDITAR REGISTRO" : "NUEVA MATERIA PRIMA"}</p>
            <h2>${editing ? "Actualizar esencia" : "Registrar esencia"}</h2></div><span class="essence-step">02 / 14</span></div>
          <form id="essence-form">
            <label for="essence-name">Nombre de la esencia <span>*</span></label>
            <input id="essence-name" name="name" type="text" maxlength="90" required value="${esc(identity.name)}" placeholder="Ej. Santal 33">
            <label for="essence-supplier">Proveedor</label>
            <input id="essence-supplier" name="supplierName" type="text" maxlength="100" value="${esc(identity.supplierName)}" placeholder="Nombre del proveedor">
            <label for="essence-reference">Perfume de referencia / inspiración</label>
            <input id="essence-reference" name="referencePerfume" type="text" maxlength="120" value="${esc(identity.referencePerfume)}" placeholder="Ej. Le Labo Santal 33">
            <label for="essence-audience">Público objetivo</label>
            <select id="essence-audience" name="audience">
              ${Object.entries(AUDIENCE_LABELS).map(([value, label]) => '<option value="' + value + '" ' + ((identity.audience ?? "unspecified") === value ? "selected" : "") + ">" + label + "</option>").join("")}
            </select>
            <div class="essence-form-divider"><span>PERFIL OLFATIVO DECLARADO</span><small>Podés completar estos datos ahora o dejarlos pendientes.</small></div>
            <label for="essence-family">Familia olfativa</label>
            <input id="essence-family" name="family" type="text" maxlength="80" value="${esc(profile.family)}" placeholder="Ej. Amaderada, oriental, cítrica">
            <label for="essence-subfamilies">Subfamilias <small>Separadas por coma</small></label>
            <input id="essence-subfamilies" name="subfamilies" type="text" value="${esc(terms(profile.subfamilies))}" placeholder="Amaderada, especiada">
            <label for="essence-accords">Acordes principales <small>Separados por coma</small></label>
            <input id="essence-accords" name="accords" type="text" value="${esc(terms(profile.accords))}" placeholder="Amaderado, cremoso, cálido">
            <label for="essence-top">Notas de salida <small>Separadas por coma</small></label>
            <textarea id="essence-top" name="topNotes" rows="2" placeholder="Notas de salida">${esc(terms(notes.top))}</textarea>
            <label for="essence-heart">Notas de corazón <small>Separadas por coma</small></label>
            <textarea id="essence-heart" name="heartNotes" rows="2" placeholder="Notas de corazón">${esc(terms(notes.heart))}</textarea>
            <label for="essence-base">Notas de fondo <small>Separadas por coma</small></label>
            <textarea id="essence-base" name="baseNotes" rows="2" placeholder="Notas de fondo">${esc(terms(notes.base))}</textarea>
            <label for="essence-description">Descripción / observaciones</label>
            <textarea id="essence-description" name="description" rows="3" maxlength="1200" placeholder="Anotá la información del proveedor o tus observaciones, sin mezclar datos no confirmados.">${esc(profile.description)}</textarea>
            <div class="essence-form-actions"><button class="essence-primary" type="submit">${editing ? "Guardar cambios" : "＋ Guardar esencia"}</button>
              ${editing ? '<button class="essence-secondary" type="button" data-cancel-essence>Cancelar</button>' : ""}</div>
          </form>
        </section>
        <section class="essence-catalog-panel">
          <div class="essence-panel-heading"><div><p class="eyebrow">BIBLIOTECA PERSONAL</p><h2>Mis esencias</h2></div>
            <button class="essence-new-button" type="button" data-new-essence>＋ Nueva</button></div>
          <label class="essence-search-label" for="essence-search">Buscar por nombre, proveedor, perfume o acorde</label>
          <input id="essence-search" type="search" value="${esc(state.query ?? "")}" placeholder="Buscar esencia…" autocomplete="off">
          <div id="essence-catalog-results">${renderEssenceCatalogResults(state)}</div>
          <p class="essence-storage-note">Almacenamiento: ${esc(state.storageMode ?? "local")}. El catálogo no se sincroniza ni se envía a servicios externos. Exportación y respaldo se habilitarán en otro bloque.</p>
        </section>
      </div>
    </div>
  `;
}
