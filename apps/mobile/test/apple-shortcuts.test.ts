import {describe,it,expect} from 'vitest';
import {SHORTCUTS,parseShortcut} from '../src/lib/apple-shortcuts';
describe('Apple navigation links',()=>{
 it('accepts only fixed navigation actions',()=>{for(const s of SHORTCUTS)expect(parseShortcut(s.url)).toBe(s.page);});
 it('rejects private IDs, session material, arbitrary URLs and commands',()=>{
 for(const s of [null,42,'https://voreskok.dk/shortcut/home','voreskok://shortcut/recipes?token=x','voreskok://shortcut/recipes#x','voreskok://shortcut/recipes/123','voreskok://shortcut/%72ecipes','voreskok://shortcut/logout','voreskok://evil/plan','voreskok://shortcut@evil/plan','voreskok://shortcut/plan/','voreskok://shortcut/../plan'])expect(parseShortcut(s)).toBeNull();
 });
});
