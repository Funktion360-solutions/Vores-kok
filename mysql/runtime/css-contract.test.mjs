import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('./ui/kitchen.css',import.meta.url),'utf8');
const tokens=readFileSync(new URL('../../packages/ui/tokens.css',import.meta.url),'utf8');
test('runtime design variables resolve against local shared or runtime declarations',()=>{
 const declared=new Set([...(tokens+'\n'+css).matchAll(/(--vk-[\w-]+)\s*:/g)].map(m=>m[1]));
 const referenced=new Set([...css.matchAll(/var\((--vk-[\w-]+)/g)].map(m=>m[1]));
 assert.deepEqual([...referenced].filter(name=>!declared.has(name)),[]);
});
test('runtime stylesheet uses only local asset URLs and no imported styles',()=>{
 const source=css.replace(/\/\*[\s\S]*?\*\//g,'');
 assert.doesNotMatch(source,/@import\b/i);
 for(const [,raw] of source.matchAll(/url\(([^)]+)\)/gi)){
  const url=raw.trim().replace(/^['"]|['"]$/g,'');
  assert.match(url,/^\/assets\/[a-z0-9.-]+$/);
 }
});
test('shared focus, responsive and accessibility contracts remain present',()=>{
 assert.match(css,/--vk-focus:\s*var\(--vk-terracotta\)/);
 assert.match(css,/summary:focus-visible,\s*input:focus-visible/);
 assert.match(css,/outline:\s*3px solid var\(--vk-focus\)/);
 for(const query of ['prefers-reduced-motion:reduce','forced-colors:active','max-width:900px','max-width:520px'])assert.ok(css.includes(query),query);
 assert.match(css,/\.personal-week-grid\s*\{[^}]*gap:\s*var\(--vk-space-4\)/);
 assert.match(css,/\.mark\.vk-brand-mark\s*\{[^}]*padding:0/);
 assert.doesNotMatch(css,/\.mark span\s*\{/);
});

test('header disclosure styles isolate top-level links and keep closed panels hidden',()=>{
 assert.match(css,/\.app-header details:not\(\[open\]\)>\.menu-panel\{display:none\}/);
 assert.match(css,/\.app-header details\[open\]>\.menu-panel\{display:grid\}/);
 assert.match(css,/\.main-nav>\.nav-link\[aria-current=page\]/);
 assert.doesNotMatch(css,/\.main-nav\s+\.nav-link\[aria-current=page\]/);
 assert.match(css,/\.app-header details\[open\]>summary::after\{transform:rotate\(225deg\)/);
 assert.match(css,/@keyframes vk-menu-fade\{from\{opacity:0\}to\{opacity:1\}\}/);
});
