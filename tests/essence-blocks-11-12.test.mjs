import test from "node:test";
import assert from "node:assert/strict";
import { createInventoryStocktake, buildInventoryReport, toInventoryCsv } from "../src/js/features/essences/inventory-model.js";
import { createFinishedStockBatch, recordFinishedStockMovement } from "../src/js/features/essences/finished-stock-model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";
const stamp="2026-12-07T00:00:00.000Z";
function memoryStorage(){const data=new Map();return {getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};}
function stock(){const production={id:"production-11",status:"executed",productName:"Prueba inventario",batchCode:"JB-STOCK-11",actualOutputMl:110};return createFinishedStockBatch(production,{packagings:[{id:"pack-30",sizeMl:30,unitsProduced:3},{id:"pack-10",sizeMl:10,unitsProduced:2}]},{id:"stock-11",now:stamp});}
test("Block 11: physical count creates auditable incoming and outgoing adjustments",()=>{
 const batch=stock(),result=createInventoryStocktake(batch,{counts:[{packagingId:"pack-30",countedUnits:2},{packagingId:"pack-10",countedUnits:4}],notes:"Conteo de prueba"},{id:"count-1",now:stamp});
 assert.equal(result.stocktake.totalExpectedUnits,5);assert.equal(result.stocktake.totalCountedUnits,6);assert.equal(result.stocktake.netVariance,1);
 assert.equal(result.stocktake.lines[0].variance,-1);assert.equal(result.stocktake.lines[1].variance,2);
 assert.equal(result.adjustedBatch.packagings.find(row=>row.id==="pack-30").unitsAvailable,2);
 assert.equal(result.adjustedBatch.packagings.find(row=>row.id==="pack-10").unitsAvailable,4);
 assert.deepEqual(result.adjustedBatch.movements.map(item=>item.type),["adjustment_out","adjustment_in"]);assert.equal(result.stocktake.adjustmentMovementIds.length,2);
});
test("Block 11: counts require every presentation, integer quantities and adjustment justifications",()=>{
 const batch=stock();
 assert.throws(()=>createInventoryStocktake(batch,{counts:[{packagingId:"pack-30",countedUnits:3}]}),/todas las presentaciones/);
 assert.throws(()=>createInventoryStocktake(batch,{counts:[{packagingId:"pack-30",countedUnits:2.5},{packagingId:"pack-10",countedUnits:2}]}),/entero válido/);
 assert.throws(()=>recordFinishedStockMovement(batch,{packagingId:"pack-30",type:"adjustment_out",quantity:1,notes:""}),/justificación/);
 assert.throws(()=>recordFinishedStockMovement(batch,{packagingId:"pack-30",type:"adjustment_out",quantity:4,notes:"Conteo"}),/supera las unidades disponibles/);
});
test("Block 11: repository saves count and adjusted inventory and rejects stale snapshots",async()=>{
 const storage=memoryStorage(),batch=stock();storage.setItem("jb-perfume-lab-finished-stock-v1",JSON.stringify([batch]));
 const repo=createEssenceRepository({indexedDBApi:null,storage});
 const result=createInventoryStocktake(batch,{counts:[{packagingId:"pack-30",countedUnits:2},{packagingId:"pack-10",countedUnits:2}]},{id:"count-repo",now:stamp});
 await repo.putInventoryStocktake(result.stocktake,result.adjustedBatch);
 assert.equal((await repo.listInventoryStocktakes()).length,1);assert.equal((await repo.getFinishedStock(batch.id)).packagings[0].unitsAvailable,2);
 const staleBase=await repo.getFinishedStock(batch.id);
 const stale=createInventoryStocktake(staleBase,{counts:staleBase.packagings.map(item=>({packagingId:item.id,countedUnits:item.unitsAvailable}))},{id:"count-stale",now:stamp});
 await repo.recordStockMovement(batch.id,{packagingId:"pack-30",type:"sale",quantity:1});
 await assert.rejects(repo.putInventoryStocktake(stale.stocktake,stale.adjustedBatch),/cambió después del conteo/);
 await assert.rejects(repo.putInventoryStocktake(result.stocktake,result.adjustedBatch),/cambió después del conteo|ya fue registrado/);
});
test("Block 12: inventory report aggregates balances, movements and valuation only when cost sheets exist",()=>{
 const batch=stock(),moved=recordFinishedStockMovement(batch,{packagingId:"pack-30",type:"sale",quantity:1},{id:"sale-1",now:stamp});
 const report=buildInventoryReport({finishedStock:[moved],costSheets:[],productions:[]},{now:stamp});
 assert.equal(report.summary.batches,1);assert.equal(report.summary.unitsProduced,5);assert.equal(report.summary.unitsAvailable,4);
 assert.equal(report.summary.salesUnits,1);assert.equal(report.items.length,2);assert.equal(report.summary.stockValue.NIO,0);assert.equal(report.costingCoverage.withoutCost,1);
});
test("Block 12: CSV export escapes quotes and formula-like cells",()=>{
 const report={items:[{productName:"=HYPERLINK(1)",batchCode:'JB,"001',sizeMl:30,unitsProduced:5,unitsAvailable:4,salesUnits:1,sampleUnits:0,giftUnits:0,damageUnits:0,returnUnits:0,adjustmentInUnits:0,adjustmentOutUnits:0,unitCostNIO:1,unitCostUSD:0,inventoryValueNIO:4,inventoryValueUSD:0,costingAvailable:true}],movements:[]};
 const csv=toInventoryCsv(report);assert.match(csv,/"'=HYPERLINK\(1\)"/);assert.match(csv,/"JB,""001"/);assert.equal(csv.split("\r\n").length,2);
});
