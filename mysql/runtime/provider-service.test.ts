import test from 'node:test';
import assert from 'node:assert/strict';
import {mapFixtureDto,providerMode} from './provider-service.ts';
import {FIXTURES} from './provider-fixtures.ts';
test('provider defaults disabled and cannot enable live content',()=>{
 assert.equal(providerMode({}),'disabled');assert.equal(providerMode({VK_RECIPE_PROVIDER_MODE:'fixture'}),'fixture');
 for(const mode of ['live','mambeno','enabled'])assert.throws(()=>providerMode({VK_RECIPE_PROVIDER_MODE:mode}),{status:503});
});
test('synthetic DTO mapping preserves original amount, group and unknown metadata',()=>{
 const r=mapFixtureDto(FIXTURES[0]);
 assert.equal(r.input.ingredients[0].quantity,'400');assert.equal(r.input.ingredients[1].section,'Sauce');
 assert.equal(r.input.difficulty,null);assert.equal(r.input.steps.length,2);
 assert.throws(()=>mapFixtureDto({...FIXTURES[0],sourceUrl:'https://example.invalid'}),{status:400});
 assert.throws(()=>mapFixtureDto({...FIXTURES[0],imageUrl:'https://example.invalid'}),{status:400});
});
