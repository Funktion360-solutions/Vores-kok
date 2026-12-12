import test from 'node:test';
import assert from 'node:assert/strict';
import {newTimer,tickTimer,toggleTimer,formatClock,moveStep,timerSuggestions} from './ui/cook-state.js';
test('absolute deadlines survive delayed ticks; pause and resume independent timers',()=>{
 const start=1000000,t=newTimer('a','Pasta',90,start),other=newTimer('b','Ovn',300,start);
 assert.equal(tickTimer(t,start+31000).remaining,59);
 const paused=toggleTimer(t,start+31000);assert.equal(paused.endsAt,null);assert.equal(tickTimer(paused,start+90000).remaining,59);
 const resumed=toggleTimer(paused,start+90000);assert.equal(resumed.endsAt,start+149000);
 assert.equal(tickTimer(resumed,start+149000).done,true);assert.equal(tickTimer(other,start+149000).remaining,151);
 assert.equal(toggleTimer(t,start+90000).done,true);
 assert.equal(formatClock(3661),'1:01:01');assert.throws(()=>newTimer('x','x',0,start),RangeError);
});
test('timer suggestions and navigation bounds',()=>{
 assert.deepEqual(timerSuggestions({body:'Kog i 8–10 minutter og hvil 1,5 time.',timer_seconds:600}),[600,5400]);
 assert.deepEqual(timerSuggestions({body:'200 g mel ved 180°C',timer_seconds:null}),[]);
 assert.equal(moveStep(0,-1,3),0);assert.equal(moveStep(2,1,3),3);assert.equal(moveStep(3,1,3),3);
});
