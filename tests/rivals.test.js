// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const book=require('../src/city/catalog.js').chengduCatalog();
const council=require('../src/city/governance.js').cityGovernance(book);
const cities=G.create().cities.map((c,i)=>{
  const p=G.atlas.places[i];
  return {...c,x:p.x,y:p.z,rank:p.rank,kind:p.kind};
});
function run(save,options={}){
  let last;
  const game=chengduSimulation(data=>{last=data});
  function send(type,data={}){
    last=undefined;game.receive({type,...data});return last;
  }
  const init=send('init',{cities,links:G.neighbors,seed:215,scenarioId:219,
    save:typeof save==='string'?save:JSON.stringify(save),...options});
  send('focus',{value:false});
  return {send,init,step:days=>send('step',{days}),read:()=>JSON.parse(send('save').manual),
    tick:now=>{last=undefined;game.tick(now);return last}};
}
const district=(v,i)=>i===v.cityId?v:v.districts[i];
const sum=(rows,read)=>rows.reduce((n,row)=>n+read(row),0);
const opening=run().step(10).save;

test('每个剧本的电脑势力各自颁令、付工费、真实落成，不代替玩家施政',()=>{
  for(const era of G.scenarios){
    const game=run(null,{scenarioId:era.id,player:1});
    const st=game.step(10),v=JSON.parse(st.save),aims=new Set();
    assert.equal(v.player,1);assert.equal(v.rivals[1],null);
    assert.equal(v.armies.length,0);
    const builds=new Set();
    for(const c of v.cities){
      const d=district(v,c.id),p=st.provinces[c.id];
      if(c.f===v.player){assert.equal(d.civic,undefined);continue}
      const {law,history,issuedBy}=d.civic,h=history[0];
      assert.equal(issuedBy,c.f);assert.deepEqual(council.validate(law),law);
      assert.equal(law.auto,true);assert.equal(p.aim,law.aim);aims.add(p.aim);
      assert.equal(h.cash,h.tax-h.spent-h.wages+(h.exports-h.imports)/10+h.other);
      assert.ok(h.spent<=500&&h.spent>=0&&d.gold>=council.floor);
      assert.equal(p.works,d.builds.length+(d.roads||[]).filter(r=>r.order&&r.due).length);
      if(p.project){
        assert.ok(p.next>0);
        assert.ok(d.builds.some(b=>d.grid[b.i]===p.project&&b.due===st.day+p.next)||
          d.roads?.some(r=>r.order&&r.k===p.project&&r.due===st.day+p.next));
      }
      if(h.spent&&h.started.length)builds.add(c.f);
      for(const k of h.done)assert.ok(k===1?d.roads.some(r=>!r.order):d.grid.includes(k));
    }
    assert.equal(builds.size,era.factions.length-1,String(era.id));
    assert.ok(aims.size>=4);
    for(const [f,r] of st.rivals.entries())if(r){
      const owned=v.cities.filter(c=>c.f===f);
      assert.equal(r.returns,owned.length);
      assert.equal(r.done,sum(owned,c=>district(v,c.id).civic.history[0].done.length));
      assert.equal(r.people,sum(owned,c=>district(v,c.id).civic.history[0].people));
    }
  }
});

test('缺粮时缓征、停新工，互市只从同势力邻城调剂，不能凭空得到钱粮',()=>{
  const v=run().read();
  const poor=v.districts[4];poor.gold=council.floor;poor.food=0;
  const game=run(v);
  const day6=JSON.parse(game.step(6).save),d=day6.districts[4];
  assert.deepEqual(d.civic.law,{aim:1,works:0,grain:1,draft:0,auto:true});
  assert.equal(d.gold,council.floor);assert.equal(d.builds.length,0);assert.equal(d.training.length,0);
  const end=JSON.parse(game.step(4).save);
  const h=end.districts[4].civic.history[0];
  assert.equal(h.spent,0);assert.ok(h.imports>0&&h.imports<=600);
  assert.equal(h.cash,h.tax-h.imports/10);
  assert.equal(h.stores,h.arrivals-h.rations-h.relief+h.imports);
  const sellers=end.cities.filter(c=>district(end,c.id).civic?.history[0].exports);
  assert.ok(sellers.every(c=>c.f===end.cities[4].f&&G.neighbors[4].includes(c.id)));
  assert.equal(sum(sellers,c=>end.districts[c.id].civic.history[0].exports),h.imports);
});

