function escapeHtml(value){
  return String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
const audiences={men:"Hombre",women:"Mujer",unisex:"Unisex",unspecified:"Sin definir"};
function renderCard(profile){
  const metadata=[
    profile.supplier&&"Proveedor: "+escapeHtml(profile.supplier),
    profile.referencePerfume&&"Referencia: "+escapeHtml(profile.referencePerfume),
    profile.family&&"Familia: "+escapeHtml(profile.family)
  ].filter(Boolean);
  const noteRows=[["Salida",profile.notes?.top],["Corazón",profile.notes?.heart],["Fondo",profile.notes?.base]]
    .filter(([,values])=>Array.isArray(values)&&values.length);
  return '<article class="essence-card"><div class="essence-card-heading"><div><p class="eyebrow">PERFIL DE ESENCIA</p><h3>'+
    escapeHtml(profile.name)+'</h3>'+(profile.commercialName?'<p>'+escapeHtml(profile.commercialName)+'</p>':'')+
    '</div><span class="essence-status">'+(profile.sourceStatus==="researched"?"Investigada":"Pendiente de investigación")+'</span></div>'+
    '<div class="essence-card-meta"><span>Público: '+(audiences[profile.audience]||"Sin definir")+'</span>'+
    metadata.map(value=>'<span>'+value+'</span>').join("")+'</div>'+
    (noteRows.length?'<div class="essence-note-groups">'+noteRows.map(([name,values])=>'<p><strong>'+name+':</strong> '+escapeHtml(values.join(", "))+'</p>').join("")+'</div>':'')+
    (profile.description?'<p class="essence-card-description">'+escapeHtml(profile.description)+'</p>':'')+
    '<div class="essence-card-actions"><button type="button" class="essence-action" data-action="edit-essence-profile" data-essence-id="'+escapeHtml(profile.id)+'">Editar ficha</button>'+
    '<button type="button" class="essence-action essence-action--danger" data-action="delete-essence-profile" data-essence-id="'+escapeHtml(profile.id)+'">Eliminar</button></div></article>';
}
export function renderEssenceLibraryPanel(state={}){
  const profiles=Array.isArray(state.essences)?state.essences:[];
  const editing=profiles.find(item=>item.id===state.editingId)||null;
  const notes=editing?.notes||{};
  const input=(id,label,name,value="",attributes="")=>'<label class="essence-field" for="'+id+'">'+label+'<input id="'+id+'" name="'+name+'" value="'+escapeHtml(value)+'" '+attributes+'></label>';
  const textarea=(id,label,name,value=[],placeholder="")=>'<label class="essence-field" for="'+id+'">'+label+'<textarea id="'+id+'" name="'+name+'" rows="2" placeholder="'+placeholder+'">'+escapeHtml(Array.isArray(value)?value.join(", "):value)+'</textarea></label>';
  return '<section id="essence-library-panel" class="essence-library-panel"><div class="essence-library-heading"><div>'+
    '<p class="eyebrow">NUEVA ETAPA · BLOQUES 1–2</p><h2>Biblioteca de <em>esencias</em></h2>'+
    '<p>Registrá la identidad general de cada esencia. Las compras, lotes, cantidades y costos se gestionarán por separado.</p></div>'+
    '<span class="essence-count">'+profiles.length+'<small>FICHAS</small></span></div>'+
    '<form id="essence-profile-form" class="essence-form"><input type="hidden" name="essenceId" value="'+escapeHtml(editing?.id||"")+'">'+
    '<div class="essence-form-heading"><h3>'+(editing?"Editar perfil de esencia":"Registrar nueva esencia")+'</h3><p>El nombre es el único campo obligatorio.</p></div>'+
    '<div class="essence-form-grid">'+
    input("essence-name","Nombre de la esencia *","name",editing?.name||"",'required maxlength="100" autocomplete="off"')+
    input("essence-commercial-name","Nombre comercial","commercialName",editing?.commercialName||"",'maxlength="100"')+
    input("essence-supplier","Proveedor","supplier",editing?.supplier||"",'maxlength="100"')+
    input("essence-reference","Perfume de referencia / inspiración","referencePerfume",editing?.referencePerfume||"",'maxlength="120"')+
    '<label class="essence-field" for="essence-audience">Público objetivo<select id="essence-audience" name="audience">'+
    '<option value="unspecified"'+(!editing||editing.audience==="unspecified"?" selected":"")+'>Sin definir</option>'+
    '<option value="men"'+(editing?.audience==="men"?" selected":"")+'>Hombre</option>'+
    '<option value="women"'+(editing?.audience==="women"?" selected":"")+'>Mujer</option>'+
    '<option value="unisex"'+(editing?.audience==="unisex"?" selected":"")+'>Unisex</option></select></label>'+
    input("essence-family","Familia olfativa","family",editing?.family||"",'maxlength="80"')+
    textarea("essence-top-notes","Notas de salida","topNotes",notes.top,"Ej.: bergamota, limón")+
    textarea("essence-heart-notes","Notas de corazón","heartNotes",notes.heart,"Ej.: rosa, jazmín")+
    textarea("essence-base-notes","Notas de fondo","baseNotes",notes.base,"Ej.: vainilla, cedro")+
    '<label class="essence-field" for="essence-description">Descripción / observaciones<textarea id="essence-description" name="description" rows="3" maxlength="1200" placeholder="Datos del proveedor o apreciaciones iniciales; no supongás información que no verificaste.">'+escapeHtml(editing?.description||"")+'</textarea></label>'+
    '<label class="essence-field" for="essence-source-status">Estado de investigación<select id="essence-source-status" name="sourceStatus">'+
    '<option value="pending"'+(editing?.sourceStatus!=="researched"?" selected":"")+'>Pendiente de investigación</option>'+
    '<option value="researched"'+(editing?.sourceStatus==="researched"?" selected":"")+'>Investigada</option></select></label></div>'+
    '<div class="essence-form-actions"><button type="button" class="essence-primary-action" data-action="save-essence-profile">'+(editing?"Guardar cambios":"Guardar esencia")+'</button>'+
    (editing?'<button type="button" class="essence-action" data-action="cancel-essence-edit">Cancelar edición</button>':'')+'</div>'+
    '<p class="essence-form-note">Las notas y descripciones son referencias; no equivalen a ficha química, certificado IFRA ni garantía de rendimiento.</p></form>'+
    '<div class="essence-list-heading"><h3>Esencias registradas</h3><span>'+profiles.length+' en este dispositivo</span></div>'+
    (profiles.length?'<div class="essence-card-list">'+profiles.map(renderCard).join("")+'</div>':
    '<div class="essence-empty"><strong>Aún no hay esencias registradas</strong><p>Al agregar una esencia aparecerá aquí, separada de sus futuras compras y lotes.</p></div>')+'</section>';
}
