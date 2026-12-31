// SPDX-License-Identifier: MPL-2.0
'use strict';
// Slower, opt-in check for changes to the roster, techniques or replay.
// Play each ordered pairing once per difficulty with a repeatable policy.
const assert=require('node:assert/strict');
const {officers}=require('../src/game.js');
const {battleDuel}=require('../src/battle/duel.js');
const {duelReplay}=require('../src/battle/duel-replay.js');
const roster=officers.map(c=>({...c,hero:c.id,present:true}));

function play(rules,home,away){
  const key=home.id*roster.length+away.id;
  const p=key%2?'a':'d',e=p==='a'?'d':'a';
  const b={id:'matrix'+key,seed:(Math.imul(key,1664525)+1013904223)>>>0,
    commanders:{[p]:home,[e]:away},playerSide:p,
    groups:[p,e].map(side=>({side,state:'steady',count:500,morale:50}))};
  const send=(command,value)=>assert.ok(rules.command(b,{command,value,round:b.duel?.round}),command);
  send('duel');send('duelAccept');
  const d=b.duel;
  while(d.stage==='ready'){
    assert.ok(d.round<=rules.maxRounds);
    const t=d.turn;
    assert.ok(rules.can(d[e],t.choice,t.enemyArt));
    assert.ok(t.odds[t.choice]>0);
    assert.equal(t.odds.reduce((sum,n)=>sum+n),100);
    // Rotate through different rounds for the art and all three levels
    // of timing. Pick a counter to the tell without reading the choice.
    if(d.round===key%4+2)send('duelArm',true);
    const counter=rules.moves.findIndex(m=>m.beats===t.hint);
    const move=rules.can(d[p],counter,t.armed)?counter:1,effort=(key+d.round)%3;
    send('duelMove',move);
    rules.tick(b,rules.windowFor(move).beat+(effort===1?.14:0));
    if(effort)send('duelFocus');
    rules.tick(b,rules.timing.end);
    for(const f of [d[p],d[e]]){
      assert.ok(Number.isInteger(f.energy)&&f.energy>=0&&f.energy<=rules.capacity);
      assert.ok(Number.isInteger(f.spirit)&&f.spirit>=0&&f.spirit<=100);
    }
  }
  assert.equal(d.stage,'verdict');
  const diff=d[p].spirit-d[e].spirit;
  assert.equal(d.winner,diff>0?p:diff<0?e:'draw');
  assert.equal(b.groups[0].morale,50+rules.morale*Math.sign(diff));
  assert.equal(b.groups[1].morale,50-rules.morale*Math.sign(diff));
  const film=duelReplay(d,rules);
  for(const [i,h] of d.history.entries()){
    film.seek(i+1,rules.timing.impact);
    const result=film.study().options[h.moves[p]];
    assert.equal(result.energy,h.energy[p]);
    assert.equal(result.net,h.lost[e]-h.lost[p]);
    assert.equal(result.foe,h.lost[e]);assert.equal(result.own,h.lost[p]);
  }
  return d.history.length;
}
let matches=0,passes=0;
for(const level of [0,1,2]){
  const rules=battleDuel(null,null,level);
  for(const home of roster)for(const away of roster){
    if(home===away)continue;
    try{passes+=play(rules,home,away);matches++}
    catch(error){console.error(home.name+' 对 '+away.name+'，难度 '+level);throw error}
  }
}
console.log(`${roster.length} 名武将，${matches} 场单挑，${passes} 合结算与拆招一致。`);
