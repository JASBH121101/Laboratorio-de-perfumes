import { createEssenceRepository } from "./repository.js";
import { createEssenceDocument } from "./evidence-model.js";
import { createEssenceFormula, calculateEssenceFormula } from "./formula-model.js";
import { createEssenceProductionPlan } from "./production-model.js";
import { createFinishedStockBatch, recordFinishedStockMovement } from "./finished-stock-model.js";
import { createProductionCostSheet, calculateProductionCostSheet } from "./production-cost-model.js";
import { createInventoryStocktake, buildInventoryReport, toInventoryCsv } from "./inventory-model.js";
import { createEssenceBackup, parseEssenceBackup } from "./backup.js";
import { auditEssenceLab } from "./audit.js";
import { createMacerationBatch, evaluateMacerationBatch, extendMacerationBatch } from "./maceration-model.js";
import { renderMacerationPanel } from "./maceration-panel.js";

const app = document.querySelector("#app");
const repo = createEssenceRepository();
const state = { essences: [], lots: [], documents: [], formulas: [], productions: [], finishedStock: [], costSheets: [], stocktakes: [], macerations: [], macerationError: "", storageMode: "IndexedDB", docError: "", formulaError: "", productionError: "", finishedStockError: "", stockMovementError: "", costError: "", stocktakeError: "", backupError: "", backupBusy: false, finishedRowsByProduction: {}, editingFormulaId: null, rows: [] };
let root = null;
let busy = false;

const labels = {
  "technical-sheet": "Ficha técnica", sds: "SDS / Hoja de seguridad", ifra: "Documento IFRA",
  certificate: "Certificado", "purchase-proof": "Comprobante de compra", other: "Otro documento"
};
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const num = (v) => new Intl.NumberFormat("es-NI", { maximumFractionDigits: 3 }).format(Number(v) || 0);
const cash = (v,c) => (c === "NIO" ? "C$" : "$") + new Intl.NumberFormat("es-NI",{minimumFractionDigits:2,maximumFractionDigits:4}).format(Number(v)||0);
const today = () => new Date().toISOString().slice(0,10);
const dateText = (v) => v ? new Date(v + "T00:00:00Z").toLocaleDateString("es-NI",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}) : "Sin fecha";

function buildMacerationForProduction(production, intensity, unitsProduced) {
  const families = [...new Set(production.components.map(component =>
    state.essences.find(essence => essence.id === component.essenceId)?.olfactory.family || ""
  ).filter(Boolean))];
  const componentCount = production.components.length;
  const complexity = componentCount <= 2 ? "simple" : componentCount <= 5 ? "moderate" : "complex";
  const history = state.macerations.filter(item => item.status === "approved" &&
    (item.formulaId === production.formulaId ||
      item.productName.toLocaleLowerCase("es") === production.productName.toLocaleLowerCase("es")));
  return createMacerationBatch(production, { families, intensity, complexity, unitsProduced }, history, { now: production.executedAt });
}



