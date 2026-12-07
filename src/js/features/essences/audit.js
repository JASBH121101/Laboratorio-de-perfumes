import { validateEssenceProfile, validateEssenceLot } from "./model.js";
import { validateEssenceDocument } from "./evidence-model.js";
import { validateEssenceFormula } from "./formula-model.js";
import { validateEssenceProductionPlan } from "./production-model.js";
import { validateFinishedStockBatch } from "./finished-stock-model.js";
import { validateProductionCostSheet } from "./production-cost-model.js";
import { validateInventoryStocktake } from "./inventory-model.js";
import { validateMacerationBatch } from "./maceration-model.js";

const COLLECTIONS=["essences","lots","documents","formulas","productions","finishedStock","costSheets","stocktakes","macerations"];
function safeRows(data,name,validator,issues){
  const optionalMissing=name==="macerations"&&data?.[name]==null;
  const rows=Array.isArray(data?.[name])?data[name]:[];
  if(!optionalMissing&&!Array.isArray(data?.[name]))issues.push("No se pudo leer la colección de "+name+".");
  const seen=new Set(),valid=[];
  for(const row of rows){
    try{
      const item=validator(row);
      if(seen.has(item.id)){issues.push("Hay identificadores duplicados en "+name+": "+item.id+".");continue;}
      seen.add(item.id);valid.push(item);
    }catch(error){issues.push("Registro inválido en "+name+": "+(error?.message||"error de validación"));}
  }
  return valid;
}
export function auditEssenceLab(data={}){
  const issues=[],warnings=[];
  const essences=safeRows(data,"essences",validateEssenceProfile,issues);
  const lots=safeRows(data,"lots",validateEssenceLot,issues);
  const documents=safeRows(data,"documents",validateEssenceDocument,issues);
  const formulas=safeRows(data,"formulas",validateEssenceFormula,issues);
  const productions=safeRows(data,"productions",validateEssenceProductionPlan,issues);
  const finishedStock=safeRows(data,"finishedStock",validateFinishedStockBatch,issues);
  const costSheets=safeRows(data,"costSheets",validateProductionCostSheet,issues);
  const stocktakes=safeRows(data,"stocktakes",validateInventoryStocktake,issues);
  const macerations=safeRows(data,"macerations",validateMacerationBatch,issues);
  const essenceIds=new Set(essences.map(x=>x.id)),lotMap=new Map(lots.map(x=>[x.id,x]));
  const formulaIds=new Set(formulas.map(x=>x.id)),productionMap=new Map(productions.map(x=>[x.id,x]));
  const stockMap=new Map(finishedStock.map(x=>[x.id,x]));
  const seenMacerationProductions=new Set();
  for(const lot of lots)if(!essenceIds.has(lot.essenceId))issues.push("El lote "+lot.id+" no tiene una esencia vinculada.");
  for(const document of documents){
    if(!essenceIds.has(document.essenceId))issues.push("El documento "+document.id+" apunta a una esencia inexistente.");
    if(document.lotId&&lotMap.get(document.lotId)?.essenceId!==document.essenceId)issues.push("El documento "+document.id+" apunta a un lote incompatible.");
  }
  for(const formula of formulas)for(const component of formula.components)if(lotMap.get(component.lotId)?.essenceId!==component.essenceId)issues.push("La hoja "+formula.id+" contiene una referencia de lote incompatible.");
  for(const plan of productions){
    if(!formulaIds.has(plan.formulaId))issues.push("La orden "+plan.id+" no tiene su hoja de formulación.");
    for(const component of plan.components)if(lotMap.get(component.lotId)?.essenceId!==component.essenceId)issues.push("La orden "+plan.id+" contiene un lote incompatible.");
  }
  for(const stock of finishedStock){
    const plan=productionMap.get(stock.productionId);
    if(!plan||plan.status!=="executed"||plan.actualOutputMl!==stock.actualOutputMl)issues.push("El inventario "+stock.id+" no coincide con una fabricación ejecutada.");
  }
  for(const sheet of costSheets){
    const plan=productionMap.get(sheet.productionId),stock=stockMap.get(sheet.stockBatchId);
    if(!plan||plan.status!=="executed"||!stock||stock.productionId!==plan.id)issues.push("La ficha de costos "+sheet.id+" tiene vínculos inconsistentes.");
  }
  for(const count of stocktakes)if(!stockMap.has(count.stockBatchId))issues.push("El conteo "+count.id+" apunta a un lote de inventario inexistente.");
  for(const batch of macerations){const production=productionMap.get(batch.productionId);if(!production||production.status!=="executed"||production.batchCode!==batch.batchCode||production.productName!==batch.productName||production.formulaId!==batch.formulaId||production.concentrationPercent!==batch.concentrationPercent||production.batchVolumeMl!==batch.batchVolumeMl||production.actualOutputMl!==batch.actualOutputMl)issues.push("El seguimiento de maceración "+batch.id+" no corresponde a una fabricación ejecutada compatible.");if(seenMacerationProductions.has(batch.productionId))issues.push("La fabricación "+batch.productionId+" tiene seguimientos de maceración duplicados.");seenMacerationProductions.add(batch.productionId);}
  const finishedProductionIds=new Set(finishedStock.map(x=>x.productionId));
  const missingFinished=productions.filter(x=>x.status==="executed"&&!finishedProductionIds.has(x.id));
  if(missingFinished.length)warnings.push(missingFinished.length+" fabricación(es) ejecutada(s) todavía no ingresadas a producto terminado.");
  const costProductionIds=new Set(costSheets.map(x=>x.productionId));
  const macerationProductionIds=new Set(macerations.map(x=>x.productionId));
  const missingMacerations=productions.filter(x=>x.status==="executed"&&!macerationProductionIds.has(x.id));
  if(missingMacerations.length)warnings.push(missingMacerations.length+" fabricación(es) ejecutada(s) sin seguimiento de maceración.");
  const missingCosts=finishedStock.filter(x=>!costProductionIds.has(x.productionId));
  if(missingCosts.length)warnings.push(missingCosts.length+" lote(s) terminado(s) todavía sin ficha de costos.");
  const emptyEssences=essences.filter(x=>!lots.some(l=>l.essenceId===x.id));
  if(emptyEssences.length)warnings.push(emptyEssences.length+" esencia(s) sin compras/lotes registrados.");
  const counts=Object.fromEntries(COLLECTIONS.map(name=>[name,({essences,lots,documents,formulas,productions,finishedStock,costSheets,stocktakes,macerations})[name].length]));
  return {
    status:issues.length?"needs-review":"consistent",
    generatedAt:new Date().toISOString(),
    counts,issues,warnings,
    scope:"Verificación de estructura y relaciones entre registros locales. No certifica seguridad química, autenticidad documental ni rendimiento físico."
  };
}
