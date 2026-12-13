// Navigation only. Custom schemes are not an authentication mechanism.
export const SHORTCUTS=[
 {page:'home',label:'Mit køkken',url:'voreskok://shortcut/home'},
 {page:'recipes',label:'Opskrifter',url:'voreskok://shortcut/recipes'},
 {page:'plan',label:'Madplan',url:'voreskok://shortcut/plan'},
 {page:'shopping',label:'Indkøb',url:'voreskok://shortcut/shopping'},
 {page:'pantry',label:'Køkkenlager',url:'voreskok://shortcut/pantry'}
] as const;
export type ShortcutPage=(typeof SHORTCUTS)[number]['page'];
export function parseShortcut(url:unknown):ShortcutPage|null{
 // Exact literals reject arbitrary hosts, extra path, credentials, query, fragments and encoded IDs.
 if(typeof url!=='string')return null;
 return SHORTCUTS.find(s=>s.url===url)?.page??null;
}
