import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceBackup, parseEssenceBackup } from "../src/js/features/essences/backup.js";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";

const now="2026-12-07T00:00:00.000Z";
function memoryStorage(){
  const data=new Map();
  return {
    getItem:key=>data.has(key)?data.get(key):null,
    setItem(key,value){data.set(key,String(value));},
    removeItem:key=>data.delete(key)
  };
}
function emptySnapshot(){
  return {schemaVersion:1,essences:[],lots:[],documents:[],formulas:[],productions:[],finishedStock:[],costSheets:[],stocktakes:[]};
}
function essence(id,name=id){return createEssenceProfile({name},{id,now});}
function lot(id,essenceId){return createEssenceLot({essenceId,lotCode:id,purchasedAt:"2026-12-06",quantityMl:25,remainingMl:20,purchaseCost:100,currency:"NIO"},{id,now});}

test("Block 13: complete backup serializes and restores PDF/image attachments",async()=>{
  const bytes=new Uint8Array([37,80,68,70,45,49,46,55]);
  const attachment=new Blob([bytes],{type:"application/pdf"});
  Object.defineProperty(attachment,"name",{value:"sds.pdf"});
  const profile=essence("essence-a","Santal 33");
  const snapshot={...emptySnapshot(),essences:[profile],documents:[{
    schemaVersion:1,id:"doc-a",essenceId:profile.id,lotId:"",kind:"sds",title:"SDS",
    issuer:"Proveedor",referenceCode:"SDS-1",issueDate:"2026-12-01",expiryDate:"",
    sourceUrl:"",fileName:"sds.pdf",fileType:"application/pdf",fileSize:bytes.length,
    status:"pending",notes:"",createdAt:now,updatedAt:now,attachment
  }]};
  const backup=await createEssenceBackup(snapshot,{now});
  const restored=parseEssenceBackup(JSON.stringify(backup));
  assert.equal(restored.essences[0].identity.name,"Santal 33");
  assert.equal(restored.documents[0].record.fileName,"sds.pdf");
  assert.equal(restored.documents[0].attachment.size,bytes.length);
  assert.equal(restored.documents[0].attachment.type,"application/pdf");
  assert.deepEqual([...new Uint8Array(await restored.documents[0].attachment.arrayBuffer())],[...bytes]);
});

test("Block 13: backup schema, required collections and malformed input are rejected",async()=>{
  assert.throws(()=>parseEssenceBackup("not json"),/JSON válido/);
  assert.throws(()=>parseEssenceBackup(JSON.stringify({appId:"other",schemaVersion:1})),/no corresponde/);
  const malformed={appId:"jb-perfume-lab-essence-backup",schemaVersion:1,exportedAt:now,data:{essences:[]}};
  assert.throws(()=>parseEssenceBackup(JSON.stringify(malformed)),/colección válida/);
  const valid=await createEssenceBackup(emptySnapshot(),{now});
  valid.data.documents=[{record:{id:"doc",fileName:"missing.pdf"},attachment:null}];
  assert.throws(()=>parseEssenceBackup(JSON.stringify(valid)),/Falta el adjunto/);
});

test("Block 13: repository exports and atomically replaces local data on restore",async()=>{
  const storage=memoryStorage(),repo=createEssenceRepository({indexedDBApi:null,storage});
  await repo.put(essence("old","Registro anterior"));
  const profile=essence("new","Registro recuperado");
  const snapshot={...emptySnapshot(),essences:[profile],lots:[lot("lot-new",profile.id)]};
  const result=await repo.restoreSnapshot(snapshot);
  assert.equal(result.storageMode,"localStorage");
  assert.equal(result.counts.essences,1);
  assert.equal(result.counts.lots,1);
  assert.deepEqual((await repo.list()).map(x=>x.id),["new"]);
  const exported=await repo.exportSnapshot();
  assert.equal(exported.essences[0].identity.name,"Registro recuperado");
  assert.equal(exported.lots[0].essenceId,"new");
  assert.equal(exported.documents.length,0);
});

test("Block 13: restore rejects broken relationships before changing current local data",async()=>{
  const storage=memoryStorage(),repo=createEssenceRepository({indexedDBApi:null,storage});
  await repo.put(essence("current","Debe conservarse"));
  const broken={...emptySnapshot(),essences:[essence("valid")],lots:[lot("orphan","missing-essence")]};
  await assert.rejects(repo.restoreSnapshot(broken),/esencia inexistente/);
  assert.deepEqual((await repo.list()).map(x=>x.id),["current"]);
});

test("Block 13: fallback restore rolls back all keys when a storage write fails",async()=>{
  const data=new Map();let shouldFail=true;
  const storage={
    getItem:key=>data.has(key)?data.get(key):null,
    setItem(key,value){if(key==="jb-perfume-lab-essence-lots-v1"&&shouldFail){shouldFail=false;throw new Error("quota");}data.set(key,String(value));},
    removeItem:key=>data.delete(key)
  };
  const repo=createEssenceRepository({indexedDBApi:null,storage});
  await repo.put(essence("original","Original"));
  const replacement=essence("replacement","Replacement");
  await assert.rejects(repo.restoreSnapshot({...emptySnapshot(),essences:[replacement],lots:[lot("replacement-lot",replacement.id)]}),/quota/);
  assert.deepEqual((await repo.list()).map(x=>x.id),["original"]);
  assert.equal((await repo.listLots()).length,0);
});

test("Block 13: localStorage mode refuses restores that would lose binary attachments",async()=>{
  const repo=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
  const profile=essence("essence-a");
  const attachment=new Blob(["pdf"],{type:"application/pdf"});
  Object.defineProperty(attachment,"name",{value:"source.pdf"});
  const doc={schemaVersion:1,id:"doc-a",essenceId:profile.id,lotId:"",kind:"sds",title:"SDS",issuer:"",referenceCode:"",issueDate:"",expiryDate:"",sourceUrl:"",fileName:"source.pdf",fileType:"application/pdf",fileSize:3,status:"pending",notes:"",createdAt:now,updatedAt:now,attachment};
  await assert.rejects(repo.restoreSnapshot({...emptySnapshot(),essences:[profile],documents:[doc]}),/adjuntos requieren IndexedDB/);
});