async function load() {
  const [essences,lots,documents,formulas,productions,finishedStock,costSheets,stocktakes,macerations] = await Promise.all([repo.list(),repo.listLots(),repo.listDocuments(),repo.listFormulas(),repo.listProductionPlans(),repo.listFinishedStock(),repo.listCostSheets(),repo.listInventoryStocktakes(),repo.listMacerationBatches()]);
  Object.assign(state,{essences,lots,documents,formulas,productions,finishedStock,costSheets,stocktakes,macerations,storageMode:repo.getStorageMode()});
  paint();
}
function renderDocuments() {
  if (!state.documents.length) return '<div class="essence-empty"><strong>Sin documentos todavía.</strong><p>Guardá fichas técnicas, SDS, documentos IFRA, certificados o comprobantes.</p></div>';
  return '<div class="essence-document-list">' + state.documents.map(d => {
    const essence = state.essences.find(x=>x.id===d.essenceId);
    const lot = d.lotId ? state.lots.find(x=>x.id===d.lotId) : null;
    const expiry = d.expiryDate ? (d.expiryDate < today() ? "Vencido según fecha registrada" : "Vence " + dateText(d.expiryDate)) : "Sin vencimiento";
    return `<article class="essence-document-card">
      <div class="essence-document-heading"><div><span class="essence-kicker">${esc(labels[d.kind]||"Documento")}</span><h3>${esc(d.title)}</h3><p>${esc(essence?.identity.name||"Esencia")} · ${esc(lot?.lotCode|| (d.lotId ? "Lote" : "Perfil general"))}</p></div><span class="essence-status">${d.status==="reviewed"?"Revisión manual":"Pendiente"}</span></div>
      <div class="essence-document-meta"><span>Emisor: ${esc(d.issuer||"No indicado")}</span><span>Ref.: ${esc(d.referenceCode||"No indicada")}</span><span>Emisión: ${esc(dateText(d.issueDate))}</span><span>${esc(expiry)}</span></div>
      ${d.fileName ? '<p class="essence-document-file">'+esc(d.fileName)+' · '+num(d.fileSize/1024)+' KB</p>' : ""}
      ${d.notes ? '<p class="essence-description">'+esc(d.notes)+'</p>' : ""}
      <div class="essence-card-actions">${d.hasAttachment?'<button type="button" data-doc-download="'+esc(d.id)+'">Descargar adjunto</button>':""}
      ${d.sourceUrl?'<a class="essence-document-link" href="'+esc(d.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Abrir origen</a>':""}
      <button type="button" class="essence-delete" data-doc-remove="${esc(d.id)}">Eliminar</button></div></article>`;
  }).join("") + "</div>";
}
function renderBlock05() {
  if (!state.essences.length) return '<section class="essence-operations-section"><p class="eyebrow">BLOQUE 05</p><h2>Archivo técnico y evidencias</h2><p>Primero registrá una esencia en el catálogo.</p></section>';
  const essenceOptions = state.essences.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.identity.name)+'</option>').join("");
  const lots = state.lots.filter(l=>l.essenceId===state.essences[0].id);
  const lotOptions = lots.map(l=>'<option value="'+esc(l.id)+'">'+esc(l.lotCode||l.id)+' · '+num(l.remainingMl)+' ml</option>').join("");
  const fileMode = state.storageMode==="IndexedDB" ? "Los adjuntos se guardan en IndexedDB local; no se suben a un servidor." : "El navegador usa localStorage: se admiten enlaces, pero los adjuntos requieren IndexedDB.";
  return `<section class="essence-operations-section essence-evidence-section">
    <div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 05 · DOCUMENTACIÓN TÉCNICA</p><h2>Archivo de documentos y evidencias</h2><p>Vinculá fuentes al perfil general o a un lote concreto.</p></div><span class="essence-step">05 / 14</span></div>
    <p class="essence-research-notice">Guardar o revisar un documento no certifica su autenticidad ni garantiza seguridad, conformidad IFRA o dosificación. Verificá su vigencia con el emisor.</p>
    <div class="essence-evidence-workspace">
      <form id="essence-document-form" class="essence-form-panel"><h3>Registrar documento</h3>
        <label for="doc-essence">Esencia <span>*</span></label><select id="doc-essence" name="essenceId" required>${essenceOptions}</select>
        <label for="doc-lot">Lote asociado <small>Opcional</small></label><select id="doc-lot" name="lotId"><option value="">Perfil general / sin lote</option>${lotOptions}</select>
        <label for="doc-kind">Tipo de documento</label><select id="doc-kind" name="kind">${Object.entries(labels).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join("")}</select>
        <label for="doc-title">Título / nombre <span>*</span></label><input id="doc-title" name="title" maxlength="140" required placeholder="Ej. Ficha técnica de la esencia">
        <label for="doc-issuer">Emisor / proveedor</label><input id="doc-issuer" name="issuer" maxlength="120">
        <label for="doc-reference">Número o referencia</label><input id="doc-reference" name="referenceCode" maxlength="80">
        <div class="essence-input-grid"><div><label for="doc-issued">Fecha de emisión</label><input id="doc-issued" name="issueDate" type="date"></div><div><label for="doc-expiry">Fecha de vencimiento</label><input id="doc-expiry" name="expiryDate" type="date"></div></div>
        <label for="doc-file">Adjuntar archivo <small>PDF, JPG, PNG o WEBP · máximo 8 MB</small></label><input id="doc-file" name="attachment" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp">
        <label for="doc-url">O URL de origen</label><input id="doc-url" name="sourceUrl" type="url" maxlength="500" placeholder="https://…">
        <label for="doc-status">Estado de revisión local</label><select id="doc-status" name="status"><option value="pending">Pendiente</option><option value="reviewed">Revisado manualmente</option></select>
        <label for="doc-notes">Observaciones</label><textarea id="doc-notes" name="notes" maxlength="700" rows="2"></textarea>
        ${state.docError?'<p class="essence-error" role="alert">'+esc(state.docError)+'</p>':""}
        <div class="essence-form-actions"><button class="essence-primary" type="submit">Guardar documento</button></div>
        <p class="essence-storage-note">${esc(fileMode)}</p>
      </form>
      <div class="essence-catalog-panel"><div class="essence-panel-heading"><div><p class="eyebrow">BIBLIOTECA LOCAL</p><h3>Documentos registrados</h3></div><span class="essence-step">${state.documents.length}</span></div>${renderDocuments()}</div>
    </div></section>`;
}
function renderRows() {
  return state.rows.map((row,i)=>{
    const options=state.lots.map(l=>{
      const e=state.essences.find(x=>x.id===l.essenceId);
      return '<option value="'+esc(l.id)+'" '+(row.lotId===l.id?"selected":"")+'>'+esc((e?.identity.name||"Esencia")+" · "+(l.lotCode||l.id)+" · "+num(l.remainingMl)+" ml")+"</option>";
    }).join("");
    return `<div class="essence-formula-row" data-formula-row="${i}">
      <div><label for="formula-lot-${i}">Materia prima / lote</label><select id="formula-lot-${i}" name="lotId" required>${options}</select></div>
      <div><label for="formula-share-${i}">Parte del concentrado (%)</label><input id="formula-share-${i}" name="concentrateSharePercent" type="number" min="0.0001" max="100" step="0.0001" value="${esc(row.concentrateSharePercent)}" required></div>
      <button class="essence-secondary" type="button" data-row-remove="${i}">Quitar</button></div>`;
  }).join("");
}
function makeFormulaFromForm(form) {
  const data=new FormData(form),lotIds=data.getAll("lotId").map(String),shares=data.getAll("concentrateSharePercent").map(Number);
  const components=lotIds.map((lotId,i)=>{
    const lot=state.lots.find(x=>x.id===lotId);
    if(!lot) throw new Error("Seleccioná un lote válido para cada materia prima.");
    return {essenceId:lot.essenceId,lotId,concentrateSharePercent:shares[i]};
  });
  const existing=state.formulas.find(x=>x.id===state.editingFormulaId)||null;
  return createEssenceFormula({name:data.get("name"),batchVolumeMl:Number(data.get("batchVolumeMl")),concentrationPercent:Number(data.get("concentrationPercent")),vehicleName:data.get("vehicleName"),components},{existing});
}
function previewMarkup(calc) {
  const totals=Object.entries(calc.currencyTotals).filter(([,v])=>v>0).map(([c,v])=>cash(v,c)).join(" · ")||"Sin costo calculable";
  const rows=calc.components.map(x=>{
    const lot=state.lots.find(l=>l.id===x.lotId),essence=state.essences.find(e=>e.id===x.essenceId);
    const status=x.stockStatus==="available"?"Disponible":x.stockStatus==="insufficient"?"Faltan "+num(x.shortageMl)+" ml":"Lote sin resolver";
    return "<tr><td>"+esc(essence?.identity.name||"Esencia")+"</td><td>"+num(x.concentrateSharePercent)+"%</td><td>"+num(x.requiredMl)+" ml</td><td>"+num(lot?.remainingMl||0)+" ml</td><td>"+esc(status)+"</td></tr>";
  }).join("");
  return `<div class="essence-formula-preview"><div class="essence-formula-summary">
    <div><small>Concentrado</small><strong>${num(calc.concentrateMl)} ml</strong></div><div><small>Vehículo restante</small><strong>${num(calc.vehicleMl)} ml</strong></div>
    <div><small>Costo estimado de materias primas</small><strong>${totals}</strong></div></div>
    <div class="essence-table-scroll"><table><thead><tr><th>Esencia</th><th>Parte</th><th>Requerido</th><th>Saldo</th><th>Estado</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${calc.stockIsSufficient?'<p class="essence-stock-ok">Las cantidades requeridas caben en los saldos consultados.</p>':'<p class="essence-error">Hay lotes insuficientes o sin resolver. Ajustá la hoja o el lote.</p>'}</div>`;
}
function updatePreview() {
  const target=root?.querySelector("#essence-formula-preview"),form=root?.querySelector("#essence-formula-form");
  if(!target||!form)return;
  try { target.innerHTML=previewMarkup(calculateEssenceFormula(makeFormulaFromForm(form),state.lots)); }
  catch(error){target.innerHTML='<p class="essence-storage-note">'+esc(error.message||"Completá los datos para calcular.")+"</p>";}
}
function renderFormulaCards() {
  if(!state.formulas.length)return '<div class="essence-empty"><strong>Sin hojas guardadas.</strong><p>Guardá un cálculo para recuperarlo después.</p></div>';
  return '<div class="essence-formula-list">'+state.formulas.map(f=>{
    const calc=calculateEssenceFormula(f,state.lots);
    const totals=Object.entries(calc.currencyTotals).filter(([,v])=>v>0).map(([c,v])=>cash(v,c)).join(" · ")||"Costo pendiente";
    return '<article class="essence-formula-card"><div><span class="essence-kicker">HOJA GUARDADA</span><h3>'+esc(f.name)+'</h3><p>'+num(f.batchVolumeMl)+' ml · '+num(f.concentrationPercent)+'% introducido · '+f.components.length+' materia(s)</p><p>Materias primas: '+esc(totals)+'</p></div><div class="essence-card-actions"><button type="button" data-formula-edit="'+esc(f.id)+'">Editar</button><button type="button" class="essence-delete" data-formula-remove="'+esc(f.id)+'">Eliminar</button></div></article>';
  }).join("")+"</div>";
}
function renderBlock06() {
  if(!state.lots.length)return '<section class="essence-operations-section"><p class="eyebrow">BLOQUE 06 · FORMULACIÓN EN ML</p><h2>Hoja de cálculo</h2><p>Primero registrá lotes en el Bloque 03.</p></section>';
  const editing=state.formulas.find(x=>x.id===state.editingFormulaId)||null;
  if(!state.rows.length)state.rows=editing?editing.components.map(x=>({lotId:x.lotId,concentrateSharePercent:x.concentrateSharePercent})):[{lotId:state.lots[0].id,concentrateSharePercent:100}];
  return `<section class="essence-operations-section essence-formula-section">
    <div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 06 · HOJA DE FORMULACIÓN</p><h2>Conversión conceptual a mililitros</h2><p>El volumen y la concentración los introducís vos; la herramienta solo calcula la aritmética.</p></div><span class="essence-step">06 / 14</span></div>
    <p class="essence-research-notice">Esta hoja es independiente de los 100 puntos creativos. Los porcentajes no se infieren de la mezcla conceptual ni representan límites de seguridad. No se descuenta inventario ni se certifica una fórmula para uso en piel.</p>
    <div class="essence-formula-workspace"><form id="essence-formula-form" class="essence-form-panel"><h3>${editing?"Editar hoja guardada":"Nuevo cálculo"}</h3>
      <label for="formula-name">Nombre <span>*</span></label><input id="formula-name" name="name" maxlength="120" required value="${esc(editing?.name||"")}" placeholder="Ej. Prueba amaderada">
      <div class="essence-input-grid"><div><label for="formula-volume">Volumen final (ml) <span>*</span></label><input id="formula-volume" name="batchVolumeMl" type="number" min="0.001" max="100000" step="0.001" value="${editing?.batchVolumeMl??100}" required></div>
      <div><label for="formula-concentration">Concentración introducida (%) <span>*</span></label><input id="formula-concentration" name="concentrationPercent" type="number" min="0.001" max="100" step="0.001" value="${editing?.concentrationPercent??20}" required></div></div>
      <label for="formula-vehicle">Vehículo / diluyente (referencia)</label><input id="formula-vehicle" name="vehicleName" maxlength="100" value="${esc(editing?.vehicleName||"")}">
      <div class="essence-form-divider"><span>DISTRIBUCIÓN DEL CONCENTRADO</span><small>Las materias primas deben sumar 100 %.</small></div>
      <div id="essence-formula-rows">${renderRows()}</div>
      <div class="essence-form-actions"><button type="button" class="essence-secondary" data-row-add>＋ Agregar materia</button><button type="submit" class="essence-primary">${editing?"Actualizar hoja":"Guardar cálculo"}</button>${editing?'<button type="button" class="essence-secondary" data-formula-cancel>Cancelar</button>':""}</div>
      ${state.formulaError?'<p class="essence-error" role="alert">'+esc(state.formulaError)+'</p>':""}
    </form><div class="essence-catalog-panel"><div class="essence-panel-heading"><div><p class="eyebrow">RESULTADO CALCULADO</p><h3>Volúmenes y costos</h3></div></div><div id="essence-formula-preview"></div>
      <p class="essence-storage-note">El costo incluye solo las materias primas, al costo por ml del lote elegido. Excluye vehículo, envase, mano de obra, mermas y otros gastos. Monedas separadas, sin conversión cambiaria.</p></div></div>
    <div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">ARCHIVO LOCAL</p><h3>Hojas guardadas</h3></div></div>${renderFormulaCards()}</section>`;
}

