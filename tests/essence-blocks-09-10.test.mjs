import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceFormula } from "../src/js/features/essences/formula-model.js";
import { createEssenceProductionPlan } from "../src/js/features/essences/production-model.js";
import { createFinishedStockBatch, recordFinishedStockMovement } from "../src/js/features/essences/finished-stock-model.js";
import { createProductionCostSheet, calculateProductionCostSheet } from "../src/js/features/essences/production-cost-model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";

const stamp="2026-12-07T00:00:00.000Z";
function memoryStorage(){
  const data=new Map();
  return {getItem:key=>data.has(key)?data.get(key):null,setItem:(key,value)=>data.set(key,String(value)),removeItem:key=>data.delete(key)};
}
const essence=id=>createEssenceProfile({name:id},{id,now:stamp});
const lot=(id,essenceId,remainingMl=50)=>createEssenceLot({
  essenceId,lotCode:id,purchasedAt:"2026-12-06",quantityMl:100,remainingMl,purchaseCost:500,currency:"NIO"
},{id,now:stamp});
function base(){
  const first=lot("lot-a","essence-a"),second=lot("lot-b","essence-b");
  const formula=createEssenceFormula({name:"Fórmula de prueba",batchVolumeMl:50,concentrationPercent:20,components:[
    {essenceId:"essence-a",lotId:"lot-a",concentrateSharePercent:60},
    {essenceId:"essence-b",lotId:"lot-b",concentrateSharePercent:40}
  ]},{id:"formula-a",now:stamp});
  return {first,second,formula};
}
async function prepareExecuted(repo){
  const data=base();
  await repo.put(essence("essence-a"));await repo.put(essence("essence-b"));
  await repo.putLot(data.first);await repo.putLot(data.second);await repo.putFormula(data.formula);
  const plan=createEssenceProductionPlan({
    formula:data.formula,lots:[data.first,data.second],
    productName:"Prueba terminada",batchCode:"JB-TEST-001"
  },{id:"production-a",now:stamp});
  await repo.putProductionPlan(plan);
  const production=await repo.executeProductionPlan(plan.id,{
    actualOutputMl:48,actualConsumptions:[
      {lotId:"lot-a",consumedMl:6.5},{lotId:"lot-b",consumedMl:3.5}
    ],executedAt:stamp
  });
  return {data,production};
}

test("Block 09: finished stock balances package volume, shrinkage and loose ml",async()=>{
  const repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  const {production}=await prepareExecuted(repo);
  const batch=createFinishedStockBatch(production,{
    shrinkageMl:2,
    packagings:[
      {id:"pack-30",sizeMl:30,unitsProduced:1},
      {id:"pack-10",sizeMl:10,unitsProduced:1}
    ]
  },{id:"finished-a",now:stamp});
  assert.equal(batch.packagedMl,40);
  assert.equal(batch.shrinkageMl,2);
  assert.equal(batch.looseMl,6);
  await repo.putFinishedStock(batch);
  assert.equal((await repo.listFinishedStock()).length,1);
  await assert.rejects(repo.putFinishedStock(batch),/ya ingresó al inventario/);
  assert.throws(()=>createFinishedStockBatch(production,{
    shrinkageMl:9,packagings:[{id:"too-much",sizeMl:50,unitsProduced:1}]
  }),/superan el volumen real/);
});

