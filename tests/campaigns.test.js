// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
function campaign(scenarioId,player=0,save){
  const events=[],engine=chengduSimulation(data=>events.push(data));
  function send(type,params={}){
    events.length=0;engine.receive({type,...params});return events.at(-1);
  }
  function tick(time){
    events.length=0;engine.tick(time);return events.find(e=>e.calendar);
  }
  const init=send('init',{scenarioId,cities,player,links:G.neighbors,save,seed:372});
  return {init,send,tick,step:hours=>send('step',{hours})};
}
const officer=n=>G.officers.find(o=>o.name===n).id;
test('九个年代独立开局，272 城各有归属，所有武将都有登场剧本',()=>{
  assert.deepEqual(G.scenarios.map(e=>e.id),[184,190,194,200,208,211,215,219,222]);
  assert.equal(new Set(G.officers.map(o=>o.name)).size,G.officers.length);
  assert.ok(G.officers.length>=250);
  const seen=new Set();
  for(const e of G.scenarios){
    assert.equal(new Set(e.factions.map(v=>v.name)).size,e.factions.length);
    assert.equal(e.counts.reduce((s,n)=>s+n,0),272);
    assert.equal(e.owners.length,272);
    assert.ok(e.factions.length>3&&e.counts.every(Boolean));
    const heroes=e.heroes.filter(n=>n>=0);
    assert.equal(new Set(heroes).size,heroes.length);
    e.heroes.forEach((g,i)=>{if(g>=0)assert.equal(e.loyalty[g],e.owners[i])});
    for(const [f,v] of e.factions.entries()){
      const s=G.create(f,e.id);
      assert.equal(s.cities[s.selected].f,f);assert.equal(G.general(s.cities[s.selected]).name,v.lord);
      assert.equal(e.loyalty.filter(i=>i===f).length,v.count);
    }
    e.loyalty.forEach((f,i)=>{if(f>=0){assert.ok(e.factions[f]);seen.add(i)}});
  }
  assert.equal(seen.size,G.officers.length);
  assert.equal(G.scenario(184).loyalty[officer('诸葛亮')],-1);
  assert.equal(G.scenario(222).loyalty[officer('曹操')],-1);
  assert.notEqual(G.scenario(190).loyalty[officer('袁绍')],G.scenario(190).loyalty[officer('袁术')]);
  assert.notEqual(G.scenario(190).loyalty[officer('刘备')],G.scenario(190).loyalty[officer('公孙瓒')]);
});
test('高编号势力能开局、任免和逐家议和，轮到各路 AI 出兵，切换战役后可完整恢复',()=>{
  const e=G.scenario(190),player=e.factions.findIndex(v=>v.lord==='刘繇');
  const {init,step,send}=campaign(190,player);
  assert.equal(init.cityId,e.factions[player].home);
  assert.equal(init.peace.length,32);
  const id=officer('太史慈'),g=officer('张英');
  assert.match(send('governor',{hero:id}).msg,/不可任命/);
  assert.equal(send('governor',{hero:g}).cities[init.cityId][6],g);
  const pact=send('truce',{f:19});
  assert.equal(pact.peace[19],90);assert.equal(pact.peace[18],0);
  const st=step(24*30+3);
  assert.ok(st.armies.some(m=>m.f>2&&m.f!==player));
  const next=send('reset',{scenarioId:184,player:3});
  assert.equal(next.cityId,37);assert.equal(next.hour,8);assert.ok(next.peace.every(n=>n===0));
  const loaded=send('reset',{save:st.save,scenarioId:190,player});
  assert.equal(loaded.hour,11);assert.equal(loaded.save,st.save);
  const epoch=loaded.epoch;
  assert.equal(send('reset',{scenarioId:222,player:22}),undefined);
  assert.equal(send('reset',{scenarioId:185,player:0}),undefined);
  assert.equal(step(1).epoch,epoch);
});
test('同一时钟按小时推进，跨零点才结算日粮，跨年及换季按开局月份计算',()=>{
  const {init,step}=campaign(208);
  assert.deepEqual([init.calendar.year,init.calendar.month,init.calendar.season],[208,10,2]);
  const dusk=step(10),night=step(5);
  assert.equal(dusk.hour,18);assert.equal(night.hour,23);assert.equal(night.day,0);
  assert.equal(night.food,init.food);assert.deepEqual(night.cities,init.cities);
  const save=campaign(undefined,0,night.save);
  assert.deepEqual(save.init.calendar,night.calendar);assert.equal(save.init.scenarioId,208);
  const dawn=step(1);
  assert.equal(dawn.hour,0);assert.equal(dawn.day,1);
  assert.equal(dawn.food,init.food+Math.trunc(init.stats.net/10));
  assert.equal(dawn.save,save.step(1).save);
  const winter=step(24*59);
  assert.equal(winter.calendar.season,3);assert.equal(winter.stats.gross,Math.floor(winter.stats.farmers*2));
  const jan=step(24*30);
  assert.deepEqual([jan.calendar.year,jan.calendar.month,jan.calendar.day],[209,1,1]);
});
test('实际倍速、暂停和挂起的时钟，小时更新不回传全图或街景',()=>{
  const {send,tick}=campaign(184,3);
  send('focus',{value:false});
  send('speed',{value:1});
  const t=performance.now();
  assert.equal(tick(t+1000),undefined);
  const st=tick(t+2001);
  assert.equal(st.hour,9);assert.ok(st.timeOnly);assert.equal(st.mesh,undefined);
  assert.equal(st.provinces,undefined);assert.equal(JSON.parse(st.save).hour,9);
  send('hidden',{value:true});assert.equal(tick(t+9000),undefined);
  send('hidden',{value:false});send('speed',{value:8});
  assert.equal(tick(performance.now()+1001).hour,13);
  send('speed',{value:0});assert.equal(tick(t+99999),undefined);
});
test('随军缓行与全图共用时钟，切回全程、调速和抵达均可解除缓行',()=>{
  const {send,tick,step}=campaign(219);
  const m=send('march',{from:8,to:129,n:8600}).armies[0];
  assert.equal(send('escort',{mid:m.mid}).speed,0);
  send('speed',{value:3});
  assert.equal(send('escort',{mid:m.mid}).speed,1/200);
  assert.equal(tick(performance.now()+2000),undefined);
  const back=send('escort',{mid:0});
  assert.equal(back.speed,3);assert.equal(back.fraction,.005);
  send('escort',{mid:m.mid});
  assert.equal(send('speed',{value:8}).speed,8);
  send('escort',{mid:m.mid});
  const done=step(24*m.due);
  assert.equal(done.speed,8);assert.ok(!done.armies.some(a=>a.mid===m.mid));
});
test('深夜出征，未到出发时刻不得提前入城，小时进度与读档一致',()=>{
  const {step,send}=campaign(219);
  step(15);
  const m=send('march',{from:8,to:129,n:1000,tid:0}).armies[0];
  assert.equal(m.startHour,23);
  const mid=step(m.due*24-1);
  assert.equal(mid.armies.length,1);assert.equal(mid.hour,22);
  const game={campaignDay:mid.day,hour:mid.hour};
  assert.equal(G.remaining(game,m),'1 时');assert.ok(G.progress(game,m)<1);
  const copy=campaign(219,0,mid.save);
  const arrived=step(1);assert.equal(arrived.armies.length,0);
  assert.equal(arrived.save,copy.step(1).save);
});
test('原三方存档保留 215 年、已占城池和老武将任命，补齐新增将领',()=>{
  const legacy=JSON.parse(campaign(0).init.save);
  delete legacy.scenarioId;delete legacy.hour;
  legacy.day=78;legacy.loyalty=legacy.loyalty.slice(0,20);
  legacy.cities[0].f=0;legacy.cities[0].hero=-1;
  [legacy.cities[7].hero,legacy.cities[8].hero]=[0,5];
  const st=campaign(undefined,0,JSON.stringify(legacy)).init;
  assert.equal(st.scenarioId,0);assert.equal(st.calendar.year,215);
  assert.equal(st.hour,8);assert.equal(st.day,78);assert.equal(st.cities[0][2],0);
  assert.equal(st.cities[8][6],5);assert.equal(st.loyalty.length,G.officers.length);
  assert.deepEqual(st.loyalty.slice(0,20),legacy.loyalty);
});

