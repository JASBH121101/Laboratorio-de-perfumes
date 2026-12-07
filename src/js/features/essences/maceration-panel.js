const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));
const dateLabel = value => value ? new Date(value).toLocaleDateString("es-NI", {
  day: "numeric", month: "short", year: "numeric"
}) : "Sin fecha";
const elapsed = (start, now = new Date()) => Math.max(0, Math.floor((now.getTime() - Date.parse(start)) / 86400000));
const statusLabel = status => ({
  resting: "En reposo",
  evaluating: "En evaluación",
  "needs-more-time": "Tiempo ampliado",
  approved: "Aprobado sensorialmente"
}[status] || status);
const intensityLabel = value => ({
  soft: "Suave", medium: "Media", intense: "Intensa", unknown: "No especificada"
}[value] || value);
const confidenceLabel = value => ({ low: "Inicial / baja", medium: "Media", high: "Alta por historial" }[value] || value);
const field = (label, name, value) => '<label>' + label + '<input name="' + name + '" value="' + escapeHtml(value) + '" required></label>';

function renderUntracked(production) {
  return '<article class="essence-maceration-card essence-maceration-start-card"><div class="essence-production-head"><div><span class="essence-kicker">FABRICACIÓN SIN SEGUIMIENTO</span><h3>' + escapeHtml(production.productName) + '</h3><p>' + escapeHtml(production.batchCode) + ' · ' + dateLabel(production.executedAt) + ' · ' + production.concentrationPercent + '%</p></div><span class="essence-status">Pendiente</span></div><form data-maceration-start data-production-id="' + escapeHtml(production.id) + '"><div class="essence-maceration-form-grid"><label>Intensidad percibida<select name="intensity" required><option value="unknown">No especificada</option><option value="soft">Suave</option><option value="medium" selected>Media</option><option value="intense">Intensa</option></select></label><label>Unidades elaboradas <small>Opcional</small><input name="unitsProduced" type="number" min="0" max="1000000" step="1" value="0"></label></div><p class="essence-storage-note">Se creará un seguimiento independiente para esta fabricación. El volumen real y el código del lote se tomarán de su orden ejecutada.</p><button class="essence-primary" type="submit">Iniciar control de maceración</button></form></article>';
}

