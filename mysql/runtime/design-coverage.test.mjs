import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {navigationIconNames} from './ui/navigation-icons.js';
const coverage=JSON.parse(readFileSync(new URL('../../docs/v2/design-coverage.json',import.meta.url),'utf8'));
const manual=readFileSync(new URL('../../docs/v2/design-manual.md',import.meta.url),'utf8');
test('design inventory covers every primary navigation destination and distinct critical subviews',()=>{
 assert.equal(coverage.schemaVersion,1);
 const screens=coverage.screens;
 const ids=new Set(screens.map(s=>s.id));
 assert.equal(ids.size,screens.length);
 for(const id of navigationIconNames.filter(n=>n!=='more'))assert.ok(screens.some(s=>s.id===id&&s.primary===id),id);
 for(const id of ['login','join','search','personal-catalog','personal-detail','personal-week','personal-cook','personal-collections','recipe-detail','edit-recipe','catalog-demo','catalog-cook','cook','planner','smartscan','management','provider-admin'])assert.ok(ids.has(id),id);
 for(const s of screens){assert.ok(s.title&&s.scope&&s.states.length>=2);assert.ok(s.primary===null||navigationIconNames.includes(s.primary));assert.equal(s.status,'pending');}
});
test('manual identifies current baseline and separates owner approval from implementation',()=>{
 assert.match(manual,/Design System 1\.0/);
 assert.ok(manual.includes(coverage.baseline));
 assert.match(manual,/0\.7\.5\.0/);
 assert.match(manual,/not final owner approval/);
});