for(const [count,factions,officers] of [[229,23,253],[241,26,263]]){
test(count+' 城旧档保留原有城邑、将领、军队和时钟，按存档剧本补齐新增城邑',()=>{
  const old=campaign(190,1);
  const {cityId}=old.init;
  const to=G.neighbors[cityId][0];
  old.send('march',{from:cityId,to,n:300});
  const state=JSON.parse(old.step(2).save);
  state.cities.length=state.districts.length=count;
  state.peace.length=state.cooldown.length=factions;
  state.loyalty.length=officers;
  state.gold=4137;
  const {init}=campaign(219,0,JSON.stringify(state));
  const saved=JSON.parse(init.save);
  assert.equal(init.scenarioId,190);
  assert.equal(init.cityId,cityId);
  assert.equal(init.player,1);
  assert.equal(init.gold,4137);
  assert.equal(init.hour,10);
  assert.equal(init.armies.length,1);
  assert.deepEqual(saved.armies,state.armies);
  assert.deepEqual(saved.cities.slice(0,count),state.cities);
  assert.deepEqual(saved.districts.slice(0,count),state.districts);
  assert.deepEqual(saved.loyalty.slice(0,officers),state.loyalty);
  assert.equal(saved.loyalty.length,G.officers.length);
  assert.equal(saved.peace.length,32);
  const era=G.scenario(190);
  for(const c of saved.cities.slice(count)){
    assert.equal(c.f,era.owners[c.id]);
    assert.equal(c.hero,era.heroes[c.id]);
    assert.ok(saved.districts[c.id].pop>0);
  }
  assert.equal(campaign(219,0,init.save).init.save,init.save);
});
}
test('列岛开局跨海增援与读档，跳过海峡中转城不可直接派兵',()=>{
  const id=n=>cities.find(c=>c.name===n).id;
  const player=G.scenario(219).factions.findIndex(f=>f.name==='倭');
  const start=campaign(219,player);
  const from=id('一支'),to=id('对马');
  assert.equal(start.init.cityId,id('伊都'));
  assert.equal(start.send('switch',{id:from}).cityId,from);
  assert.match(start.send('march',{from,to:id('狗邪'),n:300}).msg,/相邻/);
  const launch=start.send('march',{from,to,n:500});
  assert.ok(launch.deployed);
  const days=launch.armies[0].due;
  const halfway=start.step(days*12);
  assert.equal(halfway.armies.length,1);
  const end=campaign(219,player,halfway.save).step(days*12);
  assert.equal(end.armies.length,0);
  assert.equal(end.cities[to][0],start.init.cities[to][0]+500);
  assert.equal(end.cities[from][0],start.init.cities[from][0]-500);
});
