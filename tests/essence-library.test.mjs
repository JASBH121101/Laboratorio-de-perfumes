import test from "node:test";
import assert from "node:assert/strict";
import {createEssenceProfile,updateEssenceProfile,searchEssenceProfiles} from "../src/js/features/essence-library/model.js";
import {renderEssenceLibraryPanel} from "../src/js/features/essence-library/panel.js";
import {createArchiveRepository} from "../src/js/features/archive/repository.js";
class MemoryStorage{
  #map=new Map();
  getItem(key){return this.#map.get(key)??null}
  setItem(key,value){this.#map.set(key,String(value))}
  removeItem(key){this.#map.delete(key)}
}
test("normalizes essence identity, audience, source state and olfactory notes",()=>{
 const p=createEssenceProfile({name:" Oud Velvet ",commercialName:"Oud Premium",supplier:"Aromáticos",referencePerfume:"Oud Wood",audience:"unisex",family:"Amaderada",notes:{top:"Bergamota, limón, Bergamota",heart:["Rosa","Jazmín"],base:"Cedro; almizcle"}},{id:"e1",now:"2026-12-07T00:00:00.000Z"});
 assert.equal(p.id,"e1");assert.equal(p.schemaVersion,1);assert.equal(p.name,"Oud Velvet");assert.equal(p.audience,"unisex");
 assert.deepEqual(p.notes.top,["Bergamota","limón"]);assert.deepEqual(p.notes.heart,["Rosa","Jazmín"]);assert.deepEqual(p.notes.base,["Cedro","almizcle"]);
 assert.equal(p.sourceStatus,"pending");assert.equal(p.createdAt,"2026-12-07T00:00:00.000Z");
});
test("rejects missing name and unsupported enum values",()=>{
 assert.throws(()=>createEssenceProfile({name:" "}),/Nombre de la esencia es obligatorio/);
 assert.throws(()=>createEssenceProfile({name:"Valid",audience:"everyone"}),/público seleccionado/);
 assert.throws(()=>createEssenceProfile({name:"Valid",sourceStatus:"verified"}),/estado de investigación/);
});
test("editing preserves stable id and original creation date",()=>{
 const p=createEssenceProfile({name:"Citrus Base"},{id:"stable",now:"2026-12-07T00:00:00.000Z"});
 const next=updateEssenceProfile(p,{commercialName:"Citrus Base 2",audience:"women"},{now:"2026-12-08T00:00:00.000Z"});
 assert.equal(next.id,"stable");assert.equal(next.createdAt,p.createdAt);assert.equal(next.updatedAt,"2026-12-08T00:00:00.000Z");
 assert.equal(next.name,"Citrus Base");assert.equal(next.commercialName,"Citrus Base 2");
});
test("search matches suppliers, references and olfactory notes",()=>{
 const a=createEssenceProfile({name:"Amber",supplier:"Supplier A",notes:{base:["Labdanum"]}},{id:"a"});
 const b=createEssenceProfile({name:"Green Citrus",referencePerfume:"Fresh Day"},{id:"b"});
 assert.deepEqual(searchEssenceProfiles([a,b],"labdanum").map(x=>x.id),["a"]);
 assert.deepEqual(searchEssenceProfiles([a,b],"Fresh Day").map(x=>x.id),["b"]);
});
test("panel renders empty, populated and edit states and escapes user text",()=>{
 assert.match(renderEssenceLibraryPanel({essences:[]}),/Aún no hay esencias registradas/);
 const p=createEssenceProfile({name:"<script>alert(1)</script>"},{id:"unsafe"});
 const html=renderEssenceLibraryPanel({essences:[p]});
 assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/data-action="edit-essence-profile"/);
 assert.match(renderEssenceLibraryPanel({essences:[p],editingId:p.id}),/Guardar cambios/);
});
test("localStorage fallback isolates essence profiles from saved compositions",async()=>{
 const repo=createArchiveRepository({indexedDBApi:null,storage:new MemoryStorage()});
 const p=createEssenceProfile({name:"Wood Reserve"},{id:"wood-1"});
 await repo.putEssence(p);
 assert.equal((await repo.getEssence("wood-1")).name,"Wood Reserve");
 assert.deepEqual((await repo.listEssences()).map(x=>x.id),["wood-1"]);
 assert.deepEqual(await repo.list(),[]);
 await repo.removeEssence("wood-1");assert.deepEqual(await repo.listEssences(),[]);
});
