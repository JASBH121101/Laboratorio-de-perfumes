export const FINISHED_STOCK_SCHEMA_VERSION = 1;
export const FINISHED_STOCK_MOVEMENT_TYPES = Object.freeze(["sale","sample","damage","gift","return","adjustment_in","adjustment_out"]);
const clean=(value,limit,label,required=false)=>{
  const text=String(value??"").trim().replace(/\s+/g," ");
  if(required&&!text)throw new Error(label+" es obligatorio.");
  if(text.length>limit)throw new Error(label+" no puede superar "+limit+" caracteres.");
  return text;
};
const number=(value,label,{min=0,max=100000,integer=false}={})=>{
  const n=Number(value);
  if(!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n)))throw new Error(label+" no es válido.");
  return n;
};
const iso=(value,label)=>{
  const text=clean(value,40,label,true),time=Date.parse(text);
  if(!Number.isFinite(time))throw new Error(label+" no es una fecha válida.");
  return new Date(time).toISOString();
};
const makeId=prefix=>prefix+"-"+(globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,9));

export function validateFinishedStockBatch(record){
  if(!record||typeof record!=="object"||Array.isArray(record))throw new Error("El registro de producto terminado no es válido.");
  if(record.schemaVersion!==FINISHED_STOCK_SCHEMA_VERSION)throw new Error("La versión del inventario terminado no es compatible.");
  const actualOutputMl=number(record.actualOutputMl,"El volumen real producido",{min:0.001});
  const shrinkageMl=number(record.shrinkageMl??0,"La merma registrada");
  if(!Array.isArray(record.packagings)||record.packagings.length<1||record.packagings.length>20)throw new Error("Registrá entre 1 y 20 presentaciones.");
  const packageIds=new Set(),sizes=new Set();
  const movements=Array.isArray(record.movements)?record.movements:[];
  if(movements.length>10000)throw new Error("El historial de movimientos superó el límite permitido.");
  const movementIds=new Set();
  const normalizedMovements=movements.map(m=>{
    const id=clean(m?.id,120,"Movimiento",true),packagingId=clean(m?.packagingId,120,"Presentación",true);
    if(movementIds.has(id))throw new Error("Hay identificadores de movimiento repetidos.");
    movementIds.add(id);
    if(!FINISHED_STOCK_MOVEMENT_TYPES.includes(m?.type))throw new Error("El tipo de movimiento de producto terminado no es válido.");
    return {id,packagingId,type:m.type,quantity:number(m.quantity,"La cantidad de unidades",{min:1,max:1000000,integer:true}),notes:clean(m.notes,400,"Observaciones"),movedAt:iso(m.movedAt,"La fecha del movimiento")};
  });
  const packagings=record.packagings.map(p=>{
    const id=clean(p?.id,120,"Identificador de presentación",true);
    if(packageIds.has(id))throw new Error("No repitas identificadores de presentación.");
    packageIds.add(id);
    const sizeMl=number(p.sizeMl,"El contenido de la presentación",{min:0.001,max:10000});
    const key=String(sizeMl);
    if(sizes.has(key))throw new Error("No repitas un tamaño de presentación; consolidá las unidades en una sola fila.");
    sizes.add(key);
    const unitsProduced=number(p.unitsProduced,"Las unidades envasadas",{min:1,max:1000000,integer:true});
    const related=normalizedMovements.filter(m=>m.packagingId===id);
    if(related.length!==normalizedMovements.filter(m=>m.packagingId===id).length)throw new Error("Movimiento sin presentación válida.");
    const outbound=related.filter(m=>["sale","sample","damage","gift"].includes(m.type)).reduce((s,m)=>s+m.quantity,0);
    const returned=related.filter(m=>m.type==="return").reduce((s,m)=>s+m.quantity,0);
    const adjustmentIn=related.filter(m=>m.type==="adjustment_in").reduce((s,m)=>s+m.quantity,0);
    const adjustmentOut=related.filter(m=>m.type==="adjustment_out").reduce((s,m)=>s+m.quantity,0);
    if(returned>outbound)throw new Error("Las devoluciones no pueden superar las unidades que salieron.");
    const unitsAvailable=unitsProduced-outbound+returned+adjustmentIn-adjustmentOut;
    if(unitsAvailable<0)throw new Error("Los movimientos superan las unidades disponibles.");
    return {id,sizeMl,unitsProduced,unitsAvailable};
  });
  if(normalizedMovements.some(m=>!packageIds.has(m.packagingId)))throw new Error("El movimiento apunta a una presentación inexistente.");
  const packagedMl=packagings.reduce((sum,p)=>sum+p.sizeMl*p.unitsProduced,0);
  if(packagedMl+shrinkageMl>actualOutputMl+0.000001)throw new Error("Las presentaciones y la merma superan el volumen real producido.");
  const looseMl=Number(Math.max(0,actualOutputMl-packagedMl-shrinkageMl).toFixed(6));
  return {
    schemaVersion:FINISHED_STOCK_SCHEMA_VERSION,
    id:clean(record.id,120,"Identificador",true),
    productionId:clean(record.productionId,120,"Producción vinculada",true),
    productName:clean(record.productName,120,"Nombre del producto",true),
    batchCode:clean(record.batchCode,80,"Código de lote",true),
    actualOutputMl,packagedMl:Number(packagedMl.toFixed(6)),shrinkageMl,looseMl,
    packagings,movements:normalizedMovements,
    createdAt:iso(record.createdAt,"La fecha de creación"),
    updatedAt:iso(record.updatedAt,"La fecha de actualización")
  };
}

