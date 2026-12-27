// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const sites=require('../data/live-sites.js');
const {chengduWorks}=require('../src/city/works.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const {chengduCatalog}=require('../src/city/catalog.js');
const {cityGovernance}=require('../src/city/governance.js');
const book=chengduCatalog(),rules=cityGovernance(book),land=chengduWorks(sites[8]);
const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
const law=(aim,options)=>({...rules.template(aim),...options});
const proposal=s=>rules.propose(s,s.stats,s.civic,s.survey);
function run(save){
  let result;
  const worker=chengduSimulation(row=>{result=row});
  function send(type,params={}){
    result=undefined;
    worker.receive({type,...params});
    return result;
  }
  const init=send('init',{cities,links:G.neighbors,seed:215,save:save&&JSON.stringify(save)});
  return {init,send,step:days=>send('step',{days}),snapshot:()=>JSON.parse(send('save').manual),
    decree:(aim,overrides,options)=>send('decree',{law:law(aim,overrides),...options}),
    plot:(k,ids)=>send('design',{k,ids}),
    plan:(k,x,y,u,v)=>{
      send('building',{value:true});
      return send('plan',{k,a:land.point(x,y),b:u==null?null:land.point(u,v)});
    }};
}
function balanced(r){
  assert.equal(r.cash,r.tax-r.spent-r.wages+(r.exports-r.imports)/10+r.other);
  assert.equal(r.stores,r.arrivals-r.rations-r.relief-r.sent+r.imports-r.exports);
  assert.equal(r.people,r.settled-r.departed);
  assert.ok(r.arrivals>=0&&r.rations>=0&&r.shortage>=0);
}
const initial=run().snapshot();

test('临街划区只留地，不占工、不产出、不扣款。非法地块整批退回，开工前可撤回',()=>{
  const a=run(),start=a.init,ids=a.send('survey').rooms;
  assert.ok(ids.length>10&&!ids.includes(start.gate));
  for(const [k,plan] of [[2,[ids[0],start.gate]],[2,[192]],[3,[345]],[4,[-1]],[28,[ids[0]]],[5,[]]]){
    assert.ok(!a.plot(k,plan).save);
    assert.deepEqual(a.snapshot(),initial);
  }
  const s=a.plot(3,[52,74,52]);
  assert.deepEqual(s.civic.plots,[52,74]);
  assert.equal(s.civic.signed,false);
  assert.equal(s.stats.planned[3],2);
  assert.equal(s.stats.offline,start.stats.offline);
  assert.deepEqual(s.stats.ops,start.stats.ops);
  assert.deepEqual(s.stats.roles,start.stats.roles);
  assert.equal(s.gold,start.gold);
  assert.equal(s.target,start.target);
  assert.equal(s.builds.length,0);
  assert.ok(!a.send('survey').rooms.includes(52));
  const first=a.send('withdraw',{i:52});
  assert.equal(first.grid[52],0);
  assert.equal(first.gold,start.gold);
  assert.ok(a.send('survey').rooms.includes(52));
  assert.deepEqual(a.send('withdraw',{i:74}).civic.plots,[]);
  assert.ok(!a.send('withdraw',{i:192}).save);
});

test('商贸留地由官吏择业，桑园投产再织锦，完工释放民夫，按旬结账',()=>{
  const a=run();
  a.plot(3,[52,74]);
  const signed=a.decree(2,{auto:false});
  assert.equal(proposal(signed).next.k,16);
  const start=a.step(1);
  assert.equal(start.grid[52],16);
  assert.equal(start.gold,a.init.gold-90);
  assert.equal(start.stats.builders,16);
  assert.equal(start.stats.ops[16],0);
  assert.equal(start.stats.pending[16],1);
  assert.equal(start.stats.roles.reduce((n,[,v])=>n+v,0),start.pop);
  assert.ok(!a.send('withdraw',{i:52}).save);
  const grow=a.step(4);
  assert.equal(grow.stats.ops[16],1);
  assert.equal(grow.grid[74],19);
  assert.equal(grow.civic.account.spent,285);
  assert.equal(grow.stats.ops[19],0);
  const harvest=a.step(5);
  assert.equal(harvest.civic.history[0].sales,0);
  assert.equal(harvest.civic.account.spent,0);
  const sell=a.step(10);
  assert.equal(sell.stats.builders,0);
  assert.equal(sell.stats.ops[19],1);
  assert.ok(sell.civic.history[0].sales>0);
  sell.civic.history.forEach(balanced);
  assert.equal(sell.civic.history[0].revenue,sell.civic.history[0].sales*14);
  assert.equal(sell.stats.placed[16],1);
});

test('工费、留库、停工与工队同受约束，反复颁令不重置旬额',()=>{
  const poor=run({...initial,gold:310});
  poor.decree(2);
  const held=poor.step(1);
  assert.equal(held.gold,310);assert.equal(held.builds.length,0);
  assert.match(proposal(held).reason,/留库/);
  const a=run();
  a.plan(25,9,12);
  a.decree(0,{auto:false,works:1});
  assert.match(proposal(a.step(1)).reason,/工费上限/);
  const decree=a.decree(0,{auto:false});
  assert.equal(decree.civic.plots.length,1);
  const start=a.step(1);
  assert.equal(start.civic.account.spent,260);
  a.decree(0,{works:0});
  const idle=a.step(7);
  assert.equal(idle.civic.account.spent,260);
  assert.equal(idle.stats.pending[25],1);
  const finish=a.step(1);
  assert.equal(finish.stats.ops[25],1);
  assert.equal(finish.civic.history[0].spent,260);
  assert.equal(finish.builds.length,0);
  const b=run();
  b.decree(2,{works:3});
  const two=b.step(2);
  assert.equal(two.builds.length,2);
  assert.equal(two.stats.builders,32);
  const revise=b.decree(4,{works:1});
  assert.equal(revise.civic.account.spent,two.civic.account.spent);
  assert.equal(proposal(revise).available,0);
  assert.equal(b.step(2).builds.length,2);
});

test('路未通只可留地，完工再接入。迁拆次日复核，撤回及读档不改变目标',()=>{
  const a=run();
  const branch=a.plan(1,11,11,11,14);
  assert.equal(branch.gold,initial.gold);
  assert.equal(branch.survey.roads[0].cost,24);
  assert.equal(branch.open[0],false);
  const held=a.plan(7,10,13);
  assert.equal(held.survey.plots[0].linked,false);
  assert.equal(held.stats.offline,0);
  assert.equal(held.stats.second,false);
  const begin=a.step(1);
  assert.equal(begin.civic.account.spent,24);
  assert.equal(begin.stats.builders,8);
  assert.equal(begin.stats.second,false);
  assert.ok(!a.send('withdraw',{road:0}).save);
  const b=run(a.snapshot()),opened=b.step(1);
  assert.equal(opened.open[0],true);
  assert.equal(opened.stats.second,true);
  assert.equal(opened.stats.pending[7],1);
  assert.equal(opened.civic.account.spent,184);
  const ready=b.step(5);
  assert.equal(ready.stats.ops[7],1);
  const clear=b.plan(10,11,13);
  assert.deepEqual(clear.civic.removals,[{road:0,k:1}]);
  assert.ok(clear.open[0]);
  assert.equal(clear.gold,ready.gold);
  b.send('withdraw',{remove:0});
  assert.equal(b.step(1).stats.ops[7],1);
  b.plan(10,11,13);
  const c=run(b.snapshot()),demolished=c.step(1);
  assert.equal(demolished.roads.length,0);
  assert.equal(demolished.stats.ops[7],0);
  assert.equal(demolished.stats.offline,1);
  assert.deepEqual(demolished.civic.account.removed,[1]);
  assert.equal(demolished.civic.account.spent,189);
});

test('保护历史街坊、城门、占用中的营位及已开工项目，腾退用地不被自动占回',()=>{
  const a=run({...initial,trained:140,target:140});
  assert.ok(!a.plan(10,6,14).save);
  assert.match(a.plan(10,15,9).msg,/复员/);
  a.send('building',{value:true});
  assert.match(a.send('plan',{k:10,ids:[345]}).msg,/地图/);
  a.plan(10,8,8);
  const clear=a.step(1);
  assert.equal(clear.grid[192],0);
  assert.deepEqual(clear.civic.kept,[192]);
  assert.ok(a.send('survey').rooms.includes(192));
  a.decree(3);
  const packed=a.step(20);
  assert.equal(JSON.parse(packed.save).grid[192],0);
  const taken=a.plot(2,[192]);
  assert.deepEqual(taken.civic.kept,[]);
});


test('未颁布的草案不改钱粮与时钟，五种方略的旬末推算与真实执行相符',()=>{
  const outcomes=[];
  for(const [i] of rules.aims.entries()){
    const a=run(),draft=law(i);
    const peek=a.send('forecast',{law:draft,seq:i});
    assert.equal(peek.seq,i);
    assert.deepEqual(a.snapshot(),initial);
    const signed=a.decree(i);
    assert.equal(signed.gold,a.init.gold);
    const first=a.step(10),r=first.civic.history[0];
    const {schedule,...changes}=peek.forecast;
    assert.deepEqual(schedule.map(item=>item.k),r.started);
    assert.deepEqual(changes,{cash:r.cash,stores:r.stores,people:r.people,
      sent:r.sent,troops:first.cities[8][0]-initial.cities[8].troops,days:10});
    balanced(r);
    const mid=a.step(4);
    const forecast=a.send('forecast',{law:draft}).forecast;
    assert.equal(forecast.days,6);
    const finish=a.step(6);
    assert.deepEqual([forecast.cash,forecast.stores,forecast.people],
      [finish.gold-mid.gold,finish.food-mid.food,finish.pop-mid.pop]);
    const s=a.step(20);
    assert.deepEqual(s.civic.history.map(b=>b.day),[40,30,20]);
    for(const h of s.civic.history){balanced(h);assert.ok(h.spent<=300)}
    outcomes.push(s);
  }
  const [regular,farm,trade,population,arms]=outcomes;
  assert.ok(farm.food>regular.food&&farm.stats.farmers>regular.stats.farmers);
  assert.ok(trade.civic.history[0].sales>regular.civic.history[0].sales);
  assert.ok(population.pop>regular.pop);
  assert.ok(arms.trained>regular.trained&&arms.civic.history[0].sent>=500);
  assert.ok(arms.food>=2*arms.stats.need);
});

test('互市只结算同令邻城的余缺，交割两边粮、金相抵，卖方留足三旬',()=>{
  const setup=()=>{
    const save=structuredClone(initial);
    save.food=200;
    save.districts[128].food=13000;
    return run(save);
  };
  const a=setup(),options={auto:false,works:0,draft:0};
  a.decree(2,options);
  assert.equal(a.step(10).civic.history[0].imports,0);
  a.send('switch',{id:128});a.decree(2,options);
  const seller=a.step(10),sold=seller.civic.history[0];
  const buyer=a.send('switch',{id:8}),bought=buyer.civic.history[0];
  assert.equal(sold.exports,600);
  assert.equal(bought.imports,sold.exports);
  assert.ok(seller.food>=seller.stats.need*3);
  assert.equal(sold.cash-sold.tax,60);
  assert.equal(bought.cash-bought.tax,-60);
  balanced(sold);balanced(bought);
  const {audit}=a.send('audit');
  assert.equal(audit.find(r=>r.id===8).settled.imports,600);
  assert.equal(audit.find(r=>r.id===128).settled.exports,600);
  const b=setup();
  b.decree(2,options);
  b.send('switch',{id:7});b.decree(2,options);b.step(10);
  assert.equal(b.send('switch',{id:8}).civic.history[0].imports,0);
});

test('饥荒时不再征兵，缺粮与迁出如实记账，复耕后恢复供给',()=>{
  const save=structuredClone(initial);
  save.food=0;
  save.grid=save.grid.map(k=>k===4?0:k);
  const a=run(save);
  a.decree(4,{works:0});
  const famine=a.step(10),r=famine.civic.history[0];
  assert.ok(r.departed>0&&r.shortage>0);
  assert.equal(r.trained,0);assert.equal(famine.stats.training,0);
  assert.ok(famine.pop<initial.pop);
  balanced(r);
  a.decree(1,{works:3});
  const recovery=a.step(60);
  assert.ok(recovery.stats.farmers>0&&recovery.food>0);
  assert.ok(recovery.stats.net>0);
  for(const item of recovery.civic.history)balanced(item);
});

test('保留本城与全境施行的范围，无效法令、旧直控与越权命令均不执行',()=>{
  const a=run();
  const old=run();
  old.send('levy',{delta:120});old.send('ship');
  assert.deepEqual(old.snapshot(),initial);
  old.send('building',{value:true});
  const legacy=old.send('construct',{k:7,a:land.point(9,12)});
  assert.deepEqual(legacy.civic.plots,[285]);
  assert.equal(legacy.gold,initial.gold);
  assert.equal(legacy.builds.length,0);
  const our=initial.cities.filter(c=>c.f===initial.player).map(c=>c.id);
  for(const invalid of [null,{},law(-1),law(5),law(1,{auto:1}),law(1,{draft:3}),law(2,{works:2.5})]){
    assert.ok(!a.send('decree',{law:invalid,scope:'realm'}).save);
    assert.deepEqual(a.snapshot(),initial);
  }
  a.decree(4);
  const local=a.snapshot();
  assert.ok(local.districts.every(d=>!d?.civic));
  a.send('levy',{delta:400});
  a.send('ship');
  assert.deepEqual(a.snapshot(),local);
  assert.ok(!a.decree(2,{},{scope:'unknown'}).save);
  assert.deepEqual(a.snapshot(),local);
  a.decree(3,{},{scope:'region'});
  const region=a.snapshot();
  for(const [i,d] of region.districts.entries())if(d)
    assert.equal(!!d.civic,our.includes(i)&&region.cities[i].region===region.cities[8].region);
  a.decree(2,{}, {scope:'realm'});
  const all=a.snapshot();
  all.districts.forEach((d,id)=>{
    if(d)assert.equal(d.civic?.law.aim,our.includes(id)?2:undefined);
  });
  const working=a.step(1);
  assert.ok(working.provinces.filter(p=>p.works).length>10);
  for(const [id,p] of working.provinces.entries()){
    if(!our.includes(id))assert.equal(p.works,0);
  }
  const enemy=a.send('switch',{id:0});
  assert.equal(enemy.cityId,8);
});

test('辖城总览只查己方，区分当日困境与已结账城池，核阅不改变任何进度',()=>{
  const save=structuredClone(initial);
  save.districts[128].food=0;
  const a=run(save);
  const own=save.cities.filter(c=>c.f===save.player).map(c=>c.id);
  const first=a.send('audit').audit;
  assert.deepEqual(first.map(r=>r.id),own);
  assert.equal(first.find(r=>r.id===128).status,'民粮已尽');
  assert.ok(first.every(r=>!r.settled&&!r.signed));
  a.plan(25,9,12);
  a.decree(0,{works:1,auto:false});
  const result=a.step(10);
  a.decree(0,{works:1,auto:false},{scope:'realm'});
  const before=a.snapshot(),audit=a.send('audit').audit;
  const seat=audit.find(r=>r.id===8);
  assert.equal(seat.settled.cash,result.civic.history[0].cash);
  assert.ok(seat.priority>0);
  assert.match(seat.status,/县署.*工费上限/);
  assert.ok(audit.every(r=>r.signed));
  assert.equal(audit.filter(r=>r.settled).length,1);
  assert.deepEqual(a.snapshot(),before);
  const b=run(before);
  b.step(10);a.step(10);
  assert.ok(a.send('audit').audit.every(r=>r.settled));
  assert.deepEqual(a.snapshot(),b.snapshot());
});

test('切城、远景、读档与逐日留在城中使用同一施工和人口账',()=>{
  const a=run(),b=run();
  for(const sim of [a,b]){
    sim.plan(1,11,11,11,14);sim.plan(7,10,13);
    sim.plot(3,[52,74,76]);
    sim.decree(2,{works:3});
  }
  a.step(4);
  const copy=run(a.snapshot());
  assert.deepEqual(copy.snapshot(),a.snapshot());
  copy.send('focus',{value:false});
  b.send('switch',{id:128});
  for(let day=0;day<26;day++)a.step(1);
  copy.step(26);b.step(30);
  b.send('switch',{id:8});
  const localOnly=save=>Object.fromEntries(['grid','roads','parcels','infill','civic','gold','food','silk','brocade',
    'pop','trained','builds','training','reserve','rebate'].map(key=>[key,save[key]]));
  assert.deepEqual(localOnly(b.snapshot()),localOnly(a.snapshot()));
  assert.deepEqual(localOnly(copy.snapshot()),localOnly(a.snapshot()));
});

test('推进到最近旬末立即停表，途中暂停或进入战斗会取消推进',()=>{
  const a=run();
  a.step(6);
  const fast=a.decree(0,{}, {review:true});
  assert.equal(fast.speed,48);assert.equal(fast.reviewDay,10);
  const report=a.step(90);
  assert.equal(report.day,10);assert.equal(report.hour,0);
  assert.equal(report.reviewReady,true);assert.equal(report.speed,0);
  assert.equal(a.send('review').reviewDay,20);
  const paused=a.send('speed',{value:0});
  assert.equal(paused.reviewDay,0);assert.equal(paused.reviewReady,false);
  const save=structuredClone(initial);
  save.armies=[{mid:1,f:1,from:0,to:7,n:4000,tid:0,hero:-1,start:0,startHour:0,due:1,morale:80,units:{}}];
  save.sequence=1;
  let last;
  const worker=chengduSimulation(result=>{if(!result.agents)last=result});
  worker.receive({type:'init',cities,links:G.neighbors,save:JSON.stringify(save)});
  worker.receive({type:'decree',law:law(2),review:true});
  worker.tick(performance.now()+2000);
  assert.ok(last.battle);
  assert.equal(last.reviewDay,0);assert.equal(last.reviewReady,false);
  assert.equal(last.speed,0);
});

test('城池易手即撤销旧令和未付规划，已拨工款的工程保留',()=>{
  const a=run();
  a.plan(7,9,12);
  a.plan(11,8,12);
  a.decree(0,{auto:false});
  a.step(1);
  const save=a.snapshot();
  save.cities[8].troops=100;
  save.armies=[{mid:1,f:1,from:0,to:8,n:10000,tid:0,hero:-1,start:1,due:2,morale:80,units:{}}];
  save.sequence=1;
  const b=run(save),lost=b.step(1);
  assert.equal(lost.cities[8][2],1);
  assert.equal(lost.civic,null);
  assert.equal(lost.grid[284],0);
  assert.equal(lost.grid[285],7);
  assert.equal(lost.builds.length,1);
  assert.equal(b.decree(2).msg,'仅可经营己方城池');
  assert.equal(b.step(5).stats.ops[7],1);
});


test('全年军输保留两旬民粮和入冬缺口，冬季逐日释放，不重复扣粮',()=>{
  const a=run();
  a.decree(4);
  const summer=a.step(170);
  assert.equal(summer.stats.winterReserve,0);
  const autumn=a.step(10);
  assert.ok(autumn.stats.winterReserve>0);
  assert.equal(autumn.stats.winterReserve,autumn.stats.winterDeficit*9);
  for(let n=0;n<18;n++){
    const end=a.step(10),r=end.civic.history[0];
    balanced(r);
    assert.equal(r.shortage,0);
    if(r.sent)assert.ok(end.food>=end.stats.shipmentHold);
    if(end.calendar.season===3)assert.equal(end.stats.winterReserve,
      Math.ceil(end.stats.winterDeficit*end.calendar.untilSeason/10));
    if(end.day===360)assert.equal(end.stats.winterReserve,0);
  }
});
