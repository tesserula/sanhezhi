// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const {liveBattle}=require('../src/battle/simulation.js');
const {battleDuel}=require('../src/battle/duel.js');
const {battleRules}=require('../src/battle/rules.js');
const {duelPractice}=require('../src/battle/duel-roster.js');
const {duelReplay,duelMoment}=require('../src/battle/duel-replay.js');
const duel=battleDuel(),combat=battleRules();
function battle(player=0,saved,seed=372){
  const world=saved?JSON.parse(saved):{player,seed,sequence:0};
  let result;
  const engine=liveBattle(world,G.officers,G.factions,(_,r)=>result=r);
  if(saved)engine.restore();
  else engine.begin({f:0,from:7,to:0,mid:1,n:8000,hero:5,tid:0,morale:82,units:{}},
    {...G.create().cities[0],troops:9000});
  const b=engine.current;
  const send=(command,value,round=b.duel?.round)=>engine.command({command,value,round});
  function enter(){assert.ok(send('duel'));assert.ok(send('duelAccept'));return b.duel}
  return {b,send,enter,engine,save:()=>JSON.stringify(world),world,get result(){return result}};
}
test('邀战须双方亲骑在场，拒绝不影响战斗、随机数或自动结算',()=>{
  const g=battle(),original=g.save();
  assert.ok(g.send('duel'));
  assert.equal(g.b.duel.a.name,'张飞');
  assert.equal(g.b.duel.d.name,'张郃');
  assert.equal(g.send('auto'),false);
  assert.equal(g.send('start'),false);
  assert.equal(g.send('duelMove',0),false);
  assert.equal(g.engine.tick(20),false);
  assert.ok(g.send('duelDecline'));
  assert.equal(g.save(),original);
  const other=battle();
  g.send('auto');other.send('auto');
  assert.deepEqual(g.result,other.result);
  const x=battle();x.b.groups[3].state='rout';x.engine.restore();
  assert.equal(x.send('duel'),false);
});
test('敌方武将在亲骑接近后只邀战一次，忽略和拒战都不会打断行军',()=>{
  const g=battle();
  g.send('start');g.engine.tick(.04);
  assert.equal(g.b.challenge,undefined);
  const a=g.b.groups[3],z=g.b.groups[7];
  z.x=a.x+15;z.y=a.y;g.b.think=0;
  const seed=g.world.seed;
  g.engine.tick(.04);
  assert.equal(g.b.challenge,'open');
  assert.equal(g.b.duel,undefined);
  const original=g.b.elapsed;g.engine.tick(.12);assert.ok(g.b.elapsed>original);
  const army=structuredClone(g.b.groups);
  g.send('duel');g.send('duelDecline');
  assert.equal(g.world.seed,seed);assert.deepEqual(g.b.groups,army);
  g.b.think=0;g.engine.tick(.04);
  assert.equal(g.b.challenge,'declined');
  assert.equal(g.b.log.filter(line=>line.includes('叫战')).length,1);
  assert.ok(g.send('duel'));
});
test('单挑时两军和战法冷却静止，暂停、跨帧和临阵读档不会重复扣气力、伤害或奖惩',()=>{
  for(const player of [0,1]){
    const g=battle(player);
    g.send('start');g.send('tactic');g.send('speed',4);g.engine.tick(.25);
    const initial=structuredClone(g.b.groups),time=g.b.elapsed,seed=g.world.seed;
    const d=g.enter();
    assert.equal(d.player,player?'d':'a');
    assert.ok(g.send('duelMove',0));
    assert.equal(d[d.player].energy,1);
    for(const cmd of ['tactic','retreat','duelMove','duelYield','duelLeave','duelDecline','speed','auto']){
      assert.equal(g.send(cmd,1),false);
    }
    g.engine.tick(.98);assert.equal(d.time,.98);
    g.send('duelPause',true);
    assert.equal(g.send('duelFocus'),false);assert.equal(g.engine.tick(10),false);
    const h=battle(player,g.save());
    for(const x of [g,h]){
      assert.ok(x.send('duelPause',false));
      assert.ok(x.send('duelFocus'));assert.equal(x.send('duelFocus'),false);
      x.engine.tick(.7);
      assert.equal(x.b.duel.history.length,1);
      assert.equal(x.b.duel.history[0].focus,'hit');
      assert.deepEqual(x.b.groups,initial);
    }
    const y=battle(player,h.save());
    for(const x of [g,h,y]){
      x.engine.tick(4);
      assert.equal(x.b.duel.history.length,1);
      assert.equal(x.b.duel.round,2);
      assert.equal(x.send('duelMove',1,1),false);
      assert.equal(x.b.elapsed,time);assert.equal(x.b.speed,4);assert.equal(x.world.seed,seed);
      assert.ok(x.send('duelYield'));assert.equal(x.send('duelYield'),false);
      assert.equal(x.b.duel.winner,player?'a':'d');
      x.b.groups.forEach((u,i)=>{
        assert.equal(u.count,initial[i].count);
        assert.equal(u.morale,initial[i].morale+(u.side===d.player?-duel.morale:duel.morale));
      });
      assert.ok(x.send('duelLeave'));
      assert.equal(x.send('duel'),false);
      assert.ok(x.engine.tick(.1));assert.ok(x.b.elapsed>time);
    }
    assert.deepEqual(h.b,g.b);assert.deepEqual(y.b,g.b);
  }
});
test('三招相克，同招交锋，发力时机和气力约束均改变结果',()=>{
  for(const [i,m] of duel.moves.entries()){
    for(const focus of [null,.2,1]){
      const g=battle(),d=g.enter();
      d.turn.choice=m.beats;
      assert.ok(g.send('duelMove',i));
      if(focus){g.engine.tick(focus);g.send('duelFocus')}
      g.engine.tick(3);
      assert.equal(d.history[0].winner,'a');
      assert.equal(d.history[0].focus,focus===null?'none':focus===1?'hit':'miss');
      assert.equal(d.a.spirit,100);assert.ok(d.d.spirit<100);
      assert.equal(d.a.energy,Math.min(4,3+m.energy+(focus===1?1:0)));
      if(i===0&&focus!==1)assert.equal(g.send('duelMove',0),false);
      const snap=g.save();
      for(const v of [3,-1,undefined,NaN,null,'0'])assert.equal(g.send('duelMove',v),false);
      assert.equal(g.save(),snap);
    }
  }
});
test('五合胜负回写可战各队与自动胜算，不改变在册人数、不复活溃兵',()=>{
  const g=battle();
  g.b.groups[5].state='rout';g.b.groups[5].order='rout';
  const start=structuredClone(g.b.groups),d=g.enter();
  const before=combat.field(g.b,G.officers,G.factions);
  for(let i=0;i<duel.maxRounds;i++){
    d.turn.choice=i%2?1:0;
    assert.ok(g.send('duelMove',i===0?1:d.turn.choice));
    g.engine.tick(1);g.send('duelFocus');g.engine.tick(2);
    if(d.stage==='verdict')break;
  }
  assert.equal(d.winner,'a');
  assert.equal(d.history.length,5);
  const after=combat.field(g.b,G.officers,G.factions);
  assert.equal(d.before,before.chance);assert.equal(d.after,after.chance);
  assert.ok(after.attack>before.attack&&after.defense<before.defense);
  g.b.groups.forEach((u,i)=>{
    assert.equal(u.count,start[i].count);
    assert.equal(u.morale,start[i].morale+(i===5?0:u.side==='a'?duel.morale:-duel.morale));
  });
  const restored=battle(0,g.save());restored.send('duelLeave');restored.send('auto');
  assert.deepEqual(restored.result,combat.resolve(after,g.b.seed,8000,9000));
  assert.equal(g.b.log.filter(m=>m.includes('击败')).length,1);
});
test('天水势均力敌的两军不会仅因一次单挑就变成必胜或必败',()=>{
  for(const player of [0,1]){
    const engine=liveBattle({seed:372,player,sequence:0},G.officers,G.factions);
    const b=engine.begin({from:7,to:0,f:0,n:8200,hero:5,morale:80,units:{},tid:0},
      {...G.create().cities[0],troops:8600});
    engine.command({command:'duel'});engine.command({command:'duelAccept'});
    engine.command({command:'duelYield',round:1});
    const {before,after}=b.duel;
    assert.ok(before>=45&&before<=55);
    assert.ok(before-after>=15&&before-after<=30);
    assert.ok(after>=15&&after<=40);
  }
});
test('不动用绝技，架枪相持五合不损战意，双方平手不影响部署或胜算',()=>{
  const g=battle(1),before=structuredClone(g.b.groups),d=g.enter();
  for(let i=0;i<5;i++){
    d.turn.choice=1;d.turn.enemyArt=false;
    assert.ok(g.send('duelMove',1));
    g.engine.tick(duel.windowFor(1).open);
    assert.ok(g.send('duelFocus'));
    g.engine.tick(3);
  }
  assert.equal(d.winner,'draw');assert.equal(d.a.spirit,100);assert.equal(d.d.spirit,100);
  assert.deepEqual(g.b.groups,before);
  assert.equal(d.before,100-combat.field(g.b,G.officers,G.factions).chance);
  assert.match(d.report,/不分胜负/);
  g.send('duelLeave');assert.ok(g.send('start'));
  assert.equal(g.b.phase,'battle');
});
test('双方发力对称地回气并增伤或减伤，士气在零和一百之间截断',()=>{
  const g=battle(1),d=g.enter();
  d.turn.choice=0;d.turn.rival=true;
  g.send('duelMove',2);
  g.engine.tick(duel.windowFor(2).close);g.send('duelFocus');
  g.engine.tick(.5);
  assert.equal(d.a.energy,2);assert.equal(d.d.energy,3);
  assert.equal(d.history[0].lost.d,duel.damage(d,'a',0)+3-4);
  g.engine.tick(2);
  const [a,z]=[g.b.groups[0],g.b.groups[4]];
  a.morale=98;z.morale=2;
  g.send('duelYield');
  assert.equal(a.morale,100);assert.equal(z.morale,0);assert.equal(z.state,'shaken');
  assert.equal(d.after,100-combat.field(g.b,G.officers,G.factions).chance);
});
test('全名册与无名校尉都能完成单挑，守方和攻方都受气力约束',()=>{
  const roster=[...G.officers,combat.deputy].map(c=>({...c,hero:c.id??-1,present:true}));
  for(const [i,officer] of roster.entries()){
    const b={id:'field-'+i,seed:i*739,groups:[],playerSide:i%2?'a':'d',
      commanders:{a:officer,d:roster[(i+1)%roster.length]}};
    const order=(command,value)=>duel.command(b,{command,value,round:b.duel?.round});
    order('duel');order('duelAccept');
    const d=b.duel,us=d[d.player],enemy=d[d.player==='a'?'d':'a'];
    for(const f of [us,enemy]){
      assert.ok(Number.isInteger(f.skill)&&f.skill>=0&&f.skill<=100,f.name);
      assert.ok(duel.moves[f.specialty]);
    }
    for(let round=1;round<=duel.maxRounds&&d.stage==='ready';round++){
      assert.equal(d.round,round);
      assert.ok(duel.can(enemy,d.turn.choice,d.turn.enemyArt));
      assert.ok(duel.can(enemy,d.turn.hint,d.turn.enemyArt));
      assert.equal(d.turn.odds[d.turn.hint],d.turn.confidence);
      assert.equal(d.turn.odds.reduce((n,x)=>n+x),100);
      assert.ok(d.turn.odds[d.turn.choice]>0);
      for(const [i,chance] of d.turn.odds.entries()){
        if(!duel.can(enemy,i,d.turn.enemyArt))assert.equal(chance,0);
      }
      if(!enemy.energy&&!(d.turn.enemyArt&&duel.style(enemy)==='shift'))assert.equal(d.turn.confidence,100);
      const move=duel.can(us,us.specialty)&&us.energy<duel.capacity?us.specialty:0;
      assert.ok(order('duelMove',duel.can(us,move)?move:1));
      duel.tick(b,duel.timing.end);
      for(const f of [us,enemy]){
        assert.ok(f.energy>=0&&f.energy<=duel.capacity);
        assert.ok(Number.isInteger(f.spirit)&&f.spirit>=0&&f.spirit<=100);
      }
    }
    assert.equal(d.stage,'verdict');
    assert.equal(d.winner,d.a.spirit===d.d.spirit?'draw':d.a.spirit>d.d.spirit?'a':'d');
  }
});
test('相同种子可重演，常规难度观察起手优于连续虚晃，敌手难度改变应对',()=>{
  const chief=i=>({...G.officers[i],hero:i,present:true});
  function bout(i,read,level=1){
    const game=battleDuel(null,null,level);
    const b={id:'battle-'+i,seed:Math.imul(i,1664525)+1013904223,playerSide:'a',
      commanders:{a:chief(5),d:chief(160)},groups:[]};
    const send=(command,value)=>game.command(b,{command,value,round:b.duel?.round});
    send('duel');send('duelAccept');
    const d=b.duel;
    while(d.stage==='ready'){
      const found=game.moves.findIndex((m,j)=>m.beats===d.turn.hint&&game.can(d.a,j));
      assert.ok(send('duelMove',read?(found<0?1:found):2));
      game.tick(b,1);send('duelFocus');game.tick(b,2);
    }
    return d;
  }
  assert.deepEqual(bout(55,true),bout(55,true));
  let adaptive=0,repeating=0,easy=0,hard=0;
  for(let i=1;i<=512;i++){
    adaptive+=+(bout(i,true).winner==='a');
    repeating+=+(bout(i,false).winner==='a');
    easy+=+(bout(i,true,0).winner==='a');
    hard+=+(bout(i,true,2).winner==='a');
  }
  assert.ok(adaptive>repeating+50);
  assert.ok(easy>adaptive&&adaptive>hard);
});