test("Block 09: stock movements track sales, samples, losses and returns without negative stock",()=>{
  const production={id:"p",status:"executed",productName:"Producto",batchCode:"B-1",actualOutputMl:60};
  const batch=createFinishedStockBatch(production,{packagings:[{id:"pack-30",sizeMl:30,unitsProduced:2}]},{id:"finished-1",now:stamp});
  const sold=recordFinishedStockMovement(batch,{packagingId:"pack-30",type:"sale",quantity:1},{id:"move-1",now:stamp});
  assert.equal(sold.packagings[0].unitsAvailable,1);
  const returned=recordFinishedStockMovement(sold,{packagingId:"pack-30",type:"return",quantity:1},{id:"move-2",now:stamp});
  assert.equal(returned.packagings[0].unitsAvailable,2);
  const sample=recordFinishedStockMovement(returned,{packagingId:"pack-30",type:"sample",quantity:2},{id:"move-3",now:stamp});
  assert.equal(sample.packagings[0].unitsAvailable,0);
  assert.throws(()=>recordFinishedStockMovement(sample,{packagingId:"pack-30",type:"gift",quantity:1}),/No hay unidades suficientes/);
  assert.throws(()=>recordFinishedStockMovement(sample,{packagingId:"pack-30",type:"return",quantity:2}),/devolución supera/);
  assert.equal(sample.movements.length,3);
});

test("Block 09: only executed productions can enter finished inventory",()=>{
  assert.throws(()=>createFinishedStockBatch({id:"p",status:"planned",actualOutputMl:null},{packagings:[{sizeMl:30,unitsProduced:1}]}),/fabricación ejecutada/);
});

test("Block 10: batch costing includes actual materials, direct costs and presentation packaging",async()=>{
  const repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  const {production}=await prepareExecuted(repo);
  const stock=createFinishedStockBatch(production,{
    shrinkageMl:2,
    packagings:[
      {id:"pack-30",sizeMl:30,unitsProduced:1},
      {id:"pack-10",sizeMl:10,unitsProduced:1}
    ]
  },{id:"finished-a",now:stamp});
  await repo.putFinishedStock(stock);
  const sheet=createProductionCostSheet(production,stock,{
    directCosts:[
      {id:"labor",category:"labor",description:"Mano de obra",amount:20,currency:"NIO"},
      {id:"utilities",category:"utilities",description:"Energía",amount:3,currency:"USD"}
    ],
    packagingCosts:[
      {packagingId:"pack-30",unitCost:2,currency:"NIO"},
      {packagingId:"pack-10",unitCost:1,currency:"USD"}
    ],
    notes:"Costeo de prueba"
  },{id:"cost-production-a",now:stamp});
  const result=calculateProductionCostSheet(sheet,stock);
  assert.equal(result.materialTotals.NIO,50);
  assert.equal(result.directTotals.NIO,20);
  assert.equal(result.directTotals.USD,3);
  assert.equal(result.packagingTotals.NIO,2);
  assert.equal(result.packagingTotals.USD,1);
  assert.equal(result.batchTotals.NIO,72);
  assert.equal(result.batchTotals.USD,4);
  assert.equal(result.unitCostsByPresentation[0].unitCostByCurrency.NIO,45.75);
  assert.equal(result.unitCostsByPresentation[0].unitCostByCurrency.USD,1.875);
  await repo.putCostSheet(sheet);
  assert.equal((await repo.listCostSheets()).length,1);
  assert.equal((await repo.getCostSheet(sheet.id)).batchCode,"JB-TEST-001");
});

test("Block 10: currency totals remain independent and invalid packaging references are rejected",async()=>{
  const repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  const {production}=await prepareExecuted(repo);
  const stock=createFinishedStockBatch(production,{packagings:[{id:"pack-30",sizeMl:30,unitsProduced:1}]},{id:"finished-a",now:stamp});
  await repo.putFinishedStock(stock);
  const sheet=createProductionCostSheet(production,stock,{
    directCosts:[],
    packagingCosts:[{packagingId:"pack-30",unitCost:2,currency:"USD"}]
  },{id:"cost-a",now:stamp});
  const result=calculateProductionCostSheet(sheet,stock);
  assert.equal(result.batchTotals.NIO,50);
  assert.equal(result.batchTotals.USD,2);
  assert.throws(()=>createProductionCostSheet(production,stock,{
    packagingCosts:[{packagingId:"unknown",unitCost:1,currency:"NIO"}]
  }),/costo de empaque para cada presentación/);
});