function renderBlock07() {
  if(!state.formulas.length)return '<section class="essence-operations-section"><p class="eyebrow">BLOQUE 07 · ORDEN DE FABRICACIÓN</p><h2>Preparar una producción</h2><p>Primero guardá una hoja de formulación en el Bloque 06.</p></section>';
  return `<section class="essence-operations-section essence-production-section">
    <div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 07 · PLANIFICACIÓN</p><h2>Orden de fabricación</h2><p>Convertí una hoja guardada en un plan trazable antes de consumir inventario.</p></div><span class="essence-step">07 / 14</span></div>
    <p class="essence-research-notice">Crear una orden no descuenta existencias. Se valida el saldo actual y se guarda una instantánea de las cantidades previstas; el descuento ocurre únicamente al registrar la ejecución en el Bloque 08.</p>
    <form id="essence-production-plan-form" class="essence-form-panel">
      <label for="production-formula">Hoja de formulación <span>*</span></label>
      <select id="production-formula" name="formulaId" required>${state.formulas.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+' · '+num(f.batchVolumeMl)+' ml</option>').join("")}</select>
      <div class="essence-input-grid"><div><label for="production-name">Nombre del producto / prueba <span>*</span></label><input id="production-name" name="productName" maxlength="120" required placeholder="Ej. Prueba amaderada"></div><div><label for="production-code">Código único de lote <span>*</span></label><input id="production-code" name="batchCode" maxlength="80" required placeholder="Ej. JB-2026-001"></div></div>
      <label for="production-notes">Observaciones</label><textarea id="production-notes" name="notes" maxlength="700" rows="2" placeholder="Condiciones registradas, operador o notas de preparación"></textarea>
      ${state.productionError?'<p class="essence-error" role="alert">'+esc(state.productionError)+'</p>':""}
      <div class="essence-form-actions"><button class="essence-primary" type="submit">＋ Guardar orden</button></div>
    </form>
    <div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">PLANES GUARDADOS</p><h3>Órdenes de fabricación</h3></div><span class="essence-step">${state.productions.length}</span></div>
    ${state.productions.length?'<div class="essence-production-list">'+state.productions.map(p=>'<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">'+(p.status==="executed"?"FABRICACIÓN EJECUTADA":"ORDEN PENDIENTE")+'</span><h3>'+esc(p.productName)+'</h3><p>'+esc(p.batchCode)+' · Fórmula: '+esc(p.formulaName)+'</p></div><span class="essence-status">'+(p.status==="executed"?"Finalizada":"Pendiente")+'</span></div><div class="essence-document-meta"><span>Plan: '+num(p.batchVolumeMl)+' ml</span><span>Concentrado previsto: '+num(p.concentrateMl)+' ml</span><span>Concentración introducida: '+num(p.concentrationPercent)+'%</span></div></article>').join("")+'</div>':'<div class="essence-empty"><strong>No hay órdenes todavía.</strong><p>Guardá la primera orden para habilitar su registro de ejecución.</p></div>'}
  </section>`;
}
function renderBlock08() {
  if(!state.productions.length)return '<section class="essence-operations-section"><p class="eyebrow">BLOQUE 08 · EJECUCIÓN Y TRAZABILIDAD</p><h2>Registro de fabricación</h2><p>Primero prepará una orden en el Bloque 07.</p></section>';
  const plans=state.productions.map(p=>{
    const components=p.components.map(c=>{
      const essence=state.essences.find(e=>e.id===c.essenceId),lot=state.lots.find(l=>l.id===c.lotId);
      if(p.status==="executed")return '<tr><td>'+esc(essence?.identity.name||"Esencia")+'</td><td>'+esc(lot?.lotCode||c.lotId)+'</td><td>'+num(c.plannedMl)+' ml</td><td>'+num(c.actualMl)+' ml</td></tr>';
      return '<div class="essence-production-consumption"><div><strong>'+esc(essence?.identity.name||"Esencia")+'</strong><small>'+esc(lot?.lotCode||c.lotId)+' · Plan '+num(c.plannedMl)+' ml · Saldo actual '+num(lot?.remainingMl??0)+' ml</small></div><input type="hidden" name="lotId" value="'+esc(c.lotId)+'"><label>Consumo real (ml)<input name="actualMl" type="number" min="0" max="100000" step="0.001" required value="'+num(c.plannedMl)+'"></label></div>';
    }).join("");
    if(p.status==="executed")return '<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">EJECUTADA · '+esc(dateText(p.executedAt.slice(0,10)))+'</span><h3>'+esc(p.productName)+' · '+esc(p.batchCode)+'</h3></div><span class="essence-status">Historial cerrado</span></div><p>Volumen planificado: '+num(p.batchVolumeMl)+' ml · Volumen real: '+num(p.actualOutputMl)+' ml</p><div class="essence-table-scroll"><table><thead><tr><th>Esencia</th><th>Lote</th><th>Planificado</th><th>Consumido</th></tr></thead><tbody>'+components+'</tbody></table></div></article>';
    return '<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">BLOQUE 08 · REGISTRAR EJECUCIÓN</span><h3>'+esc(p.productName)+' · '+esc(p.batchCode)+'</h3><p>Orden: '+num(p.batchVolumeMl)+' ml · Concentrado previsto: '+num(p.concentrateMl)+' ml</p></div><span class="essence-status">Pendiente</span></div><form data-production-execution data-production-id="'+esc(p.id)+'"><label for="production-output-'+esc(p.id)+'">Volumen real obtenido (ml)</label><input id="production-output-'+esc(p.id)+'" name="actualOutputMl" type="number" min="0.001" max="100000" step="0.001" required value="'+num(p.batchVolumeMl)+'"><div class="essence-production-consumptions">'+components+'</div><label for="production-execution-notes-'+esc(p.id)+'">Observaciones de ejecución</label><textarea id="production-execution-notes-'+esc(p.id)+'" name="notes" maxlength="700" rows="2">'+esc(p.notes)+'</textarea><div class="essence-maceration-form-grid"><label>Intensidad general para maceración<select name="macerationIntensity" required><option value="medium" selected>Media</option><option value="soft">Suave</option><option value="intense">Intensa</option><option value="unknown">No especificada</option></select></label><label>Unidades elaboradas <small>Opcional</small><input name="unitsProduced" type="number" min="0" max="1000000" step="1" value="0"></label></div><p class="essence-storage-note">El saldo se actualizará con los consumos reales y se iniciará un seguimiento independiente para esta fabricación.</p><div class="essence-form-actions"><button class="essence-primary" type="submit">Confirmar fabricación y descontar lotes</button></div></form></article>';
  }).join("");
  return `<section class="essence-operations-section essence-production-section">
    <div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 08 · EJECUCIÓN</p><h2>Consumo real e historial</h2><p>Confirmá la cantidad consumida por lote y el volumen realmente obtenido.</p></div><span class="essence-step">08 / 14</span></div>
    <p class="essence-research-notice">Al confirmar, se descuenta cada consumo real del lote correspondiente y se cierra la orden para evitar un segundo descuento. La operación de lotes e historial es transaccional en IndexedDB; el modo de respaldo local usa reversión ante error.</p>
    ${state.productionError?'<p class="essence-error" role="alert">'+esc(state.productionError)+'</p>':""}
    <div class="essence-production-list">${plans}</div>
  </section>`;
}