test('前线预警给玩家留下应对时间，足额援兵能劝退，议和会立刻撤令',()=>{
  const v=JSON.parse(opening),f=v.rivals.findIndex(r=>r?.goal?.enemy===v.player);
  const g=v.rivals[f].goal;
  assert.ok(g.ready-v.day>=10&&G.neighbors[g.from].includes(g.to));
  assert.ok(v.log.some(l=>l.type==='报'&&l.id===g.to));
  assert.equal(run(opening).init.save,opening);
  const raid=run(opening).step(g.ready-v.day);
  assert.ok(raid.threats.some(i=>raid.armies[i].f===f&&raid.armies[i].to===g.to));
  const defended=run(opening);
  const a=G.neighbors[g.to].map(i=>v.cities[i]).filter(c=>c.f===v.player).sort((a,b)=>b.troops-a.troops)[0];
  const help=defended.send('march',{from:a.id,to:g.to,n:a.troops-500}).armies[0];
  assert.ok(help.due<g.ready);
  const after=defended.step(g.ready+10-v.day);
  assert.equal(after.rivals[f].last,0);assert.equal(after.rivals[f].goal,null);
  assert.ok(after.log.some(l=>l.id===g.to&&l.msg.includes('暂缓进攻')));
  const peace=run(opening),p=peace.send('truce',{f});
  assert.equal(p.gold,v.gold-2200);assert.equal(p.rivals[f].goal,null);
  const until=peace.step(89);
  assert.ok(!until.armies.some(m=>m.f===f&&until.cities[m.to][2]===v.player));
  assert.notEqual(until.rivals[f].goal?.enemy,v.player);
});

test('出征与集结按出发地兵粮和路程结算，各有留守，玩家不能冒名发令',()=>{
  const game=run(opening);
  const before=JSON.parse(game.step(19).save);
  const cmd=before.rivals.find(r=>r?.goal).goal;
  const spoof=game.send('march',{...cmd,f:before.cities[cmd.from].f,n:1000});
  assert.equal(spoof.armies.length,0);assert.match(spoof.msg,/己方/);
  const st=game.step(1),v=JSON.parse(st.save);
  assert.ok(v.armies.some(m=>m.purpose==='rally'));
  assert.ok(v.armies.some(m=>m.purpose==='attack'&&v.cities[m.to].f!==v.player));
  for(const m of v.armies){
    const a=before.cities[m.from],b=v.cities[m.to],c=v.cities[m.from],p=st.provinces[m.from];
    assert.ok(G.neighbors[m.from].includes(m.to));
    assert.equal(a.f,m.f);assert.equal(m.n%100,0);assert.ok(c.troops>=500);
    const {cost,days}=book.march(a,b,m.n,{id:a.id,ops:{22:p.stable,24:p.depot}},m.tid);
    const daily=Math.floor(a.farm*(G.scenario(219).factions[a.f].grain?2.25:1.8)-a.troops*.012);
    const h=v.districts[m.from].civic.history[0];
    assert.equal(m.due-m.start,days);
    assert.equal(c.stock,Math.min(150000,Math.max(0,a.stock+daily))+h.sent-cost);
    if(m.purpose==='attack'){
      assert.equal(before.rivals[a.f].goal.to,b.id);
      assert.notEqual(b.f,a.f);assert.ok(v.rivals[a.f].rest>m.due);
    }else assert.equal(b.f,a.f);
  }
  const dry=JSON.parse(opening),g=dry.rivals.find(r=>r?.goal?.enemy===dry.player).goal;
  dry.cities[g.from].stock=0;
  const empty=run(dry).step(20);
  assert.ok(!empty.armies.some(m=>m.from===g.from&&m.to===g.to));
});