function nextPass(g){
  const d=g.enter();
  d.turn.choice=1;
  assert.ok(g.send('duelMove',1));
  g.engine.tick(3);
  assert.equal(d.round,2);
  return d;
}
test('绝技可蓄可收，第二合起出手才扣除一次，存取档不重置双方绝技',()=>{
  for(const player of [0,1]){
    const g=battle(player),d=g.enter();
    assert.equal(g.send('duelArm',true),false);
    d.turn.choice=1;g.send('duelMove',1);g.engine.tick(3);
    const f=d[d.player],enemy=d[player?'a':'d'];
    const {choice,hint,enemyArt}=d.turn;
    assert.ok(g.send('duelArm',true));assert.ok(g.send('duelArm',false));
    assert.equal(f.spent,undefined);assert.equal(d.turn.choice,choice);
    assert.equal(d.turn.hint,hint);assert.equal(d.turn.enemyArt,enemyArt);
    assert.equal(g.send('duelArm',true,1),false);
    assert.equal(g.send('duelArm','true'),false);
    assert.ok(g.send('duelArm',true));
    d.turn.enemyArt=true;
    assert.equal(g.send('duelMove',7),false);assert.equal(f.spent,undefined);
    const loaded=battle(player,g.save());
    for(const x of [g,loaded]){
      const t=x.b.duel;
      assert.equal(t.turn.armed,true);assert.ok(x.send('duelMove',0));
      assert.equal(x.send('duelArm',false),false);
      x.engine.tick(.9);x.send('duelFocus');x.engine.tick(2);
      assert.equal(t.history[1].played.a,'roar');
      assert.equal(t.history[1].played.d,'shift');
      assert.equal(x.send('duelArm',true),false);
      assert.equal(t.turn.enemyArt,false);
    }
    assert.equal(f.spent,2);assert.equal(enemy.spent,2);
    assert.deepEqual(loaded.b,g.b);
    const resumed=battle(player,g.save());
    assert.equal(resumed.send('duelArm',true),false);
  }
});

