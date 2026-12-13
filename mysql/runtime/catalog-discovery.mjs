// Read-only discovery over normalized fixture recipes; filters validated by the catalog service.
const fold=s=>s.normalize('NFC').toLocaleLowerCase('da-DK');
const terms=s=>fold(s).split(/\s+/u).filter(Boolean);
const matchesTerms=(words,fields)=>{const values=fields.map(fold);return words.every(w=>values.some(v=>v.includes(w)));};
export function discoverFixtures(records,f){
 if(!Array.isArray(records)||records.some(r=>r.source!=='fixture'||r.access!=='synthetic_only'||!/^fixture:[1-9]\d{0,9}$/.test(r.key)))throw Error('invalid_discovery_source');
 const query=terms(f.q),ingredients=terms(f.ingredient);
 const candidates=records.filter(r=>matchesTerms(query,[r.title,r.description??'',...r.categories.map(c=>c.name)])&&matchesTerms(ingredients,r.ingredients.map(i=>i.name))&&(f.max_minutes===null||r.timing.total_minutes!==null&&r.timing.total_minutes<=f.max_minutes));
 const categories=[...new Map(records.flatMap(r=>r.categories).map(c=>[c.id,c])).values()].map(c=>({...c,count:candidates.filter(r=>r.categories.some(x=>x.id===c.id)).length})).sort((a,b)=>a.name.localeCompare(b.name,'da-DK')||String(a.id).localeCompare(String(b.id)));
 const matches=candidates.filter(r=>!f.category||r.categories.some(c=>c.id===f.category));
 const title=(a,b)=>a.title.localeCompare(b.title,'da-DK')||a.key.localeCompare(b.key);
 matches.sort((a,b)=>f.sort==='time'?((a.timing.total_minutes??Infinity)-(b.timing.total_minutes??Infinity)||title(a,b)):f.sort==='recent'?((b.source_modified_at??'').localeCompare(a.source_modified_at??'')||title(a,b)):title(a,b));
 const offset=(f.page-1)*f.page_size;
 return {categories,total_available:records.length,category_candidate_count:candidates.length,total:matches.length,page:f.page,page_size:f.page_size,has_more:offset+f.page_size<matches.length,items:matches.slice(offset,offset+f.page_size).map(r=>({key:r.key,title:r.title,description:r.description,servings:r.servings,total_minutes:r.timing.total_minutes,category:r.primary_category?.name??null,access:r.access}))};
}
