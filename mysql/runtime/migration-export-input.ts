// Accept a single SQL-editor JSON row or the exported JSON object, never arbitrary arrays.
export function unwrapExport(value:unknown){
 let v=value;
 if(Array.isArray(v)){if(v.length!==1)throw Error('expected_one_row');v=v[0];}
 if(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&Object.hasOwn(v,'migration_export'))v=(v as Record<string,unknown>).migration_export;
 if(typeof v==='string')v=JSON.parse(v);
 if(!v||typeof v!=='object'||Array.isArray(v)||!['vk-core-export-v1','vk-deferred-export-v1'].includes(String((v as Record<string,unknown>).format)))throw Error('unexpected_export');
 return v;
}