test('断喝、拖刀、回马枪、无双、追风和巧变各有使用时机，敌我结算对称',()=>{
  for(const player of [0,1]){
    const p=player?'d':'a',e=player?'a':'d';
    function pass(name,move,choice,focus=false,use=true,foe=null){
      const g=battle(player),d=nextPass(g);
      d[p].name=name;
      if(foe)d[e].name=foe;
      d.turn.choice=choice;d.turn.enemyArt=!!foe;d.turn.rival=d.turn.precise=false;
      if(use)assert.ok(g.send('duelArm',true));
      assert.ok(g.send('duelMove',move));
      if(focus){g.engine.tick(duel.windowFor(move).beat);g.send('duelFocus')}
      g.engine.tick(3);
      const h=d.history[1];
      return {self:h.lost[p],other:h.lost[e],energy:d[e].energy,us:d[p].energy};
    }
    const guard=pass('张飞',1,1);
    assert.equal(guard.other,7);assert.equal(guard.energy,3);
    assert.equal(pass('张飞',0,1).other,0);
    const trade=pass('关羽',2,2);
    assert.equal(trade.self,0);assert.equal(trade.other,pass('关羽',2,2,false,false).other+12);
    const counter=pass('赵云',0,1);
    assert.equal(counter.self,pass('赵云',0,1,false,false).self-12);
    assert.equal(counter.other,8);
    assert.equal(pass('吕布',0,2).other,pass('吕布',0,2,false,false).other+14);
    assert.equal(pass('吕布',0,1).self,pass('吕布',0,1,false,false).self+5);
    assert.equal(pass('马超',0,2,true).other,pass('马超',0,2,true,false).other+10);
    assert.equal(pass('马超',0,1,true).self,pass('马超',0,1,true,false).self-9);
    assert.equal(pass('马超',0,2).other,pass('马超',0,2,false,false).other);
    assert.equal(pass('张郃',0,2).us,4);
    assert.equal(pass('张郃',0,2).other,pass('张郃',0,2,false,false).other+7);
    const both=pass('关羽',0,0,false,true,'关羽');
    assert.equal(both.self+both.other,0);
    const simultaneous=pass('赵云',0,1,false,true,'吕布');
    assert.equal(simultaneous.self,counter.self+14);
    assert.equal(simultaneous.other,8);
  }
});
test('双方按上合发力开放一招，反刺补刀、佯退破气、卸力减伤，错过即收势',()=>{
  for(const player of [0,1]){
    const p=player?'d':'a',e=player?'a':'d';
    for(const [move,{from}] of duel.links.entries()){
      function pass(focus,asEnemy=false){
        const g=battle(player),d=g.enter();
        d.turn.choice=from;d.turn.rival=asEnemy&&focus;
        assert.ok(g.send('duelMove',from));
        if(focus&&!asEnemy){
          g.engine.tick(duel.windowFor(from).beat);
          assert.ok(g.send('duelFocus'));
        }
        g.engine.tick(3);
        const side=asEnemy?e:p,foe=asEnemy?p:e;
        assert.equal(d.turn.links[side],focus?move:undefined);
        assert.equal(d.turn.links[foe],undefined);
        const other=move===1?2:duel.moves[move].beats;
        d.turn.choice=asEnemy?move:other;
        d.turn.rival=d.turn.precise=d.turn.enemyArt=false;
        assert.ok(g.send('duelMove',asEnemy?other:move));
        g.engine.tick(3);
        assert.deepEqual(d.turn.links,{});
        const h=d.history[1];
        return {loss:h.lost[side],dealt:h.lost[foe],drain:h.drain[foe],reply:h.reply?.kind};
      }
      for(const cpu of [false,true]){
        const linked=pass(true,cpu),plain=pass(false,cpu);
        assert.equal(linked.dealt-plain.dealt,move===0?6:0);
        assert.equal(linked.reply,move===0?'counter':undefined);
        assert.equal(plain.loss-linked.loss,move===1?6:0);
        assert.equal(linked.drain-plain.drain,move===2?1:0);
      }
    }
  }
});