test('遭袭时优先派出能赶在攻方之前抵达的援军，失去目的地后不得擅自开战',()=>{
  const game=run(opening);
  const invader=game.send('march',{from:7,to:0,n:12000,tid:1}).armies[0];
  const st=game.step(1),m=st.armies.find(m=>m.purpose==='rescue'&&m.to===invader.to);
  assert.ok(m&&m.start===st.day&&m.due<invader.due);
  assert.ok(G.neighbors[m.from].includes(m.to));
  const v=JSON.parse(st.save);
  v.cities[m.to].f=v.player;v.cities[m.to].hero=-1;v.cities[m.to].taken=v.day;
  const lost=run(v);
  assert.equal(lost.init.threats.length,0);
  const ending=lost.step(m.due-st.day);
  assert.equal(ending.cities[m.to][2],v.player);
  assert.ok(ending.log.some(l=>l.id===m.to&&l.msg.includes('援兵撤回')));
});

test('易主后接管已付工费的工程，撤掉前任政令，不重复任官或补发军令',()=>{
  const game=run(opening);
  const order=game.send('march',{from:7,to:0,n:12000,tid:1}).armies[0];
  const before=game.step(order.due-11),v=JSON.parse(before.save);
  assert.ok(v.districts[0].civic.signed);
  const outcome=game.step(1),taken=JSON.parse(outcome.save);
  assert.equal(taken.cities[0].f,taken.player);assert.equal(taken.cities[0].taken,taken.day);
  assert.equal(taken.districts[0].civic,undefined);
  const paid=v.districts[0].builds.filter(b=>b.due>taken.day);
  assert.ok(paid.length>0);assert.deepEqual(taken.districts[0].builds,paid);
  assert.equal(run(outcome.save).init.save,outcome.save);
  const continued=game.step(27),fresh=JSON.parse(continued.save);
  assert.equal(fresh.districts[0].civic,undefined);
  const posts=fresh.cities.filter(c=>c.hero>=0);
  assert.equal(new Set(posts.map(c=>c.hero)).size,posts.length);
  assert.ok(posts.some(c=>c.f!==fresh.player&&c.appointed));
  assert.ok(posts.every(c=>fresh.loyalty[c.hero]===c.f));
  assert.equal(run(before.save).step(28).save,continued.save);
});

test('自然出征抵达时玩家可布阵，同日结训者入列一次；读档后撤退不吞并守军',()=>{
  const game=run(opening),ready=game.step(20);
  const attacker=ready.armies[ready.threats[0]],id=attacker.to;
  const eve=JSON.parse(game.step(attacker.due-ready.day-1).save);
  const troops=eve.cities[id].troops;
  // Exercise a simultaneous graduation on an actual AI attack route.
  eve.districts[id].training=[{n:20,due:attacker.due}];
  const play=run(eve);
  play.send('speed',{value:1});
  let field;
  const t=performance.now();
  for(let i=1;i<=24&&!field?.battle;i++)field=play.tick(t+i*2000);
  assert.equal(field.battle.playerSide,'d');assert.equal(field.battle.phase,'deployment');
  assert.equal(field.battle.attacker.mid,attacker.mid);
  assert.equal(field.hour,0);assert.equal(field.day,attacker.due);
  assert.equal(field.battle.defender.n,troops+20);
  assert.equal(field.cities[id][0],field.battle.defender.n);
  const second=run(field.save);
  const finish=g=>g.send('battle',{command:'retreat'});
  const result=finish(play),copy=finish(second);
  assert.equal(copy.save,result.save);
  assert.equal(result.cities[id][2],attacker.f);
  assert.equal(result.cities[id][0],attacker.n);
  assert.equal(result.provinces[id].trained,0);
  assert.equal(result.provinces[id].aim,null);
  assert.notEqual(second.step(1).provinces[id].aim,null);
});

