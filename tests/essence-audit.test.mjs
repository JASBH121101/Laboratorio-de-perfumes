import test from "node:test";
import assert from "node:assert/strict";
import { auditEssenceLab } from "../src/js/features/essences/audit.js";
import { createEssenceProfile, createEssenceLot } from "../src/js/features/essences/model.js";

const now="2026-12-07T00:00:00.000Z";
const essence=(id,name=id)=>createEssenceProfile({name},{id,now});
const lot=(id,essenceId)=>createEssenceLot({essenceId,lotCode:id,purchasedAt:"2026-12-06",quantityMl:10,remainingMl:10,purchaseCost:50,currency:"NIO"},{id,now});
const empty=()=>({essences:[],lots:[],documents:[],formulas:[],productions:[],finishedStock:[],costSheets:[],stocktakes:[]});

test("Block 14: complete empty laboratory is structurally consistent without inventing records",()=>{
  const report=auditEssenceLab(empty());
  assert.equal(report.status,"consistent");
  assert.equal(report.counts.essences,0);
  assert.equal(report.issues.length,0);
  assert.equal(report.generatedAt.length>0,true);
  assert.match(report.scope,/No certifica seguridad química/);
});

test("Block 14: audit reports broken lot-to-essence relationships as integrity issues",()=>{
  const report=auditEssenceLab({...empty(),essences:[essence("essence-a")],lots:[lot("orphan","missing")]});
  assert.equal(report.status,"needs-review");
  assert.ok(report.issues.some(item=>item.includes("no tiene una esencia vinculada")));
});

test("Block 14: audit reports missing cost and finished-stock entries as operational warnings",()=>{
  const report=auditEssenceLab({...empty(),essences:[essence("essence-a")]});
  assert.equal(report.status,"consistent");
  assert.ok(report.warnings.some(item=>item.includes("esencia(s) sin compras/lotes")));
  assert.equal(report.counts.documents,0);
});

test("Block 14: malformed and duplicate records are surfaced instead of silently accepted",()=>{
  const profile=essence("essence-a");
  const report=auditEssenceLab({...empty(),essences:[profile,profile,null]});
  assert.equal(report.status,"needs-review");
  assert.ok(report.issues.some(item=>item.includes("identificadores duplicados")));
  assert.ok(report.issues.some(item=>item.includes("registro de esencia no es válido")));
});