test('回马枪、拖刀与追风分两击，停顿、读档与跳帧都只在第二次交锋扣一次战意',()=>{
  for(const player of [0,1])for(const [name,move,choice,kind,amount] of [
    ['赵云',0,1,'return',8],['关羽',2,2,'blade',12],['马超',0,2,'gallop',10]
  ]){
    const g=battle(player),d=nextPass(g),p=d.player,e=p==='a'?'d':'a';
    d[p].name=name;d.turn.choice=choice;
    d.turn.enemyArt=d.turn.rival=d.turn.precise=false;
    g.send('duelArm',true);g.send('duelMove',move);
    const beat=duel.windowFor(move).beat;
    g.engine.tick(beat);g.send('duelFocus');
    const jump=battle(player,g.save());
    g.engine.tick(1.55-beat);
    const h=d.history[1],first=d[e].spirit;
    assert.deepEqual(h.reply,{by:p,kind,amount,landed:false});
    assert.equal(h.lost[e],100-first);
    assert.ok(g.send('duelPause',true));
    const load=battle(player,g.save());
    for(const x of [g,load]){
      const f=x.b.duel[e],row=x.b.duel.history[1];
      assert.equal(x.engine.tick(2),false);
      x.send('duelPause',false);
      x.engine.tick(duel.timing.reply-1.551);
      assert.equal(f.spirit,first);
      x.engine.tick(.002);
      assert.equal(f.spirit,first-amount);
      assert.ok(row.reply.landed);
      x.engine.tick(.05);assert.equal(f.spirit,first-amount);
      x.engine.tick(3);
    }
    jump.engine.tick(3);
    assert.deepEqual(g.b.duel,load.b.duel);
    assert.deepEqual(g.b.duel,jump.b.duel);
    g.send('duelYield');
    const film=duelReplay(d,duel);
    for(const t of [2.27,1.45,2.01,2.009]){
      film.seek(2,t);
      const landed=t>=duel.timing.reply;
      assert.equal(film.current[e].spirit,first-(landed?amount:0));
      assert.equal(film.current.history[1].reply.landed,landed);
    }
    assert.ok(d.history[1].reply.landed);
  }
});

