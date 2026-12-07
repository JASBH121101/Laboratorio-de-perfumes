import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceFormula } from "../src/js/features/essences/formula-model.js";
import { createEssenceProductionPlan, executeEssenceProductionPlan } from "../src/js/features/essences/production-model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";

const stamp = "2026-12-07T00:00:00.000Z";
function memoryStorage() {
  const data = new Map();
  return { getItem:key=>data.has(key)?data.get(key):null, setItem:(key,value)=>data.set(key,String(value)), removeItem:key=>data.delete(key) };
}
const essence=(id)=>createEssenceProfile({name:id},{id,now:stamp});
const lot=(id,essenceId,remainingMl)=>createEssenceLot({
  essenceId,lotCode:id,purchasedAt:"2026-12-06",quantityMl:100,remainingMl,purchaseCost:500,currency:"NIO"
},{id,now:stamp});
function setupFormula(){
  const first=lot("lot-a","essence-a",50),second=lot("lot-b","essence-b",50);
  const formula=createEssenceFormula({name:"Prueba 50 ml",batchVolumeMl:50,concentrationPercent:20,components:[
    {essenceId:"essence-a",lotId:"lot-a",concentrateSharePercent:60},
    {essenceId:"essence-b",lotId:"lot-b",concentrateSharePercent:40}
  ]},{id:"formula-a",now:stamp});
  return {first,second,formula};
}
function makePlan({first,second,formula}){
  return createEssenceProductionPlan({formula,lots:[first,second],productName:"Prueba amaderada",batchCode:"JB-2026-001"},{id:"production-a",now:stamp});
}

test("Block 07: production plan snapshots the formula and does not deduct stock",()=>{
  const data=setupFormula(),plan=makePlan(data);
  assert.equal(plan.status,"planned");
  assert.equal(plan.concentrateMl,10);
  assert.equal(plan.components[0].plannedMl,6);
  assert.equal(plan.components[1].plannedMl,4);
  assert.equal(data.first.remainingMl,50);
  assert.equal(data.second.remainingMl,50);
});

test("Block 07: insufficient stock and duplicate batch codes are rejected",async()=>{
  const data=setupFormula();
  const short=lot("lot-a","essence-a",1);
  assert.throws(()=>createEssenceProductionPlan({formula:data.formula,lots:[short,data.second],productName:"Prueba",batchCode:"JB-1"}),/No hay saldo suficiente/);
  const repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  await repo.put(essence("essence-a"));await repo.put(essence("essence-b"));
  await repo.putLot(data.first);await repo.putLot(data.second);
  const plan=makePlan(data);
  await repo.putFormula(data.formula);
  await repo.putProductionPlan(plan);
  const duplicate={...plan,id:"production-b"};
  await assert.rejects(repo.putProductionPlan(duplicate),/Ese código de producción ya está registrado/);
});

test("Block 08: actual consumption deducts each lot once and preserves the production trace",async()=>{
  const data=setupFormula(),storage=memoryStorage(),repo=createEssenceRepository({indexedDBApi:null,storage});
  await repo.put(essence("essence-a"));await repo.put(essence("essence-b"));
  await repo.putLot(data.first);await repo.putLot(data.second);
  await repo.putFormula(data.formula);
  await repo.putProductionPlan(makePlan(data));
  const executed=await repo.executeProductionPlan("production-a",{actualOutputMl:48,actualConsumptions:[
    {lotId:"lot-a",consumedMl:6.5},{lotId:"lot-b",consumedMl:3.5}
  ],executedAt:stamp});
  assert.equal(executed.status,"executed");
  assert.equal(executed.actualOutputMl,48);
  assert.equal((await repo.getLot("lot-a")).remainingMl,43.5);
  assert.equal((await repo.getLot("lot-b")).remainingMl,46.5);
  assert.equal((await repo.listProductionPlans())[0].components[0].actualMl,6.5);
  await assert.rejects(repo.executeProductionPlan("production-a",{actualOutputMl:48,actualConsumptions:[
    {lotId:"lot-a",consumedMl:1},{lotId:"lot-b",consumedMl:1}
  ]}),/ya fue ejecutada/);
  await assert.rejects(repo.removeLot("lot-a"),/historial de fabricación/);
});

test("Block 08: insufficient real stock aborts without partially deducting any lot",async()=>{
  const data=setupFormula(),repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  await repo.put(essence("essence-a"));await repo.put(essence("essence-b"));
  await repo.putLot(data.first);await repo.putLot(lot("lot-b","essence-b",4.5));
  await repo.putFormula(data.formula);
  await repo.putProductionPlan(makePlan(data));
  await assert.rejects(repo.executeProductionPlan("production-a",{actualOutputMl:48,actualConsumptions:[
    {lotId:"lot-a",consumedMl:6},{lotId:"lot-b",consumedMl:5}
  ]}),/Saldo insuficiente/);
  assert.equal((await repo.getLot("lot-a")).remainingMl,50);
  assert.equal((await repo.getLot("lot-b")).remainingMl,4.5);
  assert.equal((await repo.getProductionPlan("production-a")).status,"planned");
});

test("Block 08: execution rejects missing, duplicate or negative consumption values",()=>{
  const data=setupFormula(),plan=makePlan(data);
  assert.throws(()=>executeEssenceProductionPlan(plan,{actualOutputMl:48,actualConsumptions:[{lotId:"lot-a",consumedMl:6}]}),/consumo real de cada lote/);
  assert.throws(()=>executeEssenceProductionPlan(plan,{actualOutputMl:48,actualConsumptions:[
    {lotId:"lot-a",consumedMl:-1},{lotId:"lot-b",consumedMl:4}
  ]}),/consumo real debe ser 0 ml o mayor/);
  assert.throws(()=>executeEssenceProductionPlan(plan,{actualOutputMl:48,actualConsumptions:[
    {lotId:"lot-a",consumedMl:6},{lotId:"lot-a",consumedMl:4}
  ]}),/No repitas un lote/);
});
