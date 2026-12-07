export const ESSENCE_SCHEMA_VERSION = 1;
const AUDIENCES = new Set(["men", "women", "unisex", "unspecified"]);
const SOURCE_STATUSES = new Set(["pending", "researched"]);
function cleanText(value,max,label,required=false){
  const text=String(value??"").trim();
  if(required&&!text)throw new Error(label+" es obligatorio.");
  if(text.length>max)throw new Error(label+" supera el límite de "+max+" caracteres.");
  return text;
}
function cleanDate(value,fallback){
  if(!value)return fallback;
  const date=new Date(value);
  return Number.isNaN(date.getTime())?fallback:date.toISOString();
}
function normalizeNotes(value,label){
  const entries=Array.isArray(value)?value:String(value??"").split(/[,;\n]/);
  const seen=new Set(),result=[];
  for(const item of entries){
    const note=cleanText(item,72,label);
    if(!note||seen.has(note.toLocaleLowerCase()))continue;
    seen.add(note.toLocaleLowerCase());result.push(note);
    if(result.length>20)throw new Error(label+" admite un máximo de 20 elementos.");
  }
  return result;
}
function makeId(){
  return globalThis.crypto?.randomUUID?.()??"essence-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10);
}
export function normalizeEssenceProfile(input={}, {now=new Date().toISOString(),id=makeId(),existing=null}={}){
  const row={...(existing||{}),...(input||{})};
  const timestamp=cleanDate(now,new Date().toISOString());
  const audience=String(row.audience||"unspecified");
  const sourceStatus=String(row.sourceStatus||"pending");
  if(!AUDIENCES.has(audience))throw new Error("El público seleccionado no es válido.");
  if(!SOURCE_STATUSES.has(sourceStatus))throw new Error("El estado de investigación no es válido.");
  return {
    schemaVersion:ESSENCE_SCHEMA_VERSION,id:cleanText(row.id||id,120,"Identificador",true),
    name:cleanText(row.name,100,"Nombre de la esencia",true),
    commercialName:cleanText(row.commercialName,100,"Nombre comercial"),
    supplier:cleanText(row.supplier,100,"Proveedor"),
    referencePerfume:cleanText(row.referencePerfume,120,"Perfume de referencia"),
    audience,family:cleanText(row.family,80,"Familia olfativa"),
    notes:{top:normalizeNotes(row.notes?.top,"Notas de salida"),heart:normalizeNotes(row.notes?.heart,"Notas de corazón"),base:normalizeNotes(row.notes?.base,"Notas de fondo")},
    description:cleanText(row.description,1200,"Descripción"),sourceStatus,
    createdAt:cleanDate(row.createdAt,timestamp),updatedAt:timestamp
  };
}
export function createEssenceProfile(input={},options={}){return normalizeEssenceProfile(input,options);}
export function updateEssenceProfile(current,input={},options={}){
  if(!current?.id)throw new Error("No se encontró la ficha de esencia que querés actualizar.");
  return normalizeEssenceProfile(input,{...options,id:current.id,existing:current});
}
export function searchEssenceProfiles(profiles=[],query=""){
  const term=String(query||"").trim().toLocaleLowerCase();
  if(!term)return [...profiles];
  return profiles.filter(item=>[
    item.name,item.commercialName,item.supplier,item.referencePerfume,item.family,item.description,
    ...(item.notes?.top||[]),...(item.notes?.heart||[]),...(item.notes?.base||[])
  ].join(" ").toLocaleLowerCase().includes(term));
}
