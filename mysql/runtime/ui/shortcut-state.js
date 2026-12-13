// Shared presentation preference allowlist. Never grants permission or stores an identifier.
export const shortcutOptions=Object.freeze(['recipes','plan','shopping','pantry','books','workspace','events','offers','economy','assistant','heritage','media']);
export const defaultShortcuts=Object.freeze(['plan','shopping','pantry','books']);
export const maxShortcuts=6;
export function normalizeShortcuts(input){
 if(!Array.isArray(input))return [...defaultShortcuts];
 return [...new Set(input.filter(id=>typeof id==='string'&&shortcutOptions.includes(id)))].slice(0,maxShortcuts);
}
export function addShortcut(input,id){
 const values=normalizeShortcuts(input);
 if(!shortcutOptions.includes(id)||values.includes(id)||values.length>=maxShortcuts)return values;
 return [...values,id];
}
export function removeShortcut(input,id){return normalizeShortcuts(input).filter(v=>v!==id);}
export function moveShortcut(input,id,delta){
 const values=normalizeShortcuts(input),index=values.indexOf(id);
 if(index<0||![-1,1].includes(delta)||index+delta<0||index+delta>=values.length)return values;
 [values[index],values[index+delta]]=[values[index+delta],values[index]];return values;
}
