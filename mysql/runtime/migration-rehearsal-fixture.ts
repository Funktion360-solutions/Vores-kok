import {FIELDS,DEFERRED} from './migration-core.ts';
export function migrationFixture(){
 const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),h=id(1),a=id(3),at='2026-12-11T12:34:56.123456Z';
 const mapping={format:'vk-core-mapping-v1',source_household:h,target_household:id(2),source_owner:a,target_owner:id(4)};
 const tables=Object.fromEntries(Object.keys(FIELDS).map(t=>[t,[] as Record<string,unknown>[]]));
 const common={household_id:h,created_by:a,created_at:at,updated_at:at};
 tables.people.push({...common,id:id(5),name:'Åse',relation:'Familie',birth_year:null,death_year:null,bio:null});
 tables.categories.push({id:id(6),household_id:h,name:'Middag',icon:'cookie',sort_order:0,legacy_id:null,created_at:at,updated_at:at});
 tables.tags.push({id:id(7),household_id:h,name:'Italiensk',created_at:at});
 tables.recipes.push({...common,id:id(8),title:'Syntetisk pasta',description:'Test',category_id:id(6),cuisine:'Italiensk',meal_types:['dinner'],servings:4,yield_unit:null,prep_minutes:10,cook_minutes:15,total_minutes:25,difficulty:'easy',notes:null,source_type:'manual',source_name:null,source_url:null,source_text:null,origin_person_id:id(5),origin_text:null,origin_year:null,origin_year_approx:true,legacy_id:null,legacy_author:null,legacy_last_modified:null,legacy_category_icon:null,archived_at:null,version:1,updated_by:a});
 tables.recipe_ingredients.push({id:id(9),recipe_id:id(8),household_id:h,position:0,section:null,quantity:'100.1234',quantity_max:'200.0000',unit:'g',unit_code:'g',name:'Pasta',name_normalized:'pasta',preparation:null,original_text:null,is_optional:false,is_scalable:true});
 tables.recipe_steps.push({id:id(10),recipe_id:id(8),household_id:h,position:0,section:null,body:'Rør.',timer_seconds:30});
 tables.recipe_tags.push({recipe_id:id(8),tag_id:id(7),household_id:h});
 tables.meal_plan_entries.push({...common,id:id(11),plan_date:'2026-12-11',slot:'dinner',position:0,recipe_id:id(8),title:null,servings:4,notes:null});
 tables.shopping_lists.push({...common,id:id(12),name:'Testliste',archived_at:null});
 tables.shopping_list_items.push({...common,id:id(13),list_id:id(12),name:'Pasta',name_normalized:'pasta',quantity:'100.1234',unit:'g',unit_code:'g',category:'other',note:null,checked:false,checked_at:null,checked_by:null,position:0,source_recipe_ids:[id(8)]});
 tables.pantry_locations.push({id:id(14),household_id:h,name:'Køleskab',kind:'fridge',position:0,created_at:at},{id:id(15),household_id:h,name:'Testlager',kind:'other',position:5,created_at:at});
 tables.pantry_items.push({...common,id:id(16),location_id:id(14),name:'Pasta',name_normalized:'pasta',quantity:'1.0000',unit:'g',unit_code:'g',best_before:null,opened_on:null,notes:null});
 return {mapping,raw:{format:'vk-core-export-v1',captured_at:at,household:{id:h,name:'Familie'},members:[{id:a,role:'owner'}],tables,deferred_counts:Object.fromEntries(DEFERRED.map(t=>[t,0]))}};
}
