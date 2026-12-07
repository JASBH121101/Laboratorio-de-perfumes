import { validateEssenceProfile, validateEssenceLot } from "./model.js";
import { validateEssenceDocument, validateDocumentAttachment } from "./evidence-model.js";
import { validateEssenceFormula } from "./formula-model.js";
import { validateEssenceProductionPlan, executeEssenceProductionPlan } from "./production-model.js";
import { validateFinishedStockBatch, recordFinishedStockMovement } from "./finished-stock-model.js";
import { validateProductionCostSheet } from "./production-cost-model.js";
import { validateInventoryStocktake } from "./inventory-model.js";
import { validateMacerationBatch } from "./maceration-model.js";

const DB_NAME="jb-perfume-lab-essence-catalog", DB_VERSION=8;
const STORE="essences", LOTS="lots", DOCUMENTS="documents", FORMULAS="formulas", PRODUCTIONS="productions", FINISHED_STOCK="finishedStock", COST_SHEETS="costSheets", STOCKTAKES="stocktakes", MACERATIONS="macerations";
const KEYS={
  essences:"jb-perfume-lab-essences-v1",
  lots:"jb-perfume-lab-essence-lots-v1",
  documents:"jb-perfume-lab-essence-documents-v1",
  formulas:"jb-perfume-lab-essence-formulas-v1",
  productions:"jb-perfume-lab-essence-productions-v1",
  finishedStock:"jb-perfume-lab-finished-stock-v1",
  costSheets:"jb-perfume-lab-production-cost-sheets-v1",
  stocktakes:"jb-perfume-lab-inventory-stocktakes-v1",
  macerations:"jb-perfume-lab-maceration-batches-v1"
};
const requestResult=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error||new Error("Falló una operación del catálogo local."));
});
const transactionFinished=tx=>new Promise((resolve,reject)=>{
  tx.oncomplete=()=>resolve();
  tx.onabort=()=>reject(tx.error||new Error("La operación local fue cancelada."));
  tx.onerror=()=>reject(tx.error||new Error("Falló la transacción local."));
});
function defaultStorage(){try{return globalThis.localStorage;}catch{return null;}}
function readFallback(storage,key,validator,label){
  if(!storage)throw new Error("El almacenamiento local no está disponible.");
  const raw=storage.getItem(key);if(!raw)return [];
  const records=JSON.parse(raw);
  if(!Array.isArray(records))throw new Error("El respaldo de "+label+" no tiene formato válido.");
  return records.map(validator);
}
function writeFallback(storage,key,records,validator){
  if(!storage)throw new Error("El almacenamiento local no está disponible.");
  storage.setItem(key,JSON.stringify(records.map(validator)));
}