function renderFinishedRows(productionId){
  const rows=state.finishedRowsByProduction[productionId]??(state.finishedRowsByProduction[productionId]=[
    {sizeMl:30,units:0},{sizeMl:50,units:0},{sizeMl:100,units:0}
  ]);
  return rows.map((row,i)=>'<div class="essence-finished-row"><label>Contenido (ml)<input type="number" name="sizeMl" min="0.001" max="10000" step="0.001" required value="'+esc(row.sizeMl)+'"></label><label>Unidades envasadas<input type="number" name="units" min="0" max="1000000" step="1" required value="'+esc(row.units)+'"></label><button type="button" class="essence-secondary" data-finished-row-remove="'+i+'" data-production="'+esc(productionId)+'">Quitar</button></div>').join("");
}
function readFinishedRows(form){
  const data=new FormData(form),sizes=data.getAll("sizeMl"),units=data.getAll("units");
  return sizes.map((sizeMl,i)=>({sizeMl:Number(sizeMl),unitsProduced:Number(units[i])})).filter(row=>row.unitsProduced>0);
}
function renderFinishedStockCard(batch){
  const lines=batch.packagings.map(p=>{
    const outTypes=["sale","sample","damage","gift"],out=batch.movements.filter(m=>m.packagingId===p.id&&outTypes.includes(m.type)).reduce((s,m)=>s+m.quantity,0);
    const returned=batch.movements.filter(m=>m.packagingId===p.id&&m.type==="return").reduce((s,m)=>s+m.quantity,0);
    return '<div class="essence-finished-line"><div><strong>'+num(p.sizeMl)+' ml</strong><small>'+p.unitsAvailable+' disponibles de '+p.unitsProduced+' envasadas</small></div><form data-stock-movement data-stock-id="'+esc(batch.id)+'"><input type="hidden" name="packagingId" value="'+esc(p.id)+'"><label>Movimiento<select name="type"><option value="sale">Venta</option><option value="sample">Muestra</option><option value="gift">Regalo</option><option value="damage">Daño / pérdida</option><option value="return">Devolución</option></select></label><label>Unidades<input type="number" name="quantity" min="1" step="1" max="1000000" value="1" required></label><button type="submit">Registrar</button></form><small class="essence-finished-line-meta">Salidas: '+out+' · Devoluciones: '+returned+'</small></div>';
  }).join("");
  const history=batch.movements.length?'<div class="essence-finished-history"><strong>Últimos movimientos</strong>'+batch.movements.slice(-5).reverse().map(m=>'<p>'+esc(({sale:"Venta",sample:"Muestra",gift:"Regalo",damage:"Daño / pérdida",return:"Devolución",adjustment_in:"Ajuste de entrada",adjustment_out:"Ajuste de salida"}[m.type]||m.type))+' · '+m.quantity+' ud. · '+esc(dateText(m.movedAt.slice(0,10)))+(m.notes?' · '+esc(m.notes):"")+'</p>').join("")+'</div>':"";
  return '<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">INVENTARIO TERMINADO</span><h3>'+esc(batch.productName)+'</h3><p>'+esc(batch.batchCode)+'</p></div><span class="essence-status">Registrado</span></div><div class="essence-document-meta"><span>Producido: '+num(batch.actualOutputMl)+' ml</span><span>Envasado: '+num(batch.packagedMl)+' ml</span><span>Merma: '+num(batch.shrinkageMl)+' ml</span><span>Granel restante: '+num(batch.looseMl)+' ml</span></div><div class="essence-finished-lines">'+lines+'</div>'+history+'</article>';
}
function renderBlock09(){
  const executed=state.productions.filter(p=>p.status==="executed"&&!state.finishedStock.some(s=>s.productionId===p.id));
  const pending=executed.length?'<div class="essence-production-list">'+executed.map(p=>'<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">BLOQUE 09 · INGRESO A INVENTARIO</span><h3>'+esc(p.productName)+'</h3><p>'+esc(p.batchCode)+' · Producción '+esc(dateText(p.executedAt.slice(0,10)))+'</p></div><span class="essence-status">'+num(p.actualOutputMl)+' ml</span></div><form data-finished-stock-form data-production-id="'+esc(p.id)+'"><p class="essence-storage-note">Distribuí el volumen real entre las presentaciones que envasaste. Las filas con cero unidades se ignoran.</p><div class="essence-finished-rows">'+renderFinishedRows(p.id)+'</div><button type="button" class="essence-secondary" data-finished-row-add="'+esc(p.id)+'">＋ Agregar presentación</button><label class="essence-finished-shrinkage-label">Merma de envasado (ml)<input type="number" name="shrinkageMl" min="0" max="'+p.actualOutputMl+'" step="0.001" value="0"></label><p class="essence-storage-note">La suma de unidades × contenido más la merma no puede superar '+num(p.actualOutputMl)+' ml.</p><div class="essence-form-actions"><button type="submit" class="essence-primary">Registrar producto terminado</button></div></form></article>').join("")+'</div>':'<div class="essence-empty"><strong>No hay producciones pendientes de ingreso.</strong><p>Primero ejecutá una orden en el Bloque 08. Cada fabricación solo puede ingresar una vez al inventario.</p></div>';
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 09 · PRODUCTO TERMINADO</p><h2>Inventario de presentaciones</h2><p>Convertí una fabricación ejecutada en unidades envasadas y saldo a granel.</p></div><span class="essence-step">09 / 14</span></div><p class="essence-research-notice">El inventario se crea únicamente desde una fabricación ejecutada. Las cantidades envasadas se controlan por tamaño; la merma y el volumen a granel permanecen separados. Ventas, muestras, regalos, daños y devoluciones generan movimientos auditables.</p>'+(state.finishedStockError?'<p class="essence-error" role="alert">'+esc(state.finishedStockError)+'</p>':"")+(state.stockMovementError?'<p class="essence-error" role="alert">'+esc(state.stockMovementError)+'</p>':"")+'<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">FABRICACIONES DISPONIBLES</p><h3>Registrar en inventario</h3></div><span class="essence-step">'+executed.length+'</span></div>'+pending+'<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">EXISTENCIAS</p><h3>Producto terminado</h3></div><span class="essence-step">'+state.finishedStock.length+'</span></div>'+(state.finishedStock.length?'<div class="essence-production-list">'+state.finishedStock.map(renderFinishedStockCard).join("")+'</div>':'<div class="essence-empty"><strong>Sin producto terminado registrado.</strong><p>Las producciones ejecutadas aparecerán aquí para registrar sus presentaciones.</p></div>')+'</section>';
}
function renderCostSummary(sheet,stock){
  const calc=calculateProductionCostSheet(sheet,stock);
  const money=values=>["NIO","USD"].filter(code=>values[code]>0).map(code=>cash(values[code],code)).join(" · ")||"C$0.00 / $0.00";
  const units=calc.unitCostsByPresentation.map(row=>'<tr><td>'+num(row.sizeMl)+' ml</td><td>'+row.unitsAvailable+' / '+row.unitsProduced+'</td><td>'+cash(row.unitCostByCurrency.NIO,"NIO")+'</td><td>'+cash(row.unitCostByCurrency.USD,"USD")+'</td></tr>').join("");
  return '<div class="essence-cost-summary"><div><small>Materias primas reales</small><strong>'+money(calc.materialTotals)+'</strong></div><div><small>Costos directos</small><strong>'+money(calc.directTotals)+'</strong></div><div><small>Empaque total</small><strong>'+money(calc.packagingTotals)+'</strong></div><div><small>Costo total del lote</small><strong>'+money(calc.batchTotals)+'</strong></div></div><div class="essence-table-scroll"><table><thead><tr><th>Presentación</th><th>Stock</th><th>Costo unitario NIO</th><th>Costo unitario USD</th></tr></thead><tbody>'+units+'</tbody></table></div>';
}
function renderBlock10(){
  if(!state.finishedStock.length)return '<section class="essence-operations-section"><p class="eyebrow">BLOQUE 10 · COSTOS DE FABRICACIÓN</p><h2>Costeo por lote</h2><p>Primero registrá un ingreso de producto terminado en el Bloque 09.</p></section>';
  const cards=state.finishedStock.map(stock=>{
    const production=state.productions.find(p=>p.id===stock.productionId);
    if(!production)return "";
    const sheet=state.costSheets.find(s=>s.productionId===production.id);
    const direct=(category,label)=>{const row=sheet?.directCosts.find(x=>x.category===category);return {amount:row?.amount??"",currency:row?.currency??"NIO",description:row?.description??label};};
    const labor=direct("labor","Mano de obra"),utilities=direct("utilities","Servicios / energía"),transport=direct("transport","Transporte"),other=direct("other","Otros");
    const fields=(key,label,row)=>'<div class="essence-cost-input"><label>'+label+' <small>Importe</small><input name="'+key+'Amount" type="number" min="0" max="100000000" step="0.01" value="'+esc(row.amount)+'"></label><label>Moneda<select name="'+key+'Currency"><option value="NIO" '+(row.currency==="NIO"?"selected":"")+'>C$ NIO</option><option value="USD" '+(row.currency==="USD"?"selected":"")+'>$ USD</option></select></label></div>';
    const packFields=stock.packagings.map(p=>{
      const row=sheet?.packagingCosts.find(x=>x.packagingId===p.id);
      return '<div class="essence-cost-input"><strong>'+num(p.sizeMl)+' ml · '+p.unitsProduced+' unidades</strong><label>Costo de empaque por unidad<input type="number" name="packCost" data-packaging-id="'+esc(p.id)+'" min="0" max="100000000" step="0.01" value="'+esc(row?.unitCost??0)+'"></label><label>Moneda<select name="packCurrency" data-packaging-id="'+esc(p.id)+'"><option value="NIO" '+(row?.currency==="NIO"||!row?"selected":"")+'>C$ NIO</option><option value="USD" '+(row?.currency==="USD"?"selected":"")+'>$ USD</option></select></label></div>';
    }).join("");
    return '<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">'+(sheet?"FICHA DE COSTOS GUARDADA":"BLOQUE 10 · NUEVO COSTEO")+'</span><h3>'+esc(stock.productName)+'</h3><p>'+esc(stock.batchCode)+' · '+num(stock.actualOutputMl)+' ml reales</p></div><span class="essence-status">'+(sheet?"Actualizable":"Pendiente")+'</span></div><form data-production-cost-form data-production-id="'+esc(production.id)+'" data-stock-id="'+esc(stock.id)+'"><h4>Costos directos del lote</h4>'+fields("labor","Mano de obra",labor)+fields("utilities","Servicios / energía",utilities)+fields("transport","Transporte",transport)+fields("other","Otros",other)+'<h4>Empaque por presentación</h4>'+packFields+'<label class="essence-cost-notes-label">Observaciones<textarea name="notes" rows="2" maxlength="700">'+esc(sheet?.notes||"")+'</textarea></label><div class="essence-form-actions"><button class="essence-primary" type="submit">'+(sheet?"Actualizar ficha de costos":"Guardar ficha de costos")+'</button></div></form>'+(sheet?'<div class="essence-cost-result"><h4>Resultado por lote y presentación</h4>'+renderCostSummary(sheet,stock)+'</div>':'')+'</article>';
  }).join("");
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 10 · COSTEO Y VALORACIÓN</p><h2>Costos reales por lote</h2><p>Calculá el costo total y el costo unitario de cada presentación.</p></div><span class="essence-step">10 / 14</span></div><p class="essence-research-notice">El costo de materias primas se calcula con el consumo real de la fabricación y el costo por ml registrado al crear la orden. Podés añadir mano de obra, servicios, transporte, otros costos y empaque por unidad. NIO y USD se mantienen separados, sin conversión ni precio de venta sugerido.</p>'+(state.costError?'<p class="essence-error" role="alert">'+esc(state.costError)+'</p>':"")+'<div class="essence-production-list">'+cards+'</div></section>';
}