test('反刺叠加追风，遇回马枪先受追击再反击，战意归零不能还手',()=>{
  for(const player of [0,1]){
    function collide(rival,spirit){
      const g=battle(player),d=g.enter(),p=d.player,e=p==='a'?'d':'a';
      d[p].name='马超';d[e].name='赵云';
      d.turn.choice=1;
      g.send('duelMove',1);g.engine.tick(duel.moves[1].beat);
      g.send('duelFocus');g.engine.tick(3);
      assert.equal(d.turn.links[p],0);
      d[e].spirit=spirit;
      Object.assign(d.turn,{choice:2,rival:false,precise:false,enemyArt:rival});
      g.send('duelArm',true);g.send('duelMove',0);
      g.engine.tick(duel.moves[0].beat);g.send('duelFocus');
      g.engine.tick(1.5-duel.moves[0].beat);
      const h=d.history[1],first=h.lost[e];
      assert.equal(h.lost[p],0);
      g.engine.tick(3);
      return {h,first,p,e,d};
    }
    const {p,e,h,first}=collide(false,100);
    assert.deepEqual(h.reply,{by:p,kind:'gallop',amount:16,landed:true});
    assert.equal(h.lost[e],first+16);
    const parry=collide(true,100);
    assert.equal(parry.first,first+16-12);
    assert.deepEqual(parry.h.reply,{by:e,kind:'return',amount:8,landed:true});
    assert.equal(parry.h.lost[p],8);
    const knockout=collide(true,parry.first);
    assert.equal(knockout.h.reply,undefined);
    assert.equal(knockout.h.lost[p],0);
    assert.equal(knockout.d.winner,p);
    const close=collide(false,first+2);
    assert.equal(close.h.reply.amount,2);
    assert.equal(close.d[e].spirit,0);
  }
});