export function createFinishedStockBatch(production,input={},{
  id=input.id??makeId("finished"),
  now=new Date().toISOString()
}={}){
  if(!production||production.status!=="executed")throw new Error("Solo una fabricación ejecutada puede ingresar a producto terminado.");
  const packagings=(Array.isArray(input.packagings)?input.packagings:[]).map((p)=>({
    id:p.id??makeId("pack"),
    sizeMl:p.sizeMl,
    unitsProduced:p.unitsProduced
  }));
  return validateFinishedStockBatch({
    schemaVersion:FINISHED_STOCK_SCHEMA_VERSION,id,productionId:production.id,
    productName:production.productName,batchCode:production.batchCode,
    actualOutputMl:production.actualOutputMl,shrinkageMl:input.shrinkageMl??0,
    packagings,movements:[],createdAt:now,updatedAt:now
  });
}

export function recordFinishedStockMovement(batch,input={},{
  id=input.id??makeId("stockmove"),
  now=new Date().toISOString()
}={}){
  const current=validateFinishedStockBatch(batch);
  const packaging=current.packagings.find(p=>p.id===input.packagingId);
  if(!packaging)throw new Error("Seleccioná una presentación existente.");
  const type=input.type;
  if(!FINISHED_STOCK_MOVEMENT_TYPES.includes(type))throw new Error("Seleccioná un tipo de movimiento válido.");
  const quantity=number(input.quantity,"La cantidad de unidades",{min:1,max:1000000,integer:true});
  const related=current.movements.filter(m=>m.packagingId===packaging.id);
  const outbound=related.filter(m=>["sale","sample","damage","gift"].includes(m.type)).reduce((s,m)=>s+m.quantity,0);
  const returned=related.filter(m=>m.type==="return").reduce((s,m)=>s+m.quantity,0);
  const adjustmentIn=related.filter(m=>m.type==="adjustment_in").reduce((s,m)=>s+m.quantity,0);
  const adjustmentOut=related.filter(m=>m.type==="adjustment_out").reduce((s,m)=>s+m.quantity,0);
  const available=packaging.unitsProduced-outbound+returned+adjustmentIn-adjustmentOut;
  if(type==="return"){
    if(quantity>outbound-returned)throw new Error("La devolución supera las unidades que habían salido y siguen sin devolverse.");
  }else if(type==="adjustment_out"&&quantity>available){
    throw new Error("El ajuste de salida supera las unidades disponibles.");
  }else if(["sale","sample","damage","gift"].includes(type)&&quantity>available){
    throw new Error("No hay unidades suficientes. Disponibles: "+available+".");
  }
  if(type.startsWith("adjustment_")&&!String(input.notes??"").trim())throw new Error("Los ajustes de inventario requieren una justificación.");
  return validateFinishedStockBatch({
    ...current,
    movements:[...current.movements,{id,packagingId:packaging.id,type,quantity,notes:input.notes??"",movedAt:input.movedAt??now}],
    updatedAt:now
  });
}