function renderBlock11(){
  const cards=state.finishedStock.map(batch=>{
    const forms=batch.packagings.map(item=>'<div class="essence-stocktake-row"><div><strong>'+num(item.sizeMl)+' ml</strong><small>Saldo en sistema: '+item.unitsAvailable+' unidades</small></div><label>Conteo físico<input type="number" min="0" max="1000000" step="1" name="countedUnits" data-count-packaging="'+esc(item.id)+'" value="'+item.unitsAvailable+'" required></label></div>').join("");
    const last=state.stocktakes.find(item=>item.stockBatchId===batch.id);
    return '<article class="essence-production-card"><div class="essence-production-head"><div><span class="essence-kicker">BLOQUE 11 · CONTEO FÍSICO</span><h3>'+esc(batch.productName)+'</h3><p>'+esc(batch.batchCode)+'</p></div><span class="essence-status">'+batch.packagings.reduce((sum,item)=>sum+item.unitsAvailable,0)+' unidades</span></div><form data-inventory-stocktake-form data-stock-id="'+esc(batch.id)+'"><div class="essence-stocktake-list">'+forms+'</div><label>Observaciones del conteo <small>Opcional</small><textarea name="notes" maxlength="500" rows="2" placeholder="Ej. Conteo de estantería y revisión de devoluciones"></textarea></label><p class="essence-storage-note">Las diferencias generan movimientos de ajuste identificados. El historial de ventas, muestras, regalos, daños y devoluciones no se elimina.</p><div class="essence-form-actions"><button class="essence-primary" type="submit">Guardar conteo y conciliar</button></div></form>'+(last?'<p class="essence-storage-note">Último conteo: '+esc(dateText(last.createdAt.slice(0,10)))+' · Diferencia neta: '+(last.netVariance>0?"+":"")+last.netVariance+' unidades</p>':"")+'</article>';
  }).join("");
  const history=state.stocktakes.length?'<div class="essence-stocktake-history">'+state.stocktakes.slice(0,30).map(item=>'<article><div><strong>'+esc(item.productName)+' · '+esc(item.batchCode)+'</strong><small>'+esc(dateText(item.createdAt.slice(0,10)))+' · '+item.lines.length+' presentaciones</small></div><span class="essence-status">'+(item.netVariance>0?"+":"")+item.netVariance+' ud.</span></article>').join("")+'</div>':'<div class="essence-empty"><strong>Sin conteos físicos todavía.</strong><p>Los recuentos conciliados quedarán registrados aquí.</p></div>';
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 11 · CONTROL FÍSICO</p><h2>Conteo y conciliación de existencias</h2><p>Compará las unidades reales con el saldo registrado por presentación.</p></div><span class="essence-step">11 / 14</span></div><p class="essence-research-notice">Cada conteo conserva el saldo anterior, las unidades físicas y su diferencia. Cuando hay faltantes o sobrantes, se registran ajustes de salida o entrada como nuevos movimientos de inventario. Un conteo que parte de datos desactualizados se rechaza.</p>'+(state.stocktakeError?'<p class="essence-error" role="alert">'+esc(state.stocktakeError)+'</p>':"")+(cards?'<div class="essence-production-list">'+cards+'</div>':'<div class="essence-empty"><strong>No hay lotes para contar.</strong><p>Primero ingresá una fabricación al inventario en el Bloque 09.</p></div>')+'<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">AUDITORÍA LOCAL</p><h3>Historial de conteos</h3></div><span class="essence-step">'+state.stocktakes.length+'</span></div>'+history+'</section>';
}
function renderBlock12(){
  const report=buildInventoryReport({finishedStock:state.finishedStock,costSheets:state.costSheets,productions:state.productions}),s=report.summary;
  const money=(value,code)=>(code==="NIO"?"C$":"$")+new Intl.NumberFormat("es-NI",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
  const rows=report.items.map(item=>'<tr><td>'+esc(item.productName)+'</td><td>'+esc(item.batchCode)+'</td><td>'+num(item.sizeMl)+' ml</td><td>'+item.unitsAvailable+' / '+item.unitsProduced+'</td><td>'+money(item.inventoryValueNIO,"NIO")+'</td><td>'+money(item.inventoryValueUSD,"USD")+'</td></tr>').join("");
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 12 · INFORMES</p><h2>Resumen y valoración de inventario</h2><p>Consultá existencias, movimientos y costo registrado del producto disponible.</p></div><span class="essence-step">12 / 14</span></div><div class="essence-inventory-kpis"><div><small>Lotes</small><strong>'+s.batches+'</strong></div><div><small>Unidades disponibles</small><strong>'+s.unitsAvailable+'</strong></div><div><small>Unidades producidas</small><strong>'+s.unitsProduced+'</strong></div><div><small>Ventas registradas</small><strong>'+s.salesUnits+'</strong></div><div><small>Granel restante</small><strong>'+num(s.looseMl)+' ml</strong></div><div><small>Merma registrada</small><strong>'+num(s.shrinkageMl)+' ml</strong></div></div><div class="essence-inventory-value"><div><small>Valor disponible con costeo NIO</small><strong>'+money(s.stockValue.NIO,"NIO")+'</strong></div><div><small>Valor disponible con costeo USD</small><strong>'+money(s.stockValue.USD,"USD")+'</strong></div><p class="essence-storage-note">La valoración solo incluye lotes con ficha de costos guardada. NIO y USD permanecen separados; no se aplica tipo de cambio. Un lote sin costeo aporta C$0 / $0 a esta valoración, pero sigue apareciendo en existencias.</p></div><div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">DETALLE</p><h3>Producto disponible por presentación</h3></div><span class="essence-step">'+report.items.length+'</span></div>'+(rows?'<div class="essence-table-scroll"><table><thead><tr><th>Producto</th><th>Lote</th><th>Presentación</th><th>Stock</th><th>Valor NIO</th><th>Valor USD</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="essence-empty"><strong>Sin existencias registradas.</strong><p>El informe se completará al registrar producto terminado.</p></div>')+'<div class="essence-form-actions"><button type="button" class="essence-primary" data-inventory-export="csv">Exportar CSV</button><button type="button" class="essence-secondary" data-inventory-export="json">Exportar JSON</button></div><p class="essence-storage-note">Informe generado localmente: '+esc(dateText(report.generatedAt.slice(0,10)))+'. El CSV es tabular y el JSON conserva resumen, movimientos y detalle por presentación.</p></section>';
}
function renderBlock13(){
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 13 · RESPALDO Y RECUPERACIÓN</p><h2>Respaldo completo del laboratorio</h2><p>Protegé el catálogo, compras, documentos, formulaciones, fabricaciones e inventario en un archivo portátil.</p></div><span class="essence-step">13 / 14</span></div><div class="essence-backup-card"><div class="essence-backup-details"><strong>Incluye los 9 grupos de registros</strong><p>Se exportan perfiles, lotes, documentos y adjuntos, hojas de formulación, órdenes, fabricaciones, producto terminado, costos, conteos físicos y seguimientos de maceración. El respaldo se genera en este dispositivo y no se envía a ningún servidor.</p><p class="essence-storage-note">El archivo puede contener documentos privados de proveedores. Guardalo en un lugar seguro. El formato está versionado y valida los vínculos antes de restaurar.</p></div><div class="essence-form-actions"><button type="button" class="essence-primary" data-essence-backup-export '+(state.backupBusy?'disabled':'')+'>Exportar respaldo completo</button><label class="essence-secondary essence-file-button" for="essence-backup-file">Seleccionar respaldo JSON</label><input id="essence-backup-file" type="file" accept=".json,application/json" '+(state.backupBusy?'disabled':'')+'></div><p class="essence-storage-note">La restauración reemplaza todos los registros actuales de este módulo. Primero descargá un respaldo reciente. No se modifica el archivo creativo de 100 puntos.</p>'+(state.backupError?'<p class="essence-error" role="alert">'+esc(state.backupError)+'</p>':'')+'</div></section>';
}
function renderBlock14(){
  const report=auditEssenceLab({essences:state.essences,lots:state.lots,documents:state.documents,formulas:state.formulas,productions:state.productions,finishedStock:state.finishedStock,costSheets:state.costSheets,stocktakes:state.stocktakes,macerations:state.macerations});
  const names={essences:"Esencias",lots:"Lotes",documents:"Documentos",formulas:"Formulaciones",productions:"Órdenes y fabricaciones",finishedStock:"Inventario terminado",costSheets:"Fichas de costos",stocktakes:"Conteos físicos",macerations:"Lotes de maceración"};
  const counts=Object.entries(report.counts).map(([key,value])=>'<div><small>'+esc(names[key]||key)+'</small><strong>'+value+'</strong></div>').join("");
  const issues=report.issues.length?'<ul class="essence-audit-list essence-audit-errors">'+report.issues.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>':'<p class="essence-stock-ok">No se detectaron vínculos rotos ni registros inválidos entre los módulos.</p>';
  const warnings=report.warnings.length?'<ul class="essence-audit-list">'+report.warnings.map(item=>'<li>'+esc(item)+'</li>').join("")+'</ul>':'<p class="essence-storage-note">No hay pendientes operativos informativos detectados.</p>';
  const status=report.status==="consistent"?'<span class="essence-status essence-status-ok">Relaciones consistentes</span>':'<span class="essence-status essence-status-warning">Revisión requerida</span>';
  return '<section class="essence-operations-section essence-production-section"><div class="essence-section-heading"><div><p class="eyebrow">BLOQUE 14 · INTEGRACIÓN Y CERTIFICACIÓN</p><h2>Auditoría integral del laboratorio</h2><p>Revisión cruzada de registros desde la esencia hasta la fabricación, el producto terminado y su valoración.</p></div><span class="essence-step">14 / 14</span></div><div class="essence-audit-card"><div class="essence-panel-heading"><h3>Estado de integridad</h3>'+status+'</div><div class="essence-audit-counts">'+counts+'</div><div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">VALIDACIÓN</p><h3>Incidencias de integridad</h3></div><span class="essence-step">'+report.issues.length+'</span></div>'+issues+'<div class="essence-section-heading essence-formula-saved-heading"><div><p class="eyebrow">SEGUIMIENTO</p><h3>Observaciones operativas</h3></div><span class="essence-step">'+report.warnings.length+'</span></div>'+warnings+'<p class="essence-research-notice">'+esc(report.scope)+'</p></div><p class="essence-storage-note">La certificación automatizada verifica reglas de datos y estructura. No sustituye la inspección visual en Chrome Android/PWA instalada ni certifica seguridad química, autenticidad de documentos o desempeño olfativo.</p></section>';
}

function downloadInventoryFile(content,fileName,mime){
  const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),anchor=document.createElement("a");
  anchor.href=url;anchor.download=fileName;document.body.appendChild(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function paint() {
  if(!root)return;
  if(!state.rows.length&&state.lots.length)state.rows=[{lotId:state.lots[0].id,concentrateSharePercent:100}];
  root.innerHTML=renderBlock05()+renderBlock06()+renderBlock07()+renderBlock08()+renderBlock09()+renderBlock10()+renderBlock11()+renderBlock12()+renderBlock13()+renderBlock14()+renderMacerationPanel({productions:state.productions,macerations:state.macerations,error:state.macerationError});
  updatePreview();
}
function ensureMounted() {
  const host=app.querySelector("#essence-operations");
  if(!host){root=null;return;}
  let target=host.querySelector("#essence-advanced");
  if(!target){host.insertAdjacentHTML("beforeend",'<div id="essence-advanced"></div>');target=host.querySelector("#essence-advanced");}
  if(target&&target!==root){root=target;if(!busy){busy=true;void load().catch(e=>{if(root)root.textContent=e.message||"Error al cargar bloques 05–06";}).finally(()=>busy=false);}}
}

app.addEventListener("submit",async(event)=>{
  if(event.target.matches("[data-maceration-start]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{const production=state.productions.find(item=>item.id===form.dataset.productionId);if(!production)throw new Error("No se encontró la fabricación ejecutada.");const data=new FormData(form);await repo.putMacerationBatch(buildMacerationForProduction(production,data.get("intensity"),Number(data.get("unitsProduced")||0)));state.macerationError="";await load();}
    catch(error){state.macerationError=error.message||"No se pudo iniciar el seguimiento.";paint();}
  } else if(event.target.matches("[data-maceration-evaluation]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{const record=state.macerations.find(item=>item.id===form.dataset.macerationId);if(!record)throw new Error("No se encontró el lote de maceración.");const data=new FormData(form);await repo.putMacerationBatch(evaluateMacerationBatch(record,{decision:data.get("decision"),notes:data.get("notes"),sensoryChanges:data.get("sensoryChanges")}));state.macerationError="";await load();}
    catch(error){state.macerationError=error.message||"No se pudo guardar la evaluación.";paint();}
  } else if(event.target.matches("[data-maceration-extension]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{const record=state.macerations.find(item=>item.id===form.dataset.macerationId);if(!record)throw new Error("No se encontró el lote de maceración.");const data=new FormData(form);await repo.putMacerationBatch(extendMacerationBatch(record,{addedDays:Number(data.get("addedDays")),reason:data.get("reason")}));state.macerationError="";await load();}
    catch(error){state.macerationError=error.message||"No se pudo ampliar la ventana.";paint();}
  } else if(event.target.matches("[data-inventory-stocktake-form]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const batch=state.finishedStock.find(item=>item.id===form.dataset.stockId);if(!batch)throw new Error("No se encontró el lote para contar.");
      const counts=[...form.querySelectorAll("[data-count-packaging]")].map(input=>({packagingId:input.dataset.countPackaging,countedUnits:Number(input.value)}));
      const result=createInventoryStocktake(batch,{counts,notes:new FormData(form).get("notes")||""});
      const changes=result.stocktake.lines.filter(line=>line.variance!==0);
      const detail=changes.length?changes.map(line=>(line.variance>0?"+":"")+line.variance+" ud. en "+line.sizeMl+" ml").join(", "):"sin diferencias";
      if(!window.confirm("Se registrará el conteo físico ("+detail+"). ¿Confirmás guardar el conteo y aplicar los ajustes?"))return;
      await repo.putInventoryStocktake(result.stocktake,result.adjustedBatch);state.stocktakeError="";await load();
    }catch(error){state.stocktakeError=error.message||"No se pudo conciliar el inventario.";paint();}
  } else if(event.target.matches("[data-finished-stock-form]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const data=new FormData(form),production=state.productions.find(p=>p.id===form.dataset.productionId);
      if(!production)throw new Error("No se encontró la fabricación ejecutada.");
      const packagings=readFinishedRows(form);
      if(!packagings.length)throw new Error("Registrá al menos una presentación con unidades envasadas.");
      const batch=createFinishedStockBatch(production,{packagings,shrinkageMl:Number(data.get("shrinkageMl")||0)});
      await repo.putFinishedStock(batch);state.finishedStockError="";await load();
    }catch(error){state.finishedStockError=error.message||"No se pudo registrar el producto terminado.";paint();}
  } else if(event.target.matches("[data-stock-movement]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const data=new FormData(form);
      await repo.recordStockMovement(form.dataset.stockId,{
        packagingId:data.get("packagingId"),type:data.get("type"),
        quantity:Number(data.get("quantity")),notes:data.get("notes")||""
      });
      state.stockMovementError="";await load();
    }catch(error){state.stockMovementError=error.message||"No se pudo registrar el movimiento.";paint();}
  } else if(event.target.matches("[data-production-cost-form]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const production=state.productions.find(p=>p.id===form.dataset.productionId);
      const stock=state.finishedStock.find(item=>item.id===form.dataset.stockId);
      if(!production||!stock)throw new Error("No se encontró la fabricación o el inventario asociado.");
      const data=new FormData(form);
      const directCosts=[
        ["labor","Mano de obra"],["utilities","Servicios / energía"],
        ["transport","Transporte"],["other","Otros"]
      ].map(([category,description])=>({
        id:"direct-"+production.id+"-"+category,category,description,
        amount:Number(data.get(category+"Amount")||0),currency:data.get(category+"Currency")||"NIO"
      })).filter(item=>item.amount>0);
      const packagingCosts=[...form.querySelectorAll("[data-packaging-id][name='packCost']")].map(input=>{
        const packagingId=input.dataset.packagingId;
        const currencySelect=form.querySelector("select[name='packCurrency'][data-packaging-id='"+CSS.escape(packagingId)+"']");
        return {packagingId,unitCost:Number(input.value||0),currency:currencySelect?.value||"NIO"};
      });
      const existing=state.costSheets.find(item=>item.productionId===production.id)||null;
      const sheet=createProductionCostSheet(production,stock,{
        directCosts,packagingCosts,notes:data.get("notes")||""
      },{existing});
      await repo.putCostSheet(sheet);state.costError="";await load();
    }catch(error){state.costError=error.message||"No se pudo guardar la ficha de costos.";paint();}
  } else if(event.target.id==="essence-production-plan-form"){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const data=new FormData(form),formula=state.formulas.find(item=>item.id===data.get("formulaId"));
      if(!formula)throw new Error("Seleccioná una hoja de formulación válida.");
      const plan=createEssenceProductionPlan({formula,lots:state.lots,productName:data.get("productName"),batchCode:data.get("batchCode"),notes:data.get("notes")});
      await repo.putProductionPlan(plan);state.productionError="";await load();
    }catch(error){state.productionError=error.message||"No se pudo guardar la orden.";paint();}
  } else if(event.target.matches("[data-production-execution]")){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{
      const data=new FormData(form),lotIds=data.getAll("lotId"),amounts=data.getAll("actualMl");
      const actualConsumptions=lotIds.map((lotId,i)=>({lotId,consumedMl:Number(amounts[i])}));
      const executed=await repo.executeProductionPlan(form.dataset.productionId,{actualOutputMl:Number(data.get("actualOutputMl")),actualConsumptions});
      try{await repo.putMacerationBatch(buildMacerationForProduction(executed,data.get("macerationIntensity"),Number(data.get("unitsProduced")||0)));state.macerationError="";}
      catch(macerationFailure){await load();state.productionError="La fabricación quedó registrada, pero el seguimiento no se creó automáticamente: "+(macerationFailure.message||"error inesperado")+". Iniciá el control desde la sección de maceración.";paint();return;}
      state.productionError="";await load();
    }catch(error){state.productionError=error.message||"No se pudo registrar la fabricación.";paint();}
  } else if(event.target.id==="essence-document-form"){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    const data=new FormData(form),file=data.get("attachment");
    try{
      const record=createEssenceDocument({essenceId:data.get("essenceId"),lotId:data.get("lotId"),kind:data.get("kind"),title:data.get("title"),issuer:data.get("issuer"),referenceCode:data.get("referenceCode"),issueDate:data.get("issueDate"),expiryDate:data.get("expiryDate"),sourceUrl:data.get("sourceUrl"),status:data.get("status"),notes:data.get("notes"),attachment:file?.size?file:null});
      await repo.putDocument(record,{attachment:file?.size?file:null});state.docError="";await load();
    }catch(error){state.docError=error.message||"No se pudo guardar el documento.";paint();}
  } else if(event.target.id==="essence-formula-form"){
    event.preventDefault();const form=event.target;if(!form.reportValidity())return;
    try{const formula=makeFormulaFromForm(form);await repo.putFormula(formula);state.editingFormulaId=null;state.rows=[{lotId:state.lots[0]?.id||"",concentrateSharePercent:100}];state.formulaError="";await load();}
    catch(error){state.formulaError=error.message||"No se pudo guardar la hoja.";paint();}
  }
});
app.addEventListener("input",(event)=>{if(event.target.closest("#essence-formula-form"))updatePreview();});
app.addEventListener("change",async(event)=>{
  if(event.target.id==="essence-backup-file"){
    const file=event.target.files?.[0];if(!file)return;
    state.backupError="";
    if(file.size>40*1024*1024){state.backupError="El archivo supera el límite de 40 MB.";paint();event.target.value="";return;}
    try{
      const snapshot=parseEssenceBackup(await file.text());
      const total=Object.values(snapshot).filter(Array.isArray).reduce((sum,rows)=>sum+rows.length,0);
      if(!window.confirm("Se restaurarán "+total+" registros y se reemplazará todo el contenido actual del módulo de esencias, incluidos sus adjuntos. ¿Ya descargaste un respaldo de los datos actuales y confirmás continuar?"))return;
      state.backupBusy=true;paint();
      const result=await repo.restoreSnapshot(snapshot);
      state.backupError="";
      await load();
      window.alert("Respaldo restaurado correctamente. Registros recuperados: "+Object.values(result.counts).reduce((sum,value)=>sum+value,0)+".");
    }catch(error){state.backupError=error.message||"No se pudo restaurar el respaldo.";paint();}
    finally{state.backupBusy=false;paint();event.target.value="";}
    return;
  }

  if(event.target.id==="doc-essence"){
    const lotSelect=root?.querySelector("#doc-lot");if(!lotSelect)return;
    const options=state.lots.filter(l=>l.essenceId===event.target.value).map(l=>'<option value="'+esc(l.id)+'">'+esc(l.lotCode||l.id)+" · "+num(l.remainingMl)+" ml</option>").join("");
    lotSelect.innerHTML='<option value="">Perfil general / sin lote</option>'+options;
  }
  if(event.target.closest("#essence-formula-form"))updatePreview();
});
app.addEventListener("click",async(event)=>{
  const exportBackup=event.target.closest("[data-essence-backup-export]");
  if(exportBackup){
    if(state.backupBusy)return;
    state.backupBusy=true;state.backupError="";paint();
    try{
      const snapshot=await repo.exportSnapshot(),backup=await createEssenceBackup(snapshot);
      const date=new Date().toISOString().slice(0,10);
      downloadInventoryFile(JSON.stringify(backup,null,2),"jb-perfume-lab-respaldo-"+date+".json","application/json;charset=utf-8");
    }catch(error){state.backupError=error.message||"No se pudo crear el respaldo.";}
    finally{state.backupBusy=false;paint();}
    return;
  }
  const exportInventory=event.target.closest("[data-inventory-export]");
  if(exportInventory){
    const report=buildInventoryReport({finishedStock:state.finishedStock,costSheets:state.costSheets,productions:state.productions});
    if(exportInventory.dataset.inventoryExport==="csv")downloadInventoryFile("\uFEFF"+toInventoryCsv(report),"jb-perfume-lab-inventario.csv","text/csv;charset=utf-8");
    else downloadInventoryFile(JSON.stringify(report,null,2),"jb-perfume-lab-inventario.json","application/json;charset=utf-8");
    return;
  }
  const addFinishedRow=event.target.closest("[data-finished-row-add]");
  if(addFinishedRow){
    const productionId=addFinishedRow.dataset.finishedRowAdd,form=root?.querySelector('[data-finished-stock-form][data-production-id="'+CSS.escape(productionId)+'"]');
    if(!form)return;
    const data=new FormData(form),sizes=data.getAll("sizeMl"),units=data.getAll("units");
    const rows=sizes.map((sizeMl,i)=>({sizeMl:Number(sizeMl),units:Number(units[i])}));
    if(rows.length>=20){window.alert("Se admiten hasta 20 presentaciones por lote.");return;}
    rows.push({sizeMl:100,units:0});state.finishedRowsByProduction[productionId]=rows;paint();return;
  }
  const removeFinishedRow=event.target.closest("[data-finished-row-remove]");
  if(removeFinishedRow){
    const productionId=removeFinishedRow.dataset.production,form=root?.querySelector('[data-finished-stock-form][data-production-id="'+CSS.escape(productionId)+'"]');
    if(!form)return;
    const data=new FormData(form),sizes=data.getAll("sizeMl"),units=data.getAll("units");
    const rows=sizes.map((sizeMl,i)=>({sizeMl:Number(sizeMl),units:Number(units[i])}));
    rows.splice(Number(removeFinishedRow.dataset.finishedRowRemove),1);
    if(!rows.length)rows.push({sizeMl:30,units:0});
    state.finishedRowsByProduction[productionId]=rows;paint();return;
  }
  if(event.target.closest("[data-row-add]")){
    const form=root?.querySelector("#essence-formula-form");if(form){const d=new FormData(form);state.rows=d.getAll("lotId").map((id,i)=>({lotId:String(id),concentrateSharePercent:Number(d.getAll("concentrateSharePercent")[i])}));}
    if(state.rows.length>=30){window.alert("La hoja admite hasta 30 materias primas.");return;}
    state.rows.push({lotId:state.lots[0]?.id||"",concentrateSharePercent:0.0001});paint();return;
  }
  const removeRow=event.target.closest("[data-row-remove]");
  if(removeRow){
    const form=root?.querySelector("#essence-formula-form");if(form){const d=new FormData(form);state.rows=d.getAll("lotId").map((id,i)=>({lotId:String(id),concentrateSharePercent:Number(d.getAll("concentrateSharePercent")[i])}));}
    state.rows.splice(Number(removeRow.dataset.rowRemove),1);if(!state.rows.length)state.rows=[{lotId:state.lots[0]?.id||"",concentrateSharePercent:100}];paint();return;
  }
  if(event.target.closest("[data-formula-cancel]")){state.editingFormulaId=null;state.rows=[{lotId:state.lots[0]?.id||"",concentrateSharePercent:100}];state.formulaError="";paint();return;}
  const edit=event.target.closest("[data-formula-edit]");
  if(edit){const f=state.formulas.find(x=>x.id===edit.dataset.formulaEdit);if(!f)return;state.editingFormulaId=f.id;state.rows=f.components.map(x=>({lotId:x.lotId,concentrateSharePercent:x.concentrateSharePercent}));paint();root?.querySelector("#formula-name")?.focus();return;}
  const removeFormula=event.target.closest("[data-formula-remove]");
  if(removeFormula){if(!window.confirm("¿Eliminar esta hoja guardada?"))return;await repo.removeFormula(removeFormula.dataset.formulaRemove);await load();return;}
  const removeDoc=event.target.closest("[data-doc-remove]");
  if(removeDoc){if(!window.confirm("¿Eliminar el registro local? No se borra el original del proveedor."))return;await repo.removeDocument(removeDoc.dataset.docRemove);await load();return;}
  const download=event.target.closest("[data-doc-download]");
  if(download){try{const id=download.dataset.docDownload;const [blob,meta]=await Promise.all([repo.getDocumentAttachment(id),repo.getDocument(id)]);if(!blob||!meta)throw new Error("No se encontró el adjunto local.");const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=meta.fileName||"documento";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}catch(error){window.alert(error.message||"No se pudo recuperar el archivo.");}}
});
const observer=new MutationObserver(ensureMounted);
observer.observe(app,{childList:true,subtree:true});
ensureMounted();
