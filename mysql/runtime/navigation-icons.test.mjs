import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationIcon,navigationIconNames} from './ui/navigation-icons.js';

const doc={createElementNS(namespace,tag){
 return {namespace,tag,attributes:{},children:[],setAttribute(key,value){this.attributes[key]=value},append(child){this.children.push(child)}};
}};
test('all local navigation destinations have distinct accessible decorative SVG geometry',()=>{
 const expected=['home','recipes','workspace','events','plan','shopping','offers','pantry','books','heritage','media','economy','assistant','homey','settings','account','more'];
 assert.deepEqual(navigationIconNames,expected);
 const seen=new Set();
 for(const name of expected){
  const icon=navigationIcon(name,doc);
  assert.equal(icon.namespace,'http://www.w3.org/2000/svg');
  assert.equal(icon.tag,'svg');
  assert.equal(icon.attributes.viewBox,'0 0 24 24');
  assert.equal(icon.attributes.stroke,'currentColor');
  assert.equal(icon.attributes['aria-hidden'],'true');
  assert.equal(icon.attributes.focusable,'false');
  assert.equal(icon.children.length,1);
  assert.equal(icon.children[0].tag,'path');
  const d=icon.children[0].attributes.d;
  assert.match(d,/^[MmLlHhVvCcSsQqTtAaZz0-9. ,+-]+$/);
  assert.ok(!seen.has(d));seen.add(d);
 }
});
test('unknown or prototype names cannot supply markup or geometry',()=>{
 for(const name of ['missing','__proto__','toString','<svg>'])assert.throws(()=>navigationIcon(name,doc),RangeError);
});
