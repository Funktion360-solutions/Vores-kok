import test from 'node:test';
import assert from 'node:assert/strict';
import {createHealth} from './health.ts';
import {cpuPercent,renderReport} from '../../scripts/dev/server-manager.ts';
test('health is cached, reports failed and stalled probes and never overlaps',async()=>{
 let time=1000,release:()=>void=()=>{},calls=0;
 const h=createHealth(()=>{calls++;return new Promise<void>(r=>{release=r;});},()=>time);
 assert.equal(h.snapshot().status,'checking');
 const pending=h.check();await h.check();assert.equal(calls,1);
 time+=11000;assert.equal(h.snapshot().status,'degraded');release();await pending;
 assert.equal(h.snapshot().database,'ok');time+=91000;assert.equal(h.snapshot().database,'unavailable');
 const failed=createHealth(async()=>{throw Error('secret must not leak');});await failed.check();assert.equal(failed.snapshot().status,'degraded');assert.ok(!JSON.stringify(failed.snapshot()).includes('secret'));
});
test('CPU sampling and report escape untrusted strings',()=>{
 assert.equal(cpuPercent({idle:100,total:200},{idle:140,total:300}),60);
 assert.equal(cpuPercent({idle:0,total:0},{idle:0,total:0}),null);
 const html=renderReport({captured_at:'now',host:{os:'<script>alert(1)</script>',cpu_percent:20,ram_total_bytes:1,ram_free_bytes:1,disk_available_bytes:1,disk_total_bytes:1,uptime_seconds:1},service:{agent:'loaded',status:'unavailable'},checkout:{commit:'abc',node:'v24'},logs:[],backup:'not_verified'});
 assert.ok(!html.includes('<script>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('Ikke verificeret'));
});