export function createEssenceRepository({indexedDBApi=globalThis.indexedDB,storage=defaultStorage()}={}){
  let databasePromise=null,fallbackRequired=!indexedDBApi;
  async function openDatabase(){
    if(fallbackRequired)return null;
    if(!databasePromise)databasePromise=new Promise((resolve,reject)=>{
      const request=indexedDBApi.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:"id"});
        if(!db.objectStoreNames.contains(LOTS))db.createObjectStore(LOTS,{keyPath:"id"});
        if(!db.objectStoreNames.contains(DOCUMENTS))db.createObjectStore(DOCUMENTS,{keyPath:"id"});
        if(!db.objectStoreNames.contains(FORMULAS))db.createObjectStore(FORMULAS,{keyPath:"id"});
        if(!db.objectStoreNames.contains(PRODUCTIONS))db.createObjectStore(PRODUCTIONS,{keyPath:"id"});
        if(!db.objectStoreNames.contains(FINISHED_STOCK))db.createObjectStore(FINISHED_STOCK,{keyPath:"id"});
        if(!db.objectStoreNames.contains(COST_SHEETS))db.createObjectStore(COST_SHEETS,{keyPath:"id"});
        if(!db.objectStoreNames.contains(STOCKTAKES))db.createObjectStore(STOCKTAKES,{keyPath:"id"});
        if(!db.objectStoreNames.contains(MACERATIONS))db.createObjectStore(MACERATIONS,{keyPath:"id"});
      };
      request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result);};
      request.onerror=()=>reject(request.error||new Error("No se pudo abrir el catálogo local."));
      request.onblocked=()=>reject(new Error("Cerrá otras pestañas de JB Perfume Lab para actualizar el catálogo."));
    }).catch(()=>{fallbackRequired=true;databasePromise=Promise.resolve(null);return null;});
    return databasePromise;
  }
  async function getRaw(store,id){
    const db=await openDatabase();if(!db)return null;
    const tx=db.transaction(store,"readonly"),finished=transactionFinished(tx);
    const record=await requestResult(tx.objectStore(store).get(id));await finished;return record??null;
  }
  async function readStore(store,key,validator,label){
    const db=await openDatabase();if(!db)return readFallback(storage,key,validator,label);
    const tx=db.transaction(store,"readonly"),finished=transactionFinished(tx);
    const rows=await requestResult(tx.objectStore(store).getAll());await finished;
    return rows.map(validator);
  }
  async function writeOne(store,key,record,validator,label){
    const db=await openDatabase();
    if(!db){
      const rows=readFallback(storage,key,validator,label),index=rows.findIndex(item=>item.id===record.id);
      if(index<0)rows.push(record);else rows[index]=record;
      writeFallback(storage,key,rows,validator);return;
    }
    const tx=db.transaction(store,"readwrite");tx.objectStore(store).put(record);await transactionFinished(tx);
  }
  async function deleteOne(store,key,id,validator,label){
    const db=await openDatabase();
    if(!db){
      const rows=readFallback(storage,key,validator,label).filter(item=>item.id!==id);
      writeFallback(storage,key,rows,validator);return;
    }
    const tx=db.transaction(store,"readwrite");tx.objectStore(store).delete(id);await transactionFinished(tx);
  }

  async function list(){
    return (await readStore(STORE,KEYS.essences,validateEssenceProfile,"esencias"))
      .sort((a,b)=>a.identity.name.localeCompare(b.identity.name,"es",{sensitivity:"base"}));
  }
  async function get(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.essences,validateEssenceProfile,"esencias").find(x=>x.id===id);
    else row=await getRaw(STORE,id);
    return row?validateEssenceProfile(row):null;
  }
  async function put(profile){
    const row=validateEssenceProfile(profile);
    await writeOne(STORE,KEYS.essences,row,validateEssenceProfile,"esencias");return row;
  }

  async function listLots(){
    return (await readStore(LOTS,KEYS.lots,validateEssenceLot,"lotes"))
      .sort((a,b)=>b.purchasedAt.localeCompare(a.purchasedAt));
  }
  async function listLotsByEssence(id){return (await listLots()).filter(x=>x.essenceId===id);}
  async function getLot(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.lots,validateEssenceLot,"lotes").find(x=>x.id===id);
    else row=await getRaw(LOTS,id);
    return row?validateEssenceLot(row):null;
  }
  async function putLot(lot){
    const row=validateEssenceLot(lot);
    if(!await get(row.essenceId))throw new Error("El lote debe estar vinculado a una esencia existente.");
    if((await listDocuments()).some(doc=>doc.lotId===row.id)&&!await getLot(row.id)){
      throw new Error("El lote no puede crearse con un identificador usado por un documento.");
    }
    await writeOne(LOTS,KEYS.lots,row,validateEssenceLot,"lotes");return row;
  }
  async function removeLot(id){
    if((await listDocuments()).some(doc=>doc.lotId===id))throw new Error("No se puede eliminar el lote porque tiene documentos vinculados.");
    if((await listProductionPlans()).some(plan=>plan.components.some(component=>component.lotId===id))){
      throw new Error("No se puede eliminar el lote porque tiene historial de fabricación vinculado.");
    }
    if((await listFormulas()).some(formula=>formula.components.some(component=>component.lotId===id))){
      throw new Error("No se puede eliminar el lote porque aparece en una hoja de formulación guardada.");
    }
    await deleteOne(LOTS,KEYS.lots,id,validateEssenceLot,"lotes");
  }

  function docMetadata(row){
    const {attachment,...metadata}=row;
    return {...validateEssenceDocument(metadata),hasAttachment:Boolean(attachment)};
  }
  async function listDocuments(){
    const db=await openDatabase();
    if(!db)return readFallback(storage,KEYS.documents,validateEssenceDocument,"documentos")
      .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
    const tx=db.transaction(DOCUMENTS,"readonly"),finished=transactionFinished(tx);
    const rows=await requestResult(tx.objectStore(DOCUMENTS).getAll());await finished;
    return rows.map(docMetadata).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  async function getDocument(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.documents,validateEssenceDocument,"documentos").find(x=>x.id===id);
    else row=await getRaw(DOCUMENTS,id);
    return row?docMetadata(row):null;
  }
  async function putDocument(document,{attachment=null}={}){
    const file=attachment?validateDocumentAttachment(attachment):{};
    const row=validateEssenceDocument({...document,...file});
    if(!await get(row.essenceId))throw new Error("El documento debe estar vinculado a una esencia existente.");
    if(row.lotId){
      const lot=await getLot(row.lotId);
      if(!lot||lot.essenceId!==row.essenceId)throw new Error("El lote del documento no corresponde a la esencia seleccionada.");
    }
    const db=await openDatabase();
    if(!db){
      if(attachment)throw new Error("Los adjuntos requieren IndexedDB. Guardá la URL del documento en su lugar.");
      await writeOne(DOCUMENTS,KEYS.documents,row,validateEssenceDocument,"documentos");return row;
    }
    const previous=await getRaw(DOCUMENTS,row.id);
    const tx=db.transaction(DOCUMENTS,"readwrite");
    tx.objectStore(DOCUMENTS).put({...row,attachment:attachment??previous?.attachment??null});
    await transactionFinished(tx);return row;
  }
  async function getDocumentAttachment(id){
    const row=await getRaw(DOCUMENTS,id);return row?.attachment??null;
  }
  async function removeDocument(id){
    await deleteOne(DOCUMENTS,KEYS.documents,id,validateEssenceDocument,"documentos");
  }

  async function listFormulas(){
    return (await readStore(FORMULAS,KEYS.formulas,validateEssenceFormula,"hojas de formulación"))
      .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }
  async function getFormula(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.formulas,validateEssenceFormula,"hojas de formulación").find(x=>x.id===id);
    else row=await getRaw(FORMULAS,id);
    return row?validateEssenceFormula(row):null;
  }
  async function putFormula(formula){
    const row=validateEssenceFormula(formula);
    for(const component of row.components){
      const lot=await getLot(component.lotId);
      if(!lot||lot.essenceId!==component.essenceId)throw new Error("Cada materia debe vincularse a un lote existente de esa misma esencia.");
    }
    await writeOne(FORMULAS,KEYS.formulas,row,validateEssenceFormula,"hojas de formulación");return row;
  }
  async function removeFormula(id){
    if((await listProductionPlans()).some(plan=>plan.formulaId===id))throw new Error("No se puede eliminar la hoja porque tiene órdenes de fabricación asociadas.");
    await deleteOne(FORMULAS,KEYS.formulas,id,validateEssenceFormula,"hojas de formulación");
  }

  async function listProductionPlans(){
    return (await readStore(PRODUCTIONS,KEYS.productions,validateEssenceProductionPlan,"órdenes de fabricación"))
      .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  async function getProductionPlan(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.productions,validateEssenceProductionPlan,"órdenes de fabricación").find(x=>x.id===id);
    else row=await getRaw(PRODUCTIONS,id);
    return row?validateEssenceProductionPlan(row):null;
  }
  async function putProductionPlan(plan){
    const row=validateEssenceProductionPlan(plan);
    if(row.status!=="planned")throw new Error("Solo se pueden guardar órdenes nuevas en estado pendiente.");
    if(await getProductionPlan(row.id))throw new Error("El identificador de la orden ya existe.");
    const plans=await listProductionPlans();
    if(plans.some(item=>item.batchCode.toLocaleLowerCase("es")===row.batchCode.toLocaleLowerCase("es"))){
      throw new Error("Ese código de producción ya está registrado.");
    }
    const lots=await listLots();
    for(const component of row.components){
      const lot=lots.find(item=>item.id===component.lotId);
      if(!lot||lot.essenceId!==component.essenceId)throw new Error("La orden contiene un lote inexistente o vinculado a otra esencia.");
      if(component.plannedMl>lot.remainingMl)throw new Error("El saldo cambió: el lote "+(lot.lotCode||lot.id)+" ya no tiene la cantidad planificada.");
    }
    await writeOne(PRODUCTIONS,KEYS.productions,row,validateEssenceProductionPlan,"órdenes de fabricación");
    return row;
  }
  async function executeProductionPlan(id,{actualOutputMl,actualConsumptions,executedAt=new Date().toISOString()}={}){
    const db=await openDatabase();
    if(!db){
      const originalLots=readFallback(storage,KEYS.lots,validateEssenceLot,"lotes");
      const originalPlans=readFallback(storage,KEYS.productions,validateEssenceProductionPlan,"órdenes de fabricación");
      const plan=originalPlans.find(item=>item.id===id);
      if(!plan)throw new Error("No se encontró la orden de fabricación.");
      const executed=executeEssenceProductionPlan(plan,{actualOutputMl,actualConsumptions,executedAt});
      const updatedLots=originalLots.map(lot=>{
        const component=executed.components.find(item=>item.lotId===lot.id);
        if(!component)return lot;
        if(lot.essenceId!==component.essenceId)throw new Error("El lote ya no corresponde a la esencia de la orden.");
        if(component.actualMl>lot.remainingMl)throw new Error("Saldo insuficiente en "+(lot.lotCode||lot.id)+": disponible "+lot.remainingMl+" ml, solicitado "+component.actualMl+" ml.");
        return validateEssenceLot({...lot,remainingMl:Number((lot.remainingMl-component.actualMl).toFixed(6)),updatedAt:executedAt});
      });
      const updatedPlans=originalPlans.map(item=>item.id===id?executed:item);
      const oldLots=storage.getItem(KEYS.lots),oldPlans=storage.getItem(KEYS.productions);
      try{
        writeFallback(storage,KEYS.lots,updatedLots,validateEssenceLot);
        writeFallback(storage,KEYS.productions,updatedPlans,validateEssenceProductionPlan);
      }catch(error){
        try{if(oldLots===null)storage.removeItem(KEYS.lots);else storage.setItem(KEYS.lots,oldLots);}catch{}
        try{if(oldPlans===null)storage.removeItem(KEYS.productions);else storage.setItem(KEYS.productions,oldPlans);}catch{}
        throw error;
      }
      return executed;
    }
    const tx=db.transaction([LOTS,PRODUCTIONS],"readwrite");
    const finished=transactionFinished(tx);
    let failure=null,result=null;
    const abortWith=(error)=>{failure=error;try{tx.abort();}catch{}};
    const planRequest=tx.objectStore(PRODUCTIONS).get(id);
    planRequest.onerror=()=>abortWith(planRequest.error||new Error("No se pudo leer la orden."));
    planRequest.onsuccess=()=>{
      try{
        const plan=validateEssenceProductionPlan(planRequest.result);
        const lotRows=new Map();
        const requests=plan.components.map(component=>({
          lotId:component.lotId,
          request:tx.objectStore(LOTS).get(component.lotId)
        }));
        let pending=requests.length;
        if(!pending)throw new Error("La orden no contiene lotes.");
        const finishLots=()=>{
          pending-=1;
          if(pending!==0)return;
          try{
            const executed=executeEssenceProductionPlan(plan,{actualOutputMl,actualConsumptions,executedAt});
            const updated=[];
            for(const component of executed.components){
              const lot=validateEssenceLot(lotRows.get(component.lotId));
              if(lot.essenceId!==component.essenceId)throw new Error("El lote ya no corresponde a la esencia de la orden.");
              if(component.actualMl>lot.remainingMl)throw new Error("Saldo insuficiente en "+(lot.lotCode||lot.id)+": disponible "+lot.remainingMl+" ml, solicitado "+component.actualMl+" ml.");
              updated.push(validateEssenceLot({...lot,remainingMl:Number((lot.remainingMl-component.actualMl).toFixed(6)),updatedAt:executedAt}));
            }
            const lotStore=tx.objectStore(LOTS);
            updated.forEach(lot=>lotStore.put(lot));
            tx.objectStore(PRODUCTIONS).put(executed);
            result=executed;
          }catch(error){abortWith(error);}
        };
        for(const item of requests){
          item.request.onsuccess=()=>{lotRows.set(item.lotId,item.request.result);finishLots();};
          item.request.onerror=()=>abortWith(item.request.error||new Error("No se pudo consultar un lote."));
        }
      }catch(error){abortWith(error);}
    };
    try{await finished;}catch(error){throw failure||error;}
    if(failure)throw failure;
    return result;
  }


  async function listMacerationBatches(){return (await readStore(MACERATIONS,KEYS.macerations,validateMacerationBatch,"lotes de maceración")).sort((a,b)=>b.startDate.localeCompare(a.startDate));}
  async function getMacerationBatch(id){
    const db=await openDatabase();let row;
    if(!db)row=readFallback(storage,KEYS.macerations,validateMacerationBatch,"lotes de maceración").find(x=>x.id===id);
    else row=await getRaw(MACERATIONS,id);
    return row?validateMacerationBatch(row):null;
  }
  async function putMacerationBatch(batch){
    const row=validateMacerationBatch(batch),production=await getProductionPlan(row.productionId);
    if(!production||production.status!=="executed")throw new Error("La maceración debe vincularse a una fabricación ejecutada.");
    if(row.batchCode!==production.batchCode||row.productName!==production.productName||row.formulaId!==production.formulaId||row.concentrationPercent!==production.concentrationPercent||row.batchVolumeMl!==production.batchVolumeMl||row.actualOutputMl!==production.actualOutputMl)throw new Error("Los datos del lote de maceración no coinciden con la fabricación vinculada.");
    const existing=await getMacerationBatch(row.id),duplicate=(await listMacerationBatches()).find(item=>item.productionId===row.productionId&&item.id!==row.id);
    if(duplicate)throw new Error("Esta fabricación ya tiene un seguimiento de maceración. Cada fabricación admite un solo registro.");
    if(existing&&existing.productionId!==row.productionId)throw new Error("No se puede reasignar un seguimiento a otra fabricación.");
    if(existing){
      const preserved=(previous,current)=>previous.every(item=>current.some(next=>next.id===item.id&&JSON.stringify(next)===JSON.stringify(item)));
      if(!preserved(existing.evaluations,row.evaluations)||!preserved(existing.extensions,row.extensions))throw new Error("El historial de evaluaciones y extensiones no se puede eliminar ni modificar.");
      if(existing.status==="approved"&&row.status!=="approved")throw new Error("Un lote aprobado no puede volver a un estado anterior.");
    }
    await writeOne(MACERATIONS,KEYS.macerations,row,validateMacerationBatch,"lotes de maceración");return row;
  }

  async function listFinishedStock(){
    return (await readStore(FINISHED_STOCK,KEYS.finishedStock,validateFinishedStockBatch,"inventario terminado"))
      .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  async function getFinishedStock(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.finishedStock,validateFinishedStockBatch,"inventario terminado").find(x=>x.id===id);
    else row=await getRaw(FINISHED_STOCK,id);
    return row?validateFinishedStockBatch(row):null;
  }
  async function putFinishedStock(batch){
    const row=validateFinishedStockBatch(batch);
    const production=await getProductionPlan(row.productionId);
    if(!production||production.status!=="executed"||production.actualOutputMl!==row.actualOutputMl){
      throw new Error("El inventario debe corresponder a una fabricación ejecutada y a su volumen real.");
    }
    const current=await listFinishedStock();
    if(current.some(item=>item.productionId===row.productionId))throw new Error("Esta fabricación ya ingresó al inventario de producto terminado.");
    if(current.some(item=>item.batchCode.toLocaleLowerCase("es")===row.batchCode.toLocaleLowerCase("es")))throw new Error("Ese código de lote ya existe en el inventario terminado.");
    await writeOne(FINISHED_STOCK,KEYS.finishedStock,row,validateFinishedStockBatch,"inventario terminado");
    return row;
  }
  async function recordStockMovement(id,input){
    const db=await openDatabase();
    if(!db){
      const current=await getFinishedStock(id);
      if(!current)throw new Error("No se encontró el lote de producto terminado.");
      const updated=recordFinishedStockMovement(current,input);
      await writeOne(FINISHED_STOCK,KEYS.finishedStock,updated,validateFinishedStockBatch,"inventario terminado");
      return updated;
    }
    const tx=db.transaction(FINISHED_STOCK,"readwrite"),finished=transactionFinished(tx);
    let result=null,failure=null;
    const request=tx.objectStore(FINISHED_STOCK).get(id);
    request.onsuccess=()=>{
      try{
        if(!request.result)throw new Error("No se encontró el lote de producto terminado.");
        result=recordFinishedStockMovement(request.result,input);
        tx.objectStore(FINISHED_STOCK).put(result);
      }catch(error){failure=error;try{tx.abort();}catch{}}
    };
    request.onerror=()=>{failure=request.error;try{tx.abort();}catch{}};
    try{await finished;}catch(error){throw failure||error;}
    if(failure)throw failure;
    return result;
  }
  async function listCostSheets(){
    return (await readStore(COST_SHEETS,KEYS.costSheets,validateProductionCostSheet,"fichas de costos"))
      .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
  }
  async function getCostSheet(id){
    const db=await openDatabase();
    let row;
    if(!db)row=readFallback(storage,KEYS.costSheets,validateProductionCostSheet,"fichas de costos").find(x=>x.id===id);
    else row=await getRaw(COST_SHEETS,id);
    return row?validateProductionCostSheet(row):null;
  }
  async function putCostSheet(sheet){
    const row=validateProductionCostSheet(sheet);
    const production=await getProductionPlan(row.productionId);
    const stock=(await listFinishedStock()).find(item=>item.id===row.stockBatchId);
    if(!production||production.status!=="executed"||!stock||stock.productionId!==row.productionId){
      throw new Error("La ficha de costos debe vincularse a una fabricación ejecutada y su inventario terminado.");
    }
    const current=await getCostSheet(row.id);
    if(current&&current.productionId!==row.productionId)throw new Error("La ficha ya está asociada a otra fabricación.");
    await writeOne(COST_SHEETS,KEYS.costSheets,row,validateProductionCostSheet,"fichas de costos");
    return row;
  }


  async function listInventoryStocktakes(){
    return (await readStore(STOCKTAKES,KEYS.stocktakes,validateInventoryStocktake,"conteos físicos"))
      .sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  }
  async function putInventoryStocktake(stocktake,adjustedBatch){
    const record=validateInventoryStocktake(stocktake),updated=validateFinishedStockBatch(adjustedBatch);
    if(record.stockBatchId!==updated.id)throw new Error("El conteo y el inventario actualizado no corresponden al mismo lote.");
    const db=await openDatabase();
    if(!db){
      const current=await getFinishedStock(record.stockBatchId);
      if(!current)throw new Error("No se encontró el lote para conciliar.");
      if(current.updatedAt!==record.sourceUpdatedAt)throw new Error("El inventario cambió después del conteo. Actualizá la pantalla y realizá un nuevo conteo.");
      const rows=readFallback(storage,KEYS.stocktakes,validateInventoryStocktake,"conteos físicos");
      if(rows.some(item=>item.id===record.id))throw new Error("Este conteo ya fue registrado.");
      const oldStock=storage.getItem(KEYS.finishedStock),oldCounts=storage.getItem(KEYS.stocktakes);
      try{
        const stocks=readFallback(storage,KEYS.finishedStock,validateFinishedStockBatch,"inventario terminado").map(item=>item.id===updated.id?updated:item);
        writeFallback(storage,KEYS.finishedStock,stocks,validateFinishedStockBatch);
        writeFallback(storage,KEYS.stocktakes,[...rows,record],validateInventoryStocktake);
      }catch(error){
        try{if(oldStock===null)storage.removeItem(KEYS.finishedStock);else storage.setItem(KEYS.finishedStock,oldStock);}catch{}
        try{if(oldCounts===null)storage.removeItem(KEYS.stocktakes);else storage.setItem(KEYS.stocktakes,oldCounts);}catch{}
        throw error;
      }
      return {stocktake:record,finishedStock:updated};
    }
    const tx=db.transaction([FINISHED_STOCK,STOCKTAKES],"readwrite"),finished=transactionFinished(tx);
    let failure=null,stockReady=false,countReady=false;
    const stockRequest=tx.objectStore(FINISHED_STOCK).get(record.stockBatchId);
    const countRequest=tx.objectStore(STOCKTAKES).get(record.id);
    const commit=()=>{
      if(!stockReady||!countReady)return;
      try{
        if(!stockRequest.result)throw new Error("No se encontró el lote para conciliar.");
        if(validateFinishedStockBatch(stockRequest.result).updatedAt!==record.sourceUpdatedAt)throw new Error("El inventario cambió después del conteo. Actualizá la pantalla y realizá un nuevo conteo.");
        if(countRequest.result)throw new Error("Este conteo ya fue registrado.");
        tx.objectStore(FINISHED_STOCK).put(updated);
        tx.objectStore(STOCKTAKES).put(record);
      }catch(error){failure=error;try{tx.abort();}catch{}}
    };
    stockRequest.onsuccess=()=>{stockReady=true;commit();};
    countRequest.onsuccess=()=>{countReady=true;commit();};
    stockRequest.onerror=()=>{failure=stockRequest.error||new Error("No se pudo consultar el inventario.");try{tx.abort();}catch{}};
    countRequest.onerror=()=>{failure=countRequest.error||new Error("No se pudo consultar el historial de conteos.");try{tx.abort();}catch{}};
    try{await finished;}catch(error){throw failure||error;}
    if(failure)throw failure;
    return {stocktake:record,finishedStock:updated};
  }

  function uniqueRecords(rows,label){
    const ids=new Set();
    for(const row of rows){if(ids.has(row.id))throw new Error("El respaldo contiene identificadores duplicados en "+label+".");ids.add(row.id);}
    return rows;
  }
  async function exportSnapshot(){
    const [essences,lots,formulas,productions,finishedStock,costSheets,stocktakes,macerations]=await Promise.all([
      list(),listLots(),listFormulas(),listProductionPlans(),listFinishedStock(),listCostSheets(),listInventoryStocktakes(),listMacerationBatches()
    ]);
    const db=await openDatabase();
    let documents;
    if(!db)documents=readFallback(storage,KEYS.documents,validateEssenceDocument,"documentos");
    else{
      const tx=db.transaction(DOCUMENTS,"readonly"),finished=transactionFinished(tx);
      documents=await requestResult(tx.objectStore(DOCUMENTS).getAll());await finished;
    }
    return {schemaVersion:1,essences,lots,documents:documents.map(row=>({...validateEssenceDocument(row),attachment:row.attachment??null})),formulas,productions,finishedStock,costSheets,stocktakes,macerations};
  }
  async function restoreSnapshot(snapshot){
    if(!snapshot||typeof snapshot!=="object"||snapshot.schemaVersion!==1)throw new Error("La estructura del respaldo no es compatible.");
    const data=snapshot;
    const rows={
      essences:uniqueRecords((data.essences??[]).map(validateEssenceProfile),"esencias"),
      lots:uniqueRecords((data.lots??[]).map(validateEssenceLot),"lotes"),
      documents:uniqueRecords((data.documents??[]).map(item=>{
        const record=validateEssenceDocument(item.record??item),attachment=item.attachment??null;
        if(record.fileName&&!attachment)throw new Error("El respaldo no contiene el adjunto "+record.fileName+".");
        if(attachment){
          const file=validateDocumentAttachment(attachment);
          if(file.fileName!==record.fileName||file.fileType!==record.fileType||file.fileSize!==record.fileSize)throw new Error("El adjunto de "+record.title+" no coincide con sus metadatos.");
          return {...record,attachment};
        }
        return {...record,attachment:null};
      }),"documentos"),
      formulas:uniqueRecords((data.formulas??[]).map(validateEssenceFormula),"hojas de formulación"),
      productions:uniqueRecords((data.productions??[]).map(validateEssenceProductionPlan),"órdenes de fabricación"),
      finishedStock:uniqueRecords((data.finishedStock??[]).map(validateFinishedStockBatch),"inventario terminado"),
      costSheets:uniqueRecords((data.costSheets??[]).map(validateProductionCostSheet),"fichas de costos"),
      stocktakes:uniqueRecords((data.stocktakes??[]).map(validateInventoryStocktake),"conteos físicos"),
      macerations:uniqueRecords((data.macerations??[]).map(validateMacerationBatch),"lotes de maceración")
    };
    const ids=key=>new Set(rows[key].map(row=>row.id));
    const essenceIds=ids("essences"),lotMap=new Map(rows.lots.map(row=>[row.id,row])),formulaIds=ids("formulas");
    const productionMap=new Map(rows.productions.map(row=>[row.id,row])),stockMap=new Map(rows.finishedStock.map(row=>[row.id,row]));
    for(const lot of rows.lots)if(!essenceIds.has(lot.essenceId))throw new Error("El lote "+lot.id+" apunta a una esencia inexistente.");
    for(const doc of rows.documents)if(!essenceIds.has(doc.essenceId)||(doc.lotId&&lotMap.get(doc.lotId)?.essenceId!==doc.essenceId))throw new Error("El documento "+doc.id+" contiene un vínculo de esencia/lote inválido.");
    for(const formula of rows.formulas)for(const item of formula.components){if(lotMap.get(item.lotId)?.essenceId!==item.essenceId)throw new Error("La hoja "+formula.id+" contiene un lote que no corresponde a su esencia.");}
    for(const plan of rows.productions){
      if(!formulaIds.has(plan.formulaId))throw new Error("La orden "+plan.id+" apunta a una hoja de formulación inexistente.");
      for(const item of plan.components)if(lotMap.get(item.lotId)?.essenceId!==item.essenceId)throw new Error("La orden "+plan.id+" contiene un lote/ esencia incompatible.");
    }
    for(const stock of rows.finishedStock){const production=productionMap.get(stock.productionId);if(!production||production.status!=="executed"||production.actualOutputMl!==stock.actualOutputMl)throw new Error("El inventario "+stock.id+" no corresponde a una fabricación ejecutada.");}
    for(const sheet of rows.costSheets){const production=productionMap.get(sheet.productionId),stock=stockMap.get(sheet.stockBatchId);if(!production||production.status!=="executed"||!stock||stock.productionId!==production.id)throw new Error("La ficha de costos "+sheet.id+" tiene vínculos de fabricación/inventario inválidos.");}
    for(const count of rows.stocktakes)if(!stockMap.has(count.stockBatchId))throw new Error("El conteo "+count.id+" apunta a un lote de inventario inexistente.");
    const seenMacerationProductions=new Set();
    for(const batch of rows.macerations){const production=productionMap.get(batch.productionId);if(!production||production.status!=="executed"||production.batchCode!==batch.batchCode||production.productName!==batch.productName||production.formulaId!==batch.formulaId||production.concentrationPercent!==batch.concentrationPercent||production.batchVolumeMl!==batch.batchVolumeMl||production.actualOutputMl!==batch.actualOutputMl)throw new Error("El seguimiento de maceración "+batch.id+" no coincide con una fabricación ejecutada.");if(seenMacerationProductions.has(batch.productionId))throw new Error("Una fabricación no puede tener dos seguimientos de maceración.");seenMacerationProductions.add(batch.productionId);}
    const db=await openDatabase();
    const stores=[STORE,LOTS,DOCUMENTS,FORMULAS,PRODUCTIONS,FINISHED_STOCK,COST_SHEETS,STOCKTAKES,MACERATIONS];
    const values=[rows.essences,rows.lots,rows.documents,rows.formulas,rows.productions,rows.finishedStock,rows.costSheets,rows.stocktakes,rows.macerations];
    if(!db){
      if(rows.documents.some(row=>row.attachment))throw new Error("Los adjuntos requieren IndexedDB; no se puede restaurar este respaldo en modo localStorage.");
      const keys=Object.values(KEYS),previous=keys.map(key=>storage?.getItem(key)??null);
      try{
        for(let i=0;i<keys.length;i++)writeFallback(storage,keys[i],values[i].map(({attachment,...row})=>row),[validateEssenceProfile,validateEssenceLot,validateEssenceDocument,validateEssenceFormula,validateEssenceProductionPlan,validateFinishedStockBatch,validateProductionCostSheet,validateInventoryStocktake,validateMacerationBatch][i]);
      }catch(error){
        for(let i=0;i<keys.length;i++)try{if(previous[i]===null)storage?.removeItem(keys[i]);else storage?.setItem(keys[i],previous[i]);}catch{}
        throw error;
      }
      return {counts:Object.fromEntries(Object.keys(rows).map(key=>[key,rows[key].length])),storageMode:"localStorage"};
    }
    const tx=db.transaction(stores,"readwrite"),finished=transactionFinished(tx);
    for(let i=0;i<stores.length;i++){
      const store=tx.objectStore(stores[i]);store.clear();
      for(const row of values[i])store.put(row);
    }
    await finished;
    return {counts:Object.fromEntries(Object.keys(rows).map(key=>[key,rows[key].length])),storageMode:"IndexedDB"};
  }

  async function removeEssence(id){
    if((await listLotsByEssence(id)).length)throw new Error("No se puede eliminar una esencia porque tiene lotes asociados.");
    if((await listDocuments()).some(doc=>doc.essenceId===id))throw new Error("No se puede eliminar una esencia porque tiene documentos asociados.");
    if((await listFormulas()).some(formula=>formula.components.some(component=>component.essenceId===id))){
      throw new Error("No se puede eliminar una esencia que aparezca en una hoja de formulación guardada.");
    }
    if((await listProductionPlans()).some(plan=>plan.components.some(component=>component.essenceId===id))){
      throw new Error("No se puede eliminar una esencia con historial de fabricación asociado.");
    }
    await deleteOne(STORE,KEYS.essences,id,validateEssenceProfile,"esencias");
  }
  async function clear(){
    const db=await openDatabase();
    if(!db){for(const key of Object.values(KEYS))storage?.removeItem(key);return;}
    const tx=db.transaction([STORE,LOTS,DOCUMENTS,FORMULAS,PRODUCTIONS,FINISHED_STOCK,COST_SHEETS,STOCKTAKES,MACERATIONS],"readwrite");
    for(const name of [STORE,LOTS,DOCUMENTS,FORMULAS,PRODUCTIONS,FINISHED_STOCK,COST_SHEETS,STOCKTAKES,MACERATIONS])tx.objectStore(name).clear();
    await transactionFinished(tx);
  }
  return {
    list,get,put,remove:removeEssence,clear,
    listLots,listLotsByEssence,getLot,putLot,removeLot,
    listDocuments,getDocument,putDocument,getDocumentAttachment,removeDocument,
    listFormulas,getFormula,putFormula,removeFormula,
    listProductionPlans,getProductionPlan,putProductionPlan,executeProductionPlan,
    listFinishedStock,getFinishedStock,putFinishedStock,recordStockMovement,
    listCostSheets,getCostSheet,putCostSheet,
    listInventoryStocktakes,putInventoryStocktake,listMacerationBatches,getMacerationBatch,putMacerationBatch,exportSnapshot,restoreSnapshot,
    getStorageMode:()=>fallbackRequired?"localStorage":"IndexedDB"
  };
}
