import {describe,it,expect} from 'vitest';
import {startTimer,tickTimer,toggleTimer,recipeSearch} from '../src/lib/native-cooking';
describe('native cooking helpers',()=>{
 it('uses deadlines, pause and completion',()=>{
 const t=startTimer(1,'Test',60,1000),p=toggleTimer(t,11000);expect(p.remaining).toBe(50);expect(tickTimer(p,30000)).toEqual(p);const resumed=toggleTimer(p,30000);expect(tickTimer(resumed,80000).done).toBe(true);expect(()=>startTimer(1,'Test',0,0)).toThrow();
 });
 it('searches title and publication source',()=>{const rows=[{title:'Æblekage',source_name:null},{title:'Pasta',source_name:'AkselsMad'}];expect(recipeSearch(rows,' akselsmad ')).toEqual([rows[1]]);expect(recipeSearch(rows,'ÆBLE')).toEqual([rows[0]]);});
});