function renderRecord(record, now) {
  const days = elapsed(record.startDate, now);
  const next = record.evaluations.length ? "Evaluaciones: " + record.evaluations.length : "Primera revisión sugerida al día " + record.recommendation.firstCheckDays;
  const reasonList = record.recommendation.reasons.map(reason => "<li>" + escapeHtml(reason) + "</li>").join("");
  const evaluations = record.evaluations.length
    ? '<div class="essence-maceration-history"><h4>Historial sensorial</h4>' + record.evaluations.slice().reverse().map(item =>
      '<article><div><strong>' + dateLabel(item.evaluatedAt) + ' · Día ' + item.elapsedDays + '</strong><small>' +
      ({ continue: "Continuar reposo", "needs-more-time": "Requiere más tiempo", approved: "Aprobado" }[item.decision]) +
      '</small></div><p>' + escapeHtml(item.notes) + '</p>' +
      (item.sensoryChanges ? '<small>Cambios: ' + escapeHtml(item.sensoryChanges) + '</small>' : "") +
      (item.nextReviewDays > 0 ? '<small>Próxima revisión programada en ' + item.nextReviewDays + ' días</small>' : "") + '</article>'
    ).join("") + '</div>'
    : '<p class="essence-storage-note">Todavía no hay evaluaciones sensoriales registradas.</p>';
  const extensionHistory = record.extensions.length
    ? '<div class="essence-maceration-history"><h4>Extensiones registradas</h4>' + record.extensions.slice().reverse().map(item =>
      '<article><div><strong>+' + item.addedDays + ' días · ' + dateLabel(item.at) + '</strong><small>Nuevo máximo: ' + item.newMaximumDays + ' días</small></div><p>' + escapeHtml(item.reason) + '</p></article>'
    ).join("") + '</div>' : "";
  const evaluationForm = record.status === "approved" ? '<p class="essence-maceration-approved">Aprobación sensorial registrada el ' + dateLabel(record.approvedAt) + '. El tiempo transcurrido por sí solo nunca genera esta aprobación.</p>' :
    '<form data-maceration-evaluation data-maceration-id="' + escapeHtml(record.id) + '"><h4>Registrar evaluación sensorial</h4><label>Resultado de la evaluación<select name="decision" required><option value="continue">Continuar reposo y reevaluar</option><option value="needs-more-time">Requiere más tiempo</option><option value="approved">Aprobar tras evaluación humana</option></select></label><label>Cambios percibidos <small>Opcional</small><input name="sensoryChanges" maxlength="600" placeholder="Ej. integración, aspereza, notas predominantes"></label><label>Observaciones sensoriales <span>*</span><textarea name="notes" rows="3" maxlength="1200" required placeholder="Registrá aroma, equilibrio, evolución y motivo de la decisión"></textarea></label><label>Programar próxima revisión (días)<input type="number" name="nextReviewDays" min="1" max="60" step="1" value="7" required></label><p class="essence-storage-note">Este intervalo programa el siguiente control; no representa un tiempo garantizado de maduración.</p><button class="essence-primary" type="submit">Guardar evaluación</button></form>';
  const extensionForm = record.status === "approved" ? "" :
    '<form data-maceration-extension data-maceration-id="' + escapeHtml(record.id) + '"><h4>Ampliar ventana de evaluación</h4><div class="essence-maceration-form-grid"><label>Días adicionales<input type="number" name="addedDays" min="1" max="60" step="1" value="7" required></label><label>Motivo<input name="reason" maxlength="600" required placeholder="Ej. perfil todavía áspero o desbalanceado"></label></div><button class="essence-secondary" type="submit">Registrar extensión</button></form>';
  return '<article class="essence-maceration-card"><div class="essence-production-head"><div><span class="essence-kicker">LOTE DE MACERACIÓN · ' + escapeHtml(record.batchCode) + '</span><h3>' + escapeHtml(record.productName) + '</h3><p>' + escapeHtml(record.formulaName) + ' · ' + record.concentrationPercent + '% · ' + record.actualOutputMl + ' ml reales</p></div><span class="essence-status">' + statusLabel(record.status) + '</span></div>' +
    '<div class="essence-maceration-metrics"><div><small>Inicio</small><strong>' + dateLabel(record.startDate) + '</strong></div><div><small>Tiempo transcurrido</small><strong>' + days + ' días</strong></div><div><small>Ventana sugerida</small><strong>' + record.recommendation.minimumDays + '–' + record.recommendation.maximumDays + ' días</strong></div><div><small>Próxima revisión</small><strong>' + dateLabel(record.nextEvaluationAt) + '</strong></div></div>' +
    '<p class="essence-storage-note">' + next + ' · Intensidad: ' + intensityLabel(record.intensity) + ' · Complejidad: ' + record.complexity + ' · Unidades: ' + record.unitsProduced + '</p>' +
    '<div class="essence-maceration-recommendation"><strong>Asesor de maceración · Confianza ' + confidenceLabel(record.recommendation.confidence) + '</strong><ul>' + reasonList + '</ul></div>' +
    evaluations + extensionHistory + evaluationForm + extensionForm + '</article>';
}

export function renderMacerationPanel({ productions = [], macerations = [], error = "", now = new Date() } = {}) {
  const linked = new Set(macerations.map(item => item.productionId));
  const untracked = productions.filter(item => item.status === "executed" && !linked.has(item.id));
  const items = macerations.slice().sort((a, b) => Date.parse(b.startDate) - Date.parse(a.startDate));
  return '<section class="essence-operations-section essence-production-section essence-maceration-section"><div class="essence-section-heading"><div><p class="eyebrow">FASE NUEVA · MACERACIÓN · BLOQUES 1–6</p><h2>Asesor y control de maceración por lote</h2><p>Cada fabricación ejecutada conserva su propio calendario, recomendación y evaluaciones, aunque se repita la misma fórmula.</p></div><span class="essence-step">' + items.length + ' lotes</span></div>' +
    (error ? '<p class="essence-error" role="alert">' + escapeHtml(error) + '</p>' : "") +
    '<p class="essence-research-notice">La recomendación es una ventana inicial para programar pruebas, no un tiempo químicamente garantizado. La concentración, el perfil olfativo, la intensidad, la complejidad y el historial disponible orientan la evaluación. Solo una evaluación sensorial humana puede aprobar el lote; respetá siempre las fichas técnicas, SDS, IFRA y datos de estabilidad aplicables.</p>' +
    (untracked.length ? '<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">FABRICACIONES ANTERIORES</p><h3>Iniciar seguimiento pendiente</h3></div><span class="essence-step">' + untracked.length + '</span></div><div class="essence-production-list">' + untracked.map(renderUntracked).join("") + '</div>' : "") +
    '<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">TRAZABILIDAD POR LOTE</p><h3>Seguimientos registrados</h3></div><span class="essence-step">' + items.length + '</span></div>' +
    (items.length ? '<div class="essence-production-list">' + items.map(item => renderRecord(item, now)).join("") + '</div>' : '<div class="essence-empty"><strong>Sin lotes en maceración.</strong><p>Al ejecutar una fabricación, el laboratorio crea automáticamente su registro. Cada nueva orden obtiene un seguimiento independiente.</p></div>') +
    '</section>';
}
