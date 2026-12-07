import test from "node:test";
import assert from "node:assert/strict";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";
import { createEssenceRepository } from "../src/js/features/essences/repository.js";
import { searchFreeEssenceSources } from "../src/js/features/essences/research.js";
function memoryStorage(){const data=new Map();return {getItem:k=>data.has(k)?data.get(k):null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)};}

test("Block 03: separate purchase lots preserve exact decimal balances and currency",async()=>{
 const store=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
 const essence=createEssenceProfile({name:"Santal 33"},{id:"essence-santal",now:"2026-12-07T00:00:00.000Z"});
 await store.put(essence);
 const first=createEssenceLot({essenceId:essence.id,lotCode:"A-1",purchasedAt:"2026-12-05",quantityMl:100.25,remainingMl:90.5,purchaseCost:550,currency:"NIO"},{id:"lot-a",now:"2026-12-07T00:00:00.000Z"});
 const second=createEssenceLot({essenceId:essence.id,lotCode:"B-1",purchasedAt:"2026-12-06",quantityMl:30,remainingMl:30,purchaseCost:5,currency:"USD"},{id:"lot-b",now:"2026-12-07T00:00:00.000Z"});
 await store.putLot(first);await store.putLot(second);
 assert.equal((await store.listLots()).length,2);
 assert.equal((await store.listLotsByEssence(essence.id)).length,2);
 assert.equal((await store.getLot(first.id)).remainingMl,90.5);
 await assert.rejects(store.remove(essence.id),/lotes asociados/);
 await store.putLot({...first,remainingMl:77.125});
 assert.equal((await store.getLot(first.id)).remainingMl,77.125);
 await store.removeLot(second.id);await store.removeLot(first.id);await store.remove(essence.id);
});

test("Block 03: lot integrity requires an existing essence and an independent fallback store",async()=>{
 const storage=memoryStorage(),store=createEssenceRepository({indexedDBApi:null,storage});
 const orphan=createEssenceLot({essenceId:"missing",purchasedAt:"2026-12-06",quantityMl:10,remainingMl:10,purchaseCost:5,currency:"NIO"},{id:"orphan",now:"2026-12-07T00:00:00.000Z"});
 await assert.rejects(store.putLot(orphan),/esencia existente/);
 await store.put(createEssenceProfile({name:"Vainilla"},{id:"essence-vanilla",now:"2026-12-07T00:00:00.000Z"}));
 assert.ok(storage.getItem("jb-perfume-lab-essences-v1"));
 assert.equal(storage.getItem("jb-perfume-lab-essence-lots-v1"),null);
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../src/js/features/essences/repository.js",import.meta.url),"utf8");
 assert.match(source,/DB_VERSION=8/); assert.ok(source.includes('createObjectStore(LOTS,{keyPath:"id"})'));
});

test("Block 04: free public research sanitizes snippets and returns bounded page links",async()=>{
 let url="";
 const result=await searchFreeEssenceSources("Santal 33",{limit:2,fetchApi:async(u)=>{url=u;return {ok:true,json:async()=>({query:{search:[
  {title:"Santalum",snippet:"<span>sandalwood</span> tree"},
  {title:"Perfume",snippet:"Fragrance &amp; aromatic materials"},
  {title:"Ignored",snippet:"Beyond limit"}
 ]}})};}});
 assert.match(url,/action=query/);assert.equal(result.results.length,2);
 assert.equal(result.results[0].snippet,"sandalwood tree");
 assert.equal(result.results[1].snippet,"Fragrance & aromatic materials");
 assert.match(result.results[0].url,/^https:\/\/en\.wikipedia\.org\/wiki\//);
});

test("Block 04: search validates terms and contains network/API errors",async()=>{
 await assert.rejects(searchFreeEssenceSources(" "),/Escribí un nombre/);
 await assert.rejects(searchFreeEssenceSources("x".repeat(181)),/180 caracteres/);
 await assert.rejects(searchFreeEssenceSources("Santal",{fetchApi:async()=>({ok:false})}),/no respondió/);
 await assert.rejects(searchFreeEssenceSources("Santal",{fetchApi:async()=>{throw new Error("offline");}}),/conectar/);
 await assert.rejects(searchFreeEssenceSources("Santal",{fetchApi:async()=>({ok:true,json:async()=>({})})}),/respuesta inesperada/);
});

test("Block 04: source review is stored explicitly without fabricating olfactory data",async()=>{
 const store=createEssenceRepository({indexedDBApi:null,storage:memoryStorage()});
 const essence=createEssenceProfile({name:"Cedro",family:"",topNotes:[]},{id:"essence-cedar",now:"2026-12-07T00:00:00.000Z"});
 await store.put(essence);
 const existing=await store.get(essence.id);
 const updated={...existing,provenance:{status:"researched",sourceType:"research",sourceName:"Wikipedia",sourceUrl:"https://en.wikipedia.org/wiki/Cedar",verifiedAt:"2026-12-07T00:00:00.000Z"},updatedAt:"2026-12-07T00:00:00.000Z"};
 await store.put(updated);
 const saved=await store.get(essence.id);
 assert.equal(saved.provenance.status,"researched");
 assert.equal(saved.olfactory.family,"");
 assert.deepEqual(saved.olfactory.notes.top,[]);
});
