export const PRODUCTION_COST_SCHEMA_VERSION = 1;
export const PRODUCTION_DIRECT_COST_CATEGORIES = Object.freeze(["labor","utilities","transport","other"]);
const clean=(value,limit,label,required=false)=>{
  const text=String(value??"").trim().replace(/\s+/g," ");
  if(required&&!text)throw new Error(label+" es obligatorio.");
  if(text.length>limit)throw new Error(label+" no puede superar "+limit+" caracteres.");
  return text;
};
const amount=(value,label,max=100000000)=>{
  const n=Number(value);
  if(!Number.isFinite(n)||n<0||n>max)throw new Error(label+" debe ser 0 o un valor positivo válido.");
  return n;
};
const iso=(value,label)=>{
  const text=clean(value,40,label,true),time=Date.parse(text);
  if(!Number.isFinite(time))throw new Error(label+" no es una fecha válida.");
  return new Date(time).toISOString();
};
const currency=value=>{
  if(!["NIO","USD"].includes(value))throw new Error("La moneda debe ser NIO o USD.");
  return value;
};
export function validateProductionCostSheet(record){
  if(!record||typeof record!=="object"||Array.isArray(record))throw new Error("La ficha de costos no es válida.");
  if(record.schemaVersion!==PRODUCTION_COST_SCHEMA_VERSION)throw new Error("La versión de la ficha de costos no es compatible.");
  if(!Array.isArray(record.materialCosts)||record.materialCosts.length>30)throw new Error("La cantidad de costos de materias primas no es válida.");
  const materialCosts=record.materialCosts.map(item=>{
    const quantityMl=amount(item.quantityMl,"Los ml consumidos");
    const unitCost=amount(item.unitCost,"El costo por ml");
    const totalCost=amount(item.totalCost,"El costo de la materia prima");
    if(Math.abs(totalCost-quantityMl*unitCost)>Math.max(0.000001,totalCost*0.000001))throw new Error("El costo de una materia prima no coincide con sus ml y costo unitario.");
    return {lotId:clean(item.lotId,120,"Lote",true),essenceId:clean(item.essenceId,120,"Esencia",true),quantityMl,unitCost,totalCost,currency:currency(item.currency)};
  });
  const directCosts=(Array.isArray(record.directCosts)?record.directCosts:[]).map(item=>{
    if(!PRODUCTION_DIRECT_COST_CATEGORIES.includes(item.category))throw new Error("La categoría de costo directo no es válida.");
    return {id:clean(item.id,120,"Costo directo",true),category:item.category,description:clean(item.description,120,"Descripción"),amount:amount(item.amount,"El costo directo"),currency:currency(item.currency)};
  });
  const packagingCosts=(Array.isArray(record.packagingCosts)?record.packagingCosts:[]).map(item=>({
    packagingId:clean(item.packagingId,120,"Presentación",true),unitCost:amount(item.unitCost,"El costo de empaque por unidad"),currency:currency(item.currency)
  }));
  if(packagingCosts.length>20)throw new Error("La ficha admite hasta 20 costos de empaque.");
  if(new Set(packagingCosts.map(x=>x.packagingId)).size!==packagingCosts.length)throw new Error("No repitas costos para una misma presentación.");
  return {
    schemaVersion:PRODUCTION_COST_SCHEMA_VERSION,id:clean(record.id,120,"Identificador",true),
    productionId:clean(record.productionId,120,"Fabricación vinculada",true),
    stockBatchId:clean(record.stockBatchId,120,"Inventario terminado vinculado",true),
    productName:clean(record.productName,120,"Producto",true),batchCode:clean(record.batchCode,80,"Código de lote",true),
    outputMl:amount(record.outputMl,"El volumen real de salida"),
    materialCosts,directCosts,packagingCosts,notes:clean(record.notes,700,"Observaciones"),
    createdAt:iso(record.createdAt,"La fecha de creación"),updatedAt:iso(record.updatedAt,"La fecha de actualización")
  };
}
export function createProductionCostSheet(production,stock,input={},{
  id=input.id??("cost-"+production?.id),now=new Date().toISOString(),existing=null
}={}){
  if(!production||production.status!=="executed")throw new Error("Solo una fabricación ejecutada puede recibir una ficha de costos.");
  if(!stock||stock.productionId!==production.id)throw new Error("El inventario de producto terminado no corresponde a esta fabricación.");
  const materialCosts=production.components.map(component=>{
    if(component.actualMl===null||component.actualMl===undefined)throw new Error("La fabricación no contiene el consumo real de todas las materias primas.");
    const unitCost=amount(component.unitCostAtPlan,"El costo unitario de referencia");
    return {lotId:component.lotId,essenceId:component.essenceId,quantityMl:component.actualMl,unitCost,totalCost:component.actualMl*unitCost,currency:component.currency};
  });
  const packagingCosts=input.packagingCosts??existing?.packagingCosts??stock.packagings.map(p=>({packagingId:p.id,unitCost:0,currency:"NIO"}));
  if(packagingCosts.length!==stock.packagings.length||stock.packagings.some(p=>!packagingCosts.some(c=>c.packagingId===p.id))){
    throw new Error("Registrá un costo de empaque para cada presentación de inventario.");
  }
  return validateProductionCostSheet({
    schemaVersion:PRODUCTION_COST_SCHEMA_VERSION,id:existing?.id??id,
    productionId:production.id,stockBatchId:stock.id,productName:production.productName,
    batchCode:production.batchCode,outputMl:production.actualOutputMl,materialCosts,
    directCosts:input.directCosts??existing?.directCosts??[],packagingCosts,
    notes:input.notes??existing?.notes??"",createdAt:existing?.createdAt??now,updatedAt:now
  });
}
export function calculateProductionCostSheet(sheet,stock){
  const record=validateProductionCostSheet(sheet);
  if(!stock||stock.id!==record.stockBatchId||stock.productionId!==record.productionId)throw new Error("No se encontró el lote de producto terminado de esta ficha.");
  const totals={material:{NIO:0,USD:0},direct:{NIO:0,USD:0},packaging:{NIO:0,USD:0},batch:{NIO:0,USD:0}};
  for(const item of record.materialCosts)totals.material[item.currency]+=item.totalCost;
  for(const item of record.directCosts)totals.direct[item.currency]+=item.amount;
  const rows=stock.packagings.map(packaging=>{
    const packagingCost=record.packagingCosts.find(item=>item.packagingId===packaging.id);
    if(!packagingCost)throw new Error("Falta el costo unitario de empaque para la presentación de "+packaging.sizeMl+" ml.");
    totals.packaging[packagingCost.currency]+=packagingCost.unitCost*packaging.unitsProduced;
    const byCurrency={NIO:0,USD:0};
    for(const code of ["NIO","USD"]){
      const productContent=(totals.material[code]+totals.direct[code])/record.outputMl*packaging.sizeMl;
      byCurrency[code]=productContent+(packagingCost.currency===code?packagingCost.unitCost:0);
    }
    return {packagingId:packaging.id,sizeMl:packaging.sizeMl,unitsProduced:packaging.unitsProduced,unitsAvailable:packaging.unitsAvailable,packagingUnitCost:packagingCost.unitCost,packagingCurrency:packagingCost.currency,unitCostByCurrency:byCurrency};
  });
  for(const code of ["NIO","USD"])totals.batch[code]=totals.material[code]+totals.direct[code]+totals.packaging[code];
  return {productionId:record.productionId,outputMl:record.outputMl,materialTotals:totals.material,directTotals:totals.direct,packagingTotals:totals.packaging,batchTotals:totals.batch,unitCostsByPresentation:rows};
}