test('纵深守军逐段增防，实际调动出发城驻军，恢复存档后冷暖城的冬储与军籍一致',()=>{
  const game=run(opening),st=game.step(35),v=JSON.parse(st.save);
  const guards=st.armies.filter(m=>m.purpose==='guard');
  const border=c=>G.neighbors[c.id].some(i=>v.cities[i].f!==c.f);
  assert.ok(guards.some(m=>border(v.cities[m.to])));
  for(const m of guards){
    assert.equal(m.f,v.cities[m.to].f);assert.ok(!border(v.cities[m.from]));
    assert.ok(G.neighbors[m.from].includes(m.to));assert.ok(v.cities[m.from].troops>=500);
  }
  const restored=run(st.save);
  assert.equal(restored.init.save,st.save);
  const throughWinter=game.step(280);
  assert.equal(throughWinter.save,restored.step(280).save);
  assert.equal(throughWinter.calendar.season,3);
  const ai=throughWinter.provinces.filter((p,i)=>throughWinter.cities[i][2]!==st.player);
  assert.ok(ai.some(p=>p.aim===2&&p.food>p.pop*5&&p.draft>0));
  assert.ok(ai.some(p=>p.aim===4&&p.trained>0&&p.depot>0));
  assert.ok(ai.some(p=>p.aim===1&&p.net>=0));
  assert.ok(ai.every(p=>p.food>0));
});

test('从容难度延后首次进攻，劲敌不靠额外兵粮，旧档和已失效军令可安全恢复',()=>{
  const easy=run(null,{difficulty:0}),hard=run(null,{difficulty:2});
  assert.deepEqual(easy.init.cities,hard.init.cities);
  assert.deepEqual(easy.init.provinces,hard.init.provinces);
  const preparations=easy.step(30);
  assert.ok(preparations.armies.every(m=>m.purpose==='rally'&&preparations.cities[m.to][2]===m.f));
  assert.ok(easy.step(10).armies.some(m=>m.purpose==='attack'));
  assert.ok(hard.step(30).armies.some(m=>m.purpose==='attack'));
  const legacy=run().read();
  delete legacy.rivals;
  const migrated=run(legacy).step(10);
  assert.ok(migrated.rivals.some(r=>r?.goal));
  const bad=JSON.parse(opening);
  const f=bad.rivals.findIndex(r=>r?.goal?.enemy===bad.player);
  bad.rivals[f].goal.to=-30;
  bad.rivals[f].rest=Number.MAX_SAFE_INTEGER;
  const repaired=run(bad);
  assert.equal(repaired.init.rivals[f].goal,null);
  assert.equal(repaired.init.rivals[f].rest,0);
  assert.ok(repaired.step(10).rivals[f].goal);
});

test('按时钟保存时保留非当前城的全境政令、调兵和旬末变化，内容与手动存档相同',()=>{
  const game=run(opening);
  const law=council.template(2);
  game.send('decree',{law,scope:'realm'});
  const order=game.send('march',{from:133,to:160,n:6000});
  assert.equal(order.armies.length,1);
  game.send('speed',{value:8});
  const start=performance.now();
  let checked=0;
  for(let i=1;i<=51;i++){
    const data=game.tick(start+2000*i);
    if(!data.timeOnly)continue;
    if(checked++%5)continue;
    const auto=JSON.parse(data.save);
    assert.equal(auto.districts[133].civic.law.aim,2);
    assert.equal(auto.districts[218].civic.issuedBy,auto.cities[218].f);
    assert.equal(data.save,game.send('save').manual);
  }
  assert.ok(checked>=25);
  assert.equal(game.read().cities[160].f,0);
});

test('防守援军若晚于交战时刻到达，攻击方仍按届时的守军评估',()=>{
  const game=run(opening),v=game.read();
  const f=v.rivals.findIndex(r=>r?.goal?.enemy===v.player);
  const g=v.rivals[f].goal,raid=run(opening).step(g.ready-v.day);
  const battle=raid.armies.find(m=>m.from===g.from&&m.to===g.to);
  const delayed=JSON.parse(game.send('march',{from:133,to:g.to,n:6000}).save);
  // Two otherwise identical columns approach the city a few hours apart.
  const grant=delayed.armies[0];
  grant.due=battle.due;
  assert.equal(grant.startHour,8);assert.equal(battle.startHour,0);
  const late=run(delayed).step(g.ready-v.day);
  assert.ok(late.armies.some(m=>m.from===g.from&&m.to===g.to));
  grant.due--;
  const early=run(delayed).step(g.ready-v.day);
  assert.ok(!early.armies.some(m=>m.from===g.from&&m.to===g.to));
});
