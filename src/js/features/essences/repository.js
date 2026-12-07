import { validateEssenceProfile, validateEssenceLot } from "./model.js";
const DB_NAME="jb-perfume-lab-essence-catalog", DB_VERSION=2, STORE_NAME="essences", LOT_STORE_NAME="lots";
const FALLBACK_KEY="jb-perfume-lab-essences-v1", LOT_FALLBACK_KEY="jb-perfume-lab-essence-lots-v1";
function requestResult(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Falló una operación del catálogo."));});}
function transactionFinished(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||new Error("La operación local fue cancelada."));tx.onerror=()=>reject(tx.error||new Error("Falló la transacción local."));});}
function defaultStorage(){try{return globalThis.localStorage;}catch{return null;}}
function readFallback(storage,key,validator,label){if(!storage)throw new Error("El almacenamiento local no está disponible.");const raw=storage.getItem(key);if(!raw)return [];const value=JSON.parse(raw);if(!Array.isArray(value))throw new Error("El respaldo de "+label+" no tiene formato válido.");return value.map(validator);}
function writeFallback(storage,key,records,validator){if(!storage)throw new Error("El almacenamiento local no está disponible.");storage.setItem(key,JSON.stringify(records.map(validator)));}
export function createEssenceRepository({indexedDBApi=globalThis.indexedDB,storage=defaultStorage()}={}){
 let databasePromise=null,fallbackRequired=!indexedDBApi;
 async function openDatabase(){
  if(fallbackRequired)return null;
  if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
   const request=indexedDBApi.open(DB_NAME,DB_VERSION);
   request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE_NAME))db.createObjectStore(STORE_NAME, { keyPath: "id" });if(!db.objectStoreNames.contains(LOT_STORE_NAME))db.createObjectStore(LOT_STORE_NAME,{keyPath:"id"});};
   request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};
   request.onerror=()=>reject(request.error||new Error("No se pudo abrir el catálogo local."));
   request.onblocked=()=>reject(new Error("Cerrá otras pestañas de JB Perfume Lab para actualizar el catálogo."));
  }).catch(()=>{fallbackRequired=true;databasePromise=Promise.resolve(null);return null;});
  return databasePromise;
 }
 async function readStore(store,key,validator,label){const db=await openDatabase();if(!db)return readFallback(storage,key,validator,label);const tx=db.transaction(store,"readonly"),finished=transactionFinished(tx),records=await requestResult(tx.objectStore(store).getAll());await finished;return records.map(validator);}
 async function list(){return (await readStore(STORE_NAME,FALLBACK_KEY,validateEssenceProfile,"esencias")).sort((a,b)=>a.identity.name.localeCompare(b.identity.name,"es",{sensitivity:"base"}));}
 async function get(id){const db=await openDatabase();let item;if(!db)item=readFallback(storage,FALLBACK_KEY,validateEssenceProfile,"esencias").find(x=>x.id===id);else{const tx=db.transaction(STORE_NAME,"readonly"),finished=transactionFinished(tx);item=await requestResult(tx.objectStore(STORE_NAME).get(id));await finished;}return item?validateEssenceProfile(item):null;}
 async function put(profile){const item=validateEssenceProfile(profile),db=await openDatabase();if(!db){const records=readFallback(storage,FALLBACK_KEY,validateEssenceProfile,"esencias"),i=records.findIndex(x=>x.id===item.id);if(i<0)records.push(item);else records[i]=item;writeFallback(storage,FALLBACK_KEY,records,validateEssenceProfile);}else{const tx=db.transaction(STORE_NAME,"readwrite");tx.objectStore(STORE_NAME).put(item);await transactionFinished(tx);}return item;}
 async function listLots(){return (await readStore(LOT_STORE_NAME,LOT_FALLBACK_KEY,validateEssenceLot,"lotes")).sort((a,b)=>b.purchasedAt.localeCompare(a.purchasedAt));}
 async function listLotsByEssence(id){return (await listLots()).filter(x=>x.essenceId===id);}
 async function getLot(id){const db=await openDatabase();let item;if(!db)item=readFallback(storage,LOT_FALLBACK_KEY,validateEssenceLot,"lotes").find(x=>x.id===id);else{const tx=db.transaction(LOT_STORE_NAME,"readonly"),finished=transactionFinished(tx);item=await requestResult(tx.objectStore(LOT_STORE_NAME).get(id));await finished;}return item?validateEssenceLot(item):null;}
 async function putLot(lot){const item=validateEssenceLot(lot);if(!await get(item.essenceId))throw new Error("El lote debe estar vinculado a una esencia existente.");const db=await openDatabase();if(!db){const records=readFallback(storage,LOT_FALLBACK_KEY,validateEssenceLot,"lotes"),i=records.findIndex(x=>x.id===item.id);if(i<0)records.push(item);else records[i]=item;writeFallback(storage,LOT_FALLBACK_KEY,records,validateEssenceLot);}else{const tx=db.transaction(LOT_STORE_NAME,"readwrite");tx.objectStore(LOT_STORE_NAME).put(item);await transactionFinished(tx);}return item;}
 async function removeLot(id){const db=await openDatabase();if(!db){const records=readFallback(storage,LOT_FALLBACK_KEY,validateEssenceLot,"lotes").filter(x=>x.id!==id);writeFallback(storage,LOT_FALLBACK_KEY,records,validateEssenceLot);}else{const tx=db.transaction(LOT_STORE_NAME,"readwrite");tx.objectStore(LOT_STORE_NAME).delete(id);await transactionFinished(tx);}}
 async function remove(id){if((await listLotsByEssence(id)).length)throw new Error("No se puede eliminar esta esencia porque tiene lotes asociados. Eliminá sus lotes primero.");const db=await openDatabase();if(!db){const records=readFallback(storage,FALLBACK_KEY,validateEssenceProfile,"esencias").filter(x=>x.id!==id);writeFallback(storage,FALLBACK_KEY,records,validateEssenceProfile);}else{const tx=db.transaction(STORE_NAME,"readwrite");tx.objectStore(STORE_NAME).delete(id);await transactionFinished(tx);}}
 async function clear(){const db=await openDatabase();if(!db){if(!storage)throw new Error("El almacenamiento local no está disponible.");storage.removeItem(FALLBACK_KEY);storage.removeItem(LOT_FALLBACK_KEY);}else{const tx=db.transaction([STORE_NAME,LOT_STORE_NAME],"readwrite");tx.objectStore(STORE_NAME).clear();tx.objectStore(LOT_STORE_NAME).clear();await transactionFinished(tx);}}
 return {list,get,put,remove,clear,listLots,listLotsByEssence,getLot,putLot,removeLot,getStorageMode:()=>fallbackRequired?"localStorage":"IndexedDB"};
}
