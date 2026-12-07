import { validateFinishedStockBatch, recordFinishedStockMovement } from "./finished-stock-model.js";
import { calculateProductionCostSheet } from "./production-cost-model.js";
export const INVENTORY_STOCKTAKE_SCHEMA_VERSION=1;
const clean=(value,limit,label,required=false)=>{const text=String(value??"").trim().replace(/\s+/g," ");if(required&&!text)throw new Error(label+" es obligatorio.");if(text.length>limit)throw new Error(label+" no puede superar "+limit+" caracteres.");return text;};
const integer=(value,label,{min=0,max=1000000}={})=>{const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw new Error(label+" debe ser un entero válido.");return n;};
const iso=(value,label)=>{const text=clean(value,40,label,true),time=Date.parse(text);if(!Number.isFinite(time))throw new Error(label+" no es una fecha válida.");return new Date(time).toISOString();};
const makeId=prefix=>prefix+"-"+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9));

export function validateInventoryStocktake(record){
  if(!record||typeof record!=="object"||Array.isArray(record))throw new Error("El conteo físico no es válido.");
  if(record.schemaVersion!==INVENTORY_STOCKTAKE_SCHEMA_VERSION)throw new Error("La versión del conteo físico no es compatible.");
  if(!Array.isArray(record.lines)||record.lines.length<1||record.lines.length>20)throw new Error("El conteo debe contener entre 1 y 20 presentaciones.");
  const ids=new Set(),lines=record.lines.map(line=>{
    const packagingId=clean(line?.packagingId,120,"Presentación",true);if(ids.has(packagingId))throw new Error("No repitas presentaciones en un mismo conteo.");ids.add(packagingId);
    const expectedUnits=integer(line.expectedUnits,"Las unidades esperadas"),countedUnits=integer(line.countedUnits,"Las unidades físicas"),variance=integer(line.variance,"La diferencia",{min:-1000000,max:1000000});
    if(variance!==countedUnits-expectedUnits)throw new Error("La diferencia del conteo no coincide con las cantidades registradas.");
    const movementId=line.movementId?clean(line.movementId,120,"Movimiento"):null;
    if((variance===0)!==(!movementId))throw new Error("El ajuste del conteo no coincide con su diferencia.");
    const sizeMl=Number(line.sizeMl);if(!Number.isFinite(sizeMl)||sizeMl<=0)throw new Error("El tamaño de una presentación no es válido.");
    return {packagingId,sizeMl,expectedUnits,countedUnits,variance,movementId};
  });
  const movementIds=lines.map(x=>x.movementId).filter(Boolean);if(new Set(movementIds).size!==movementIds.length)throw new Error("No repitas identificadores de ajuste.");
  return {schemaVersion:1,id:clean(record.id,120,"Identificador",true),stockBatchId:clean(record.stockBatchId,120,"Lote de inventario",true),productName:clean(record.productName,120,"Producto",true),batchCode:clean(record.batchCode,80,"Código de lote",true),sourceUpdatedAt:iso(record.sourceUpdatedAt,"La versión del inventario contada"),createdAt:iso(record.createdAt,"La fecha del conteo"),notes:clean(record.notes,500,"Observaciones"),lines,totalExpectedUnits:lines.reduce((s,x)=>s+x.expectedUnits,0),totalCountedUnits:lines.reduce((s,x)=>s+x.countedUnits,0),netVariance:lines.reduce((s,x)=>s+x.variance,0),adjustmentMovementIds:movementIds};
}
export function createInventoryStocktake(batch,input={}, {id=input.id??makeId("count"),now=new Date().toISOString()}={}){
  const current=validateFinishedStockBatch(batch);
  if(!Array.isArray(input.counts)||input.counts.length!==current.packagings.length)throw new Error("Registrá el conteo físico de todas las presentaciones del lote.");
  const counts=new Map();for(const row of input.counts){const key=clean(row?.packagingId,120,"Presentación",true);if(counts.has(key))throw new Error("No repitas presentaciones en el conteo.");counts.set(key,integer(row.countedUnits,"Las unidades físicas"));}
  if(current.packagings.some(row=>!counts.has(row.id)))throw new Error("Falta contar una o más presentaciones.");
  if([...counts.keys()].some(key=>!current.packagings.some(row=>row.id===key)))throw new Error("El conteo incluye una presentación que no pertenece al lote.");
  const sourceUpdatedAt=current.updatedAt;let adjustedBatch=current;
  const lines=current.packagings.map(row=>{
    const countedUnits=counts.get(row.id),expectedUnits=row.unitsAvailable,variance=countedUnits-expectedUnits,movementId=variance?makeId("count-adjust"):null;
    if(variance)adjustedBatch=recordFinishedStockMovement(adjustedBatch,{packagingId:row.id,type:variance>0?"adjustment_in":"adjustment_out",quantity:Math.abs(variance),notes:"Conciliación de conteo físico "+now.slice(0,10)+(input.notes?": "+input.notes:""),movedAt:now},{id:movementId,now});
    return {packagingId:row.id,sizeMl:row.sizeMl,expectedUnits,countedUnits,variance,movementId};
  });
  const stocktake=validateInventoryStocktake({schemaVersion:1,id,stockBatchId:current.id,productName:current.productName,batchCode:current.batchCode,sourceUpdatedAt,createdAt:now,notes:input.notes??"",lines});
  return {stocktake,adjustedBatch};
}
const zero=()=>({NIO:0,USD:0});
export function buildInventoryReport({finishedStock=[],costSheets=[],productions=[]}={}, {now=new Date().toISOString()}={}){
  const stocks=Array.isArray(finishedStock)?finishedStock.map(row=>validateFinishedStockBatch(row)):[],sheets=Array.isArray(costSheets)?costSheets:[];
  const summary={batches:stocks.length,presentations:0,unitsProduced:0,unitsAvailable:0,salesUnits:0,sampleUnits:0,giftUnits:0,damageUnits:0,returnUnits:0,adjustmentInUnits:0,adjustmentOutUnits:0,packagedMl:0,looseMl:0,shrinkageMl:0,stockValue:zero()};
  const items=[],movements=[];
  for(const batch of stocks){
    summary.packagedMl+=batch.packagedMl;summary.looseMl+=batch.looseMl;summary.shrinkageMl+=batch.shrinkageMl;
    const sheet=sheets.find(row=>row.stockBatchId===batch.id),cost=sheet?calculateProductionCostSheet(sheet,batch):null;
    for(const pack of batch.packagings){
      const related=batch.movements.filter(row=>row.packagingId===pack.id),count=type=>related.filter(row=>row.type===type).reduce((s,row)=>s+row.quantity,0);
      const unit=cost?.unitCostsByPresentation.find(row=>row.packagingId===pack.id)?.unitCostByCurrency??zero(),value={NIO:unit.NIO*pack.unitsAvailable,USD:unit.USD*pack.unitsAvailable};
      summary.presentations++;summary.unitsProduced+=pack.unitsProduced;summary.unitsAvailable+=pack.unitsAvailable;
      for(const [field,type] of [["salesUnits","sale"],["sampleUnits","sample"],["giftUnits","gift"],["damageUnits","damage"],["returnUnits","return"],["adjustmentInUnits","adjustment_in"],["adjustmentOutUnits","adjustment_out"]])summary[field]+=count(type);
      summary.stockValue.NIO+=value.NIO;summary.stockValue.USD+=value.USD;
      items.push({stockBatchId:batch.id,productName:batch.productName,batchCode:batch.batchCode,packagingId:pack.id,sizeMl:pack.sizeMl,unitsProduced:pack.unitsProduced,unitsAvailable:pack.unitsAvailable,salesUnits:count("sale"),sampleUnits:count("sample"),giftUnits:count("gift"),damageUnits:count("damage"),returnUnits:count("return"),adjustmentInUnits:count("adjustment_in"),adjustmentOutUnits:count("adjustment_out"),unitCostNIO:unit.NIO,unitCostUSD:unit.USD,inventoryValueNIO:value.NIO,inventoryValueUSD:value.USD,costingAvailable:Boolean(cost)});
      for(const movement of related)movements.push({productName:batch.productName,batchCode:batch.batchCode,sizeMl:pack.sizeMl,type:movement.type,quantity:movement.quantity,movedAt:movement.movedAt,notes:movement.notes});
    }
  }
  for(const field of ["packagedMl","looseMl","shrinkageMl"])summary[field]=Number(summary[field].toFixed(6));
  for(const currency of ["NIO","USD"])summary.stockValue[currency]=Number(summary.stockValue[currency].toFixed(4));
  movements.sort((a,b)=>a.movedAt.localeCompare(b.movedAt));
  const withCost=stocks.filter(batch=>sheets.some(sheet=>sheet.stockBatchId===batch.id)).length;
  return {generatedAt:iso(now,"La fecha del informe"),summary,items,movements,productionCount:Array.isArray(productions)?productions.filter(row=>row.status==="executed").length:0,costingCoverage:{withCost,withoutCost:stocks.length-withCost}};
}
const csvCell=value=>{let text=String(value??"");if(/^[\s]*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';};
export function toInventoryCsv(report){
  if(!report||!Array.isArray(report.items)||!Array.isArray(report.movements))throw new Error("El informe de inventario no tiene formato válido.");
  const header=["Producto","Lote","Presentación ml","Unidades producidas","Unidades disponibles","Ventas","Muestras","Regalos","Daños/pérdidas","Devoluciones","Ajustes entrada","Ajustes salida","Costo unitario NIO","Costo unitario USD","Valor disponible NIO","Valor disponible USD","Costeo disponible"];
  const rows=report.items.map(x=>[x.productName,x.batchCode,x.sizeMl,x.unitsProduced,x.unitsAvailable,x.salesUnits,x.sampleUnits,x.giftUnits,x.damageUnits,x.returnUnits,x.adjustmentInUnits,x.adjustmentOutUnits,x.unitCostNIO,x.unitCostUSD,x.inventoryValueNIO,x.inventoryValueUSD,x.costingAvailable?"Sí":"No"]);
  return [header,...rows].map(row=>row.map(csvCell).join(",")).join("\r\n");
}
