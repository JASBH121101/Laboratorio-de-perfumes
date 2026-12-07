const API="https://en.wikipedia.org/w/api.php";
function cleanSnippet(value){return String(value??"").replace(/<[^>]*>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&#039;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/\s+/g," ").trim().slice(0,700);}
export async function searchFreeEssenceSources(query,{fetchApi=globalThis.fetch,limit=5}={}){
 const term=String(query??"").trim().replace(/\s+/g," ");
 if(!term)throw new Error("Escribí un nombre de esencia para iniciar la búsqueda.");
 if(term.length>180)throw new Error("La búsqueda no puede superar 180 caracteres.");
 if(!Number.isInteger(limit)||limit<1||limit>10)throw new Error("El límite de resultados debe estar entre 1 y 10.");
 if(typeof fetchApi!=="function")throw new Error("La búsqueda necesita conexión a internet.");
 const params=new URLSearchParams({action:"query",list:"search",srsearch:term,srlimit:String(limit),srprop:"snippet|timestamp",format:"json",origin:"*"});
 let response;try{response=await fetchApi(API+"?"+params.toString(),{headers:{Accept:"application/json"}});}catch{throw new Error("No se pudo conectar con la fuente gratuita. Revisá tu conexión.");}
 if(!response?.ok)throw new Error("La fuente gratuita no respondió correctamente.");
 let payload;try{payload=await response.json();}catch{throw new Error("La respuesta de la fuente gratuita no se pudo interpretar.");}
 if(!Array.isArray(payload?.query?.search))throw new Error("La fuente gratuita devolvió una respuesta inesperada.");
 return {query:term,sourceName:"Wikipedia",searchedAt:new Date().toISOString(),results:payload.query.search.slice(0,limit).map(entry=>{const title=String(entry.title??"").trim().slice(0,180);return {title,snippet:cleanSnippet(entry.snippet),url:"https://en.wikipedia.org/wiki/"+encodeURIComponent(title.replace(/\s+/g,"_")),timestamp:entry.timestamp?String(entry.timestamp):null};}).filter(x=>x.title)};
}
