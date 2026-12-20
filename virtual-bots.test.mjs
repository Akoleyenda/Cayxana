import assert from 'node:assert/strict';
import {activeBots,roomBots,botReply,PROFILES,botConfig} from './virtual-bots.mjs';
assert.equal(PROFILES.length,150);
assert.equal(new Set(PROFILES.map(x=>x.id)).size,150);
assert.equal(new Set(PROFILES.map(x=>x.nick)).size,150);
for(let i=0;i<100;i++){
  const time=i*300000, a=activeBots({},time);
  assert(a.length>=100&&a.length<=150);
  assert.equal(new Set(a.map(b=>b.id)).size,a.length);
  const ids=['one','two','three'];
  const rooms=ids.flatMap(id=>roomBots({},time,id,ids));
  assert.equal(new Set(rooms.map(b=>b.id)).size,rooms.length);
  assert(rooms.every(b=>a.includes(b)));
  assert.deepEqual(a,activeBots({},time));
}
assert.equal(activeBots({enabled:false}).length,0);
assert.equal(activeBots({cap:44}).length,44);
assert.equal(activeBots({cap:0}).length,0);
assert.equal(activeBots({rotate:false}).length,150);
assert.equal(botConfig({cap:999}).cap,150);
assert.equal(roomBots({rooms:false},0,'one',['one']).length,0);
assert.equal(roomBots({},0,'private',['one']).length,0);
assert.match(botReply('salam','virtual-1'),/salam/i);
assert.match(botReply('kimsən','virtual-1'),/bot|virtual|real insan deyiləm/i);
console.log('All virtual bot tests passed');
