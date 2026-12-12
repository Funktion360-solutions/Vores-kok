import type {Pool,RowDataPacket} from 'mysql2/promise';
import {RecipeError} from './recipe-service.ts';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const invalid=()=>new RecipeError(400,'invalid_library_query');
const sources=['all','manual','legacy','akselsmad','demo','other'] as const;
const sorts=['recent','title','time'] as const;
const allowed=['q','source','category','ingredient','max_minutes','favorite','sort','page'];
const sourceSql="CASE WHEN r.source_type='manual' THEN 'manual' WHEN r.source_type='legacy_import' THEN 'legacy' WHEN r.source_type='other' AND BINARY r.source_name='AkselsMad' THEN 'akselsmad' WHEN r.source_type='other' AND BINARY r.source_name='Vores Kok synthetic provider' THEN 'demo' ELSE 'other' END";
export function libraryFilters(params:URLSearchParams){
 for(const k of params.keys())if(!allowed.includes(k)||params.getAll(k).length!==1)throw invalid();
 const str=(k:string,max:number)=>{const s=(params.get(k)??'').trim();if(s.length>max||/[\u0000-\u001f]/.test(s))throw invalid();return s;};
 const int=(k:string,min:number,max:number,def:number|null)=>{const s=params.get(k);if(s===null||s==='')return def;if(!/^\d{1,5}$/.test(s)||Number(s)<min||Number(s)>max)throw invalid();return Number(s);};
 const source=params.get('source')??'all',sort=params.get('sort')??'recent',favorite=params.get('favorite')??'0',category=str('category',36);
 if(!sources.includes(source as typeof sources[number])||!sorts.includes(sort as typeof sorts[number])||!['0','1'].includes(favorite)||category&&!uuid.test(category))throw invalid();
 return {q:str('q',100),ingredient:str('ingredient',100),source,sort,category,favorite:favorite==='1',max_minutes:int('max_minutes',1,40320,null),page:int('page',1,1000,1)!};
}
export function libraryQuery(actor:string,h:string,f:ReturnType<typeof libraryFilters>){
 if(!uuid.test(actor)||!uuid.test(h))throw invalid();
 const args:(string|number)[]=[actor,actor,h],where=['r.household_id=?','r.archived_at IS NULL'];
 if(f.q){where.push('(LOCATE(?,r.title)>0 OR LOCATE(?,COALESCE(r.description,\'\'))>0)');args.push(f.q,f.q);}
 if(f.ingredient){where.push('EXISTS (SELECT 1 FROM recipe_ingredients i WHERE i.household_id=r.household_id AND i.recipe_id=r.id AND LOCATE(?,i.name)>0)');args.push(f.ingredient);}
 if(f.source!=='all'){where.push('('+sourceSql+')=?');args.push(f.source);}
 if(f.category){where.push('r.category_id=?');args.push(f.category);}
 if(f.favorite)where.push('f.recipe_id IS NOT NULL');
 if(f.max_minutes!==null){where.push('r.total_minutes IS NOT NULL AND r.total_minutes<=?');args.push(f.max_minutes);}
 const order=f.sort==='title'?'r.title ASC,r.id ASC':f.sort==='time'?'r.total_minutes IS NULL ASC,r.total_minutes ASC,r.id ASC':'r.updated_at DESC,r.id DESC';
 const sql='SELECT r.id,r.title,r.servings,r.total_minutes,r.source_name,'+sourceSql+' AS source,c.name AS category, (f.recipe_id IS NOT NULL) AS favorite FROM recipes r JOIN household_members m ON m.household_id=r.household_id AND m.user_id=? LEFT JOIN favorites f ON f.household_id=r.household_id AND f.recipe_id=r.id AND f.user_id=? LEFT JOIN categories c ON c.household_id=r.household_id AND c.id=r.category_id WHERE '+where.join(' AND ')+' ORDER BY '+order+' LIMIT ? OFFSET ?';
 args.push(25,(f.page-1)*24);
 return {sql,args};
}
export async function searchLibrary(db:Pool,actor:string,h:string,params:URLSearchParams){
 const f=libraryFilters(params),{sql,args}=libraryQuery(actor,h,f);
 const [members]=await db.execute<RowDataPacket[]>('SELECT role FROM household_members WHERE user_id=? AND household_id=?',[actor,h]);
 if(!members.length)throw new RecipeError(404,'not_found');
 const [rows]=await db.execute<RowDataPacket[]>(sql,args);
 const [categories]=await db.execute<RowDataPacket[]>('SELECT c.id,c.name FROM categories c JOIN household_members m ON m.household_id=c.household_id AND m.user_id=? WHERE c.household_id=? ORDER BY c.name,c.id LIMIT 200',[actor,h]);
 return {items:rows.slice(0,24).map(r=>({id:r.id,title:r.title,servings:r.servings,total_minutes:r.total_minutes,source:r.source,source_name:r.source_name,category:r.category,favorite:Boolean(r.favorite)})),categories:categories.map(c=>({id:c.id,name:c.name})),page:f.page,has_more:rows.length>24&&f.page<1000,page_size:24,scope:'stored_household_recipes'};
}
