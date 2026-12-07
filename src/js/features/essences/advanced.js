import { createEssenceRepository } from "./repository.js";
import { createEssenceDocument } from "./evidence-model.js";
import { createEssenceFormula, calculateEssenceFormula } from "./formula-model.js";

const app = document.querySelector("#app");
const repo = createEssenceRepository();
const state = { essences: [], lots: [], documents: [], formulas: [], storageMode: "IndexedDB", docError: "", formulaError: "", editingFormulaId: null, rows: [] };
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

async function load() {
  const [essences,lots,documents,formulas] = await Promise.all([repo.list(),repo.listLots(),repo.listDocuments(),repo.listFormulas()]);
  Object.assign(state,{essences,lots,documents,formulas,storageMode:repo.getStorageMode()});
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
function paint() {
  if(!root)return;
  if(!state.rows.length&&state.lots.length)state.rows=[{lotId:state.lots[0].id,concentrateSharePercent:100}];
  root.innerHTML=renderBlock05()+renderBlock06();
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
  if(event.target.id==="essence-document-form"){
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
app.addEventListener("change",(event)=>{
  if(event.target.id==="doc-essence"){
    const lotSelect=root?.querySelector("#doc-lot");if(!lotSelect)return;
    const options=state.lots.filter(l=>l.essenceId===event.target.value).map(l=>'<option value="'+esc(l.id)+'">'+esc(l.lotCode||l.id)+" · "+num(l.remainingMl)+" ml</option>").join("");
    lotSelect.innerHTML='<option value="">Perfil general / sin lote</option>'+options;
  }
  if(event.target.closest("#essence-formula-form"))updatePreview();
});
app.addEventListener("click",async(event)=>{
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