test('佯退与断喝各破一气，同时战意耗尽的互刺打平',()=>{
  for(const player of [0,1]){
    const g=battle(player),d=g.enter(),p=d.player,e=p==='a'?'d':'a';
    d[p].name='张飞';d.turn.choice=0;g.send('duelMove',0);
    g.engine.tick(.88);g.send('duelFocus');g.engine.tick(3);
    Object.assign(d.turn,{choice:1,enemyArt:false,rival:false,precise:false});
    assert.equal(d.turn.links[p],2);
    g.send('duelArm',true);g.send('duelMove',2);
    const charged=d[e].energy;
    g.engine.tick(3);
    assert.equal(d.history[1].drain[e],2);
    assert.equal(d[e].energy,charged-2);
    const other=battle(player),duo=other.enter();
    duo.a.spirit=duo.d.spirit=1;
    duo.turn.choice=0;
    other.send('duelMove',0);other.engine.tick(3);
    assert.deepEqual(duo.history[0].lost,{a:1,d:1});
    assert.equal(duo.winner,'draw');
    assert.equal(duo.after,undefined);
  }
});

test('拆招试演只有当前合，气力不足不能试演，返回实战保留原战报与镜头',()=>{
  const g=battle(1),d=g.enter();
  g.send('duelMove',0);g.engine.tick(3);d.turn.choice=1;
  g.send('duelMove',1);g.engine.tick(3);g.send('duelYield');
  const saved=g.save(),film=duelReplay(d,duel);
  film.seek(2,.94);film.camera();film.speed();
  film.inspect(.225,.075,.94,.1,.2);
  const before=JSON.stringify(film.current);
  assert.equal(film.study(false,1).rehearse(0),null);
  const alt=film.study(true,2),take=alt.rehearse(0);
  assert.ok(take.rehearsal);
  assert.equal(take.current.rate,film.current.rate);
  assert.equal(take.current.angle,1);
  assert.deepEqual(take.current.lens,film.current.lens);
  const revision=take.current.revision;
  take.inspect(-.2,0,1.2);
  assert.notDeepEqual(take.current.lens,film.current.lens);
  take.center();
  assert.equal(take.current.lens,undefined);
  assert.equal(take.current.revision,revision);
  assert.equal(take.current.round,2);assert.equal(take.current.turn.move,0);
  assert.equal(take.current.turn.at,duel.moves[0].beat);
  assert.equal(take.current.turn.choice,1);
  assert.equal(take.seek(1),false);
  take.advance(10);
  assert.ok(take.ended);
  assert.equal(take.current[d.player].energy,alt.options[0].energy);
  assert.equal(take.current[d.player].spirit,alt.us.spirit-alt.options[0].own);
  take.toggle();
  assert.equal(take.current.round,2);assert.equal(take.current.time,0);
  assert.equal(JSON.stringify(film.current),before);
  assert.equal(g.save(),saved);
});

