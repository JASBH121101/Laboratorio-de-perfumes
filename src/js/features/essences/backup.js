export const ESSENCE_BACKUP_APP_ID = "jb-perfume-lab-essence-backup";
export const ESSENCE_BACKUP_SCHEMA_VERSION = 1;
export const ESSENCE_BACKUP_MAX_TEXT_BYTES = 40 * 1024 * 1024;
const COLLECTIONS = ["essences","lots","documents","formulas","productions","finishedStock","costSheets","stocktakes","macerations"];
const MAX_RECORDS = 20000;

function assertArray(value,label){
  if(!Array.isArray(value))throw new Error("El respaldo no contiene una colección válida de "+label+".");
  if(value.length>MAX_RECORDS)throw new Error("El respaldo supera el límite de registros para "+label+".");
  return value;
}
function bytesToBase64(bytes){
  let binary="";
  for(let offset=0;offset<bytes.length;offset+=0x8000)binary+=String.fromCharCode(...bytes.subarray(offset,offset+0x8000));
  return btoa(binary);
}
function base64ToBytes(value){
  if(typeof value!=="string"||value.length>12*1024*1024||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)){
    throw new Error("La codificación del adjunto en el respaldo no es válida.");
  }
  const binary=atob(value),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return bytes;
}
function iso(value){
  const time=Date.parse(value);
  if(!Number.isFinite(time))throw new Error("La fecha del respaldo no es válida.");
  return new Date(time).toISOString();
}
export async function createEssenceBackup(snapshot,{now=new Date().toISOString()}={}){
  if(!snapshot||typeof snapshot!=="object"||snapshot.schemaVersion!==1)throw new Error("No se pudo crear el respaldo: snapshot incompatible.");
  const data={};
  let attachmentBytes=0;
  for(const name of COLLECTIONS){
    const rows=assertArray(snapshot[name] ?? (name==="macerations" ? [] : undefined),name);
    if(name!=="documents"){data[name]=rows;continue;}
    data.documents=await Promise.all(rows.map(async item=>{
      const {attachment,...record}=item;
      if(!attachment){
        if(record.fileName)throw new Error("Falta el adjunto local de "+record.title+".");
        return {record,attachment:null};
      }
      if(typeof attachment.arrayBuffer!=="function")throw new Error("El adjunto de "+record.title+" no se puede exportar.");
      const buffer=await attachment.arrayBuffer();
      attachmentBytes+=buffer.byteLength;
      if(buffer.byteLength!==record.fileSize||attachment.type!==record.fileType||attachmentBytes>24*1024*1024){
        throw new Error("Los adjuntos superan el límite del respaldo o no coinciden con sus metadatos.");
      }
      return {record,attachment:{name:record.fileName,type:record.fileType,size:buffer.byteLength,base64:bytesToBase64(new Uint8Array(buffer))}};
    }));
  }
  return {
    appId:ESSENCE_BACKUP_APP_ID,
    schemaVersion:ESSENCE_BACKUP_SCHEMA_VERSION,
    exportedAt:iso(now),
    data
  };
}
export function parseEssenceBackup(source){
  if(typeof source!=="string"||source.length===0)throw new Error("Seleccioná un archivo de respaldo JSON.");
  if(source.length>ESSENCE_BACKUP_MAX_TEXT_BYTES)throw new Error("El respaldo supera el límite de 40 MB.");
  let backup;
  try{backup=JSON.parse(source);}catch{throw new Error("El archivo no contiene JSON válido.");}
  if(!backup||backup.appId!==ESSENCE_BACKUP_APP_ID||backup.schemaVersion!==ESSENCE_BACKUP_SCHEMA_VERSION){
    throw new Error("El archivo no corresponde a un respaldo compatible de JB Perfume Lab.");
  }
  iso(backup.exportedAt);
  if(!backup.data||typeof backup.data!=="object"||Array.isArray(backup.data))throw new Error("El respaldo no contiene datos de laboratorio.");
  const data={};
  for(const name of COLLECTIONS)data[name]=assertArray(backup.data[name] ?? (name==="macerations" ? [] : undefined),name);
  let attachmentBytes=0;
  data.documents=data.documents.map(item=>{
    if(!item||typeof item!=="object"||!item.record||typeof item.record!=="object")throw new Error("Un documento del respaldo está incompleto.");
    if(!item.attachment){
      if(item.record.fileName)throw new Error("Falta el adjunto de "+item.record.title+". El respaldo está incompleto.");
      return {record:item.record,attachment:null};
    }
    const meta=item.attachment;
    const bytes=base64ToBytes(meta.base64);
    attachmentBytes+=bytes.byteLength;
    if(attachmentBytes>24*1024*1024||meta.size!==bytes.byteLength||meta.name!==item.record.fileName||meta.type!==item.record.fileType){
      throw new Error("Los metadatos del adjunto no coinciden o exceden el límite de 24 MB.");
    }
    const file=new Blob([bytes],{type:meta.type});
    Object.defineProperty(file,"name",{value:meta.name,enumerable:true});
    return {record:item.record,attachment:file};
  });
  return {schemaVersion:1,...data};
}