test('巧变耗尽气力后仍能抢攻，撤回绝技后恢复限制',()=>{
  const g=battle(1),d=nextPass(g);d.d.energy=0;
  assert.equal(g.send('duelMove',0),false);
  g.send('duelArm',true);g.send('duelArm',false);
  assert.equal(g.send('duelMove',2),false);
  g.send('duelArm',true);assert.ok(g.send('duelMove',0));
  assert.equal(d.d.energy,0);assert.equal(d.d.spent,2);
});
test('发力随招式改变节奏，只采信本合附近的读数，精准命中多破两点',()=>{
  function strike(i,t,at){
    const g=battle(),d=g.enter();
    d.turn.choice=duel.moves[i].beats;d.turn.rival=d.turn.precise=false;
    g.send('duelMove',i);g.engine.tick(t);
    assert.ok(g.engine.command({command:'duelFocus',round:1,at}));
    g.engine.tick(2);
    return d.history[0];
  }
  for(const i of [0,1,2]){
    const {open,beat,close}=duel.windowFor(i);
    assert.ok(open<beat&&beat<close&&close<duel.timing.impact);
    const gold=strike(i,open),perfect=strike(i,beat);
    assert.equal(gold.focus,'hit');assert.equal(gold.perfect,false);
    assert.equal(perfect.perfect,true);assert.equal(perfect.lost.d,gold.lost.d+2);
    assert.equal(strike(i,close).focus,'hit');
    assert.equal(strike(i,open-.01).focus,'miss');
    assert.equal(strike(i,close+.01).focus,'miss');
    assert.equal(strike(i,beat-.12,beat-.05).perfect,true);
    assert.equal(strike(i,close+.02,close-.02).focus,'hit');
    assert.equal(strike(i,.2,beat).focus,'miss');
    assert.equal(strike(i,close+.02,beat).focus,'miss');
  }
  assert.equal(strike(0,.69).focus,'hit');
  assert.equal(strike(2,.69).focus,'miss');
});
test('演武链接只选择已收录且不同的两将，普通演武忽略单挑参数',()=>{
  const pick=spec=>duelPractice(G.officers,5,160,new URLSearchParams(spec));
  assert.deepEqual(pick('hero=吕布&foe=张飞&level=0'),{direct:false,a:5,d:160,level:1});
  assert.deepEqual(pick('duel=1&hero=吕布&foe=张飞&level=0'),{direct:true,a:48,d:5,level:0});
  assert.deepEqual(pick('duel=1&hero=无此人&foe=张飞&level=3'),{direct:true,a:5,d:160,level:1});
  assert.deepEqual(pick('duel=1&hero=张郃&foe=张郃&level=2'),{direct:true,a:160,d:5,level:2});
  assert.deepEqual(pick('duel=1&hero=刘备&foe=曹操&level=02'),{direct:true,a:0,d:1,level:1});
});
test('回放按交锋前后的真实损耗倒带，双方视角、手动跳转和慢放不再产生战果',()=>{
  for(const player of [0,1]){
    const g=battle(player),d=g.enter(),states=[];
    const score=state=>[state.a.spirit,state.d.spirit,state.a.energy,state.d.energy];
    assert.equal(duelReplay(d,duel),null);
    while(d.stage!=='verdict'){
      if(d.round===2)g.send('duelArm',true);
      const move=d.round%2?1:0;
      assert.ok(g.send('duelMove',move));
      const before=score(d);
      g.engine.tick(duel.windowFor(move).beat);
      assert.ok(g.send('duelFocus'));
      g.engine.tick(.68);
      states.push([before,score(d)]);
      g.engine.tick(2);
    }
    const saved=g.save(),film=duelReplay(d,duel);
    assert.equal(film.current.rate,.5);
    assert.deepEqual(score(film.current),states[0][0]);
    film.advance(1);
    assert.equal(film.current.time,.5);
    film.toggle();film.speed();film.camera();film.advance(10);
    assert.equal(film.current.angle,1);assert.equal(film.current.time,.5);
    assert.ok(!film.seek(0)&&!film.seek(1,NaN)&&!film.seek(states.length+1));
    for(let i=states.length-1;i>=0;i--){
      const h=d.history[i];
      film.seek(i+1,duel.timing.impact);
      assert.deepEqual(score(film.current),states[i][1]);
      assert.equal(film.current.turn.armed,!!h.played[d.player]);
      assert.equal(film.current.turn.at,h.at);
      assert.equal(film.current.history.length,i+1);
      film.seek(i+1,duel.timing.impact-.001);
      assert.deepEqual(score(film.current),states[i][0]);
      assert.equal(film.current.history.length,i);
    }
    film.toggle();film.advance(100);
    assert.ok(film.paused&&film.ended);
    assert.deepEqual(score(film.current),score(d));
    film.toggle();
    assert.equal(film.current.time,0);assert.equal(film.current.round,1);
    assert.equal(g.save(),saved);
  }
});
test('未过招的认负不能回放，较早版本的战报能恢复交锋',()=>{
  const g=battle(),d=g.enter();
  g.send('duelYield');
  assert.equal(duelReplay(d,duel),null);
  const old=battle(),prior=old.enter();
  old.send('duelMove',2);old.engine.tick(4);old.send('duelYield');
  const h=prior.history[0];
  delete h.energy;delete h.played;delete h.drain;delete h.hint;delete h.confidence;
  const film=duelReplay(prior,duel);film.advance(10);
  for(const s of ['a','d']){
    assert.equal(film.current[s].spirit,prior[s].spirit);
    assert.equal(film.current[s].energy,prior[s].energy);
  }
});
test('回放拆招按原条件重现每一合，改动发力和绝技不会改变战果、时钟或存档',()=>{
  for(const player of [0,1])for(let seed=0;seed<18;seed++){
    const g=battle(player,null,seed+1),d=g.enter();
    const p=d.player,e=p==='a'?'d':'a';
    const inputs=[];
    while(d.stage==='ready'){
      inputs.push([d[p].energy,d[e].energy,duel.artReady(d,p)]);
      if(d.round===seed%3+2)g.send('duelArm',true);
      const wish=(seed+d.round)%3;
      const move=duel.can(d[p],wish,d.turn.armed)?wish:1;
      assert.ok(g.send('duelMove',move));
      const effort=(d.round+seed)%3;
      if(effort){
        g.engine.tick(duel.windowFor(move).beat+(effort===1?.16:0));
        assert.ok(g.send('duelFocus'));
      }
      g.engine.tick(3);
    }
    const saved=g.save(),film=duelReplay(d,duel);
    for(const [i,h] of d.history.entries()){
      film.seek(i+1,i%2?.6:1.8);
      const frozen=JSON.stringify(film.current);
      const original=film.study();
      assert.deepEqual([original.us.energy,original.them.energy,original.available],inputs[i]);
      assert.equal(original.armed,!!h.played[p]);
      assert.deepEqual(original.options[h.moves[p]],{
        own:h.lost[p],foe:h.lost[e],net:h.lost[e]-h.lost[p],energy:h.energy[p]
      });
      for(const arm of [false,true])for(const effort of [0,1,2]){
        const changed=film.study(arm,effort);
        assert.equal(changed.armed,arm&&inputs[i][2]);
        for(const [m,result] of changed.options.entries()){
          assert.equal(!!result,duel.can(changed.us,m,changed.armed));
          if(result)assert.ok(result.own<=changed.us.spirit&&result.foe<=changed.them.spirit);
        }
      }
      assert.equal(JSON.stringify(film.current),frozen);
    }
    assert.equal(g.save(),saved);
  }
});
test('拆招受开局气力和巧变约束，若改用架枪可挡住敌将突刺',()=>{
  const g=battle(1),d=g.enter();
  assert.equal(d[d.player].name,'张郃');
  g.send('duelMove',0);g.engine.tick(3);
  d.turn.choice=0;d.turn.rival=d.turn.precise=false;
  g.send('duelArm',true);g.send('duelMove',2);g.engine.tick(3);g.send('duelYield');
  const film=duelReplay(d,duel);film.seek(2);
  const original=film.study(),plain=film.study(false,0);
  assert.equal(original.us.energy,1);assert.equal(original.armed,true);
  assert.equal(plain.options[0],null);assert.ok(original.options[0]);
  assert.ok(original.net<0);assert.ok(plain.options[1].net>0);
  assert.equal(film.study(false,2).options[1].net,plain.options[1].net+5);
});
test('关键回合按净损伤选出，互伤和零伤都不夸大',()=>{
  const pass=(a,d)=>({lost:{a,d}});
  assert.equal(duelMoment([]),null);
  assert.equal(duelMoment([pass(0,0),pass(11,11)]),null);
  assert.deepEqual(duelMoment([pass(16,4),pass(8,22),pass(26,14)]),{round:2,side:'a',gain:14});
  assert.deepEqual(duelMoment([pass(0,15),pass(16,1)]),{round:2,side:'d',gain:15});
});
test('连续两次照起手出招会引来诱招，既定概率不受当前选招和绝技开关影响',()=>{
  let baits=0;
  for(let i=1;i<=160;i++){
    const g=battle(0,null,i),d=g.enter();
    for(let j=0;j<2;j++){
      const counter=duel.moves.findIndex(m=>m.beats===d.turn.hint);
      if(!duel.can(d.a,counter))break;
      g.send('duelMove',counter);
      g.engine.tick(duel.windowFor(counter).beat);g.send('duelFocus');g.engine.tick(3);
    }
    if(d.turn.habit!=='bait')continue;
    baits++;
    assert.equal(d.round,3);
    const {hint,choice,odds}=structuredClone(d.turn);
    assert.ok(odds[duel.moves[hint].beats]>0);
    g.send('duelArm',true);g.send('duelArm',false);g.send('duelMove',1);
    assert.equal(d.turn.choice,choice);
    assert.deepEqual(d.turn.odds,odds);
  }
  assert.ok(baits>30);
});
