// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {officers}=require('../src/game.js');
const {battleRegalia}=require('../src/battle/equipment.js');
const {battleDuel}=require('../src/battle/duel.js');
const {duelTraining}=require('../src/battle/duel-training.js');
const {duelChoreography}=require('../src/battle/duel-motion.js');
const {duelStandards}=require('../src/battle/duel-roster.js');

test('演武军旗按将领区分，保留复姓，同姓者显示全名',()=>{
  assert.deepEqual(duelStandards('赵云','张郃'),{a:'赵',d:'张'});
  assert.deepEqual(duelStandards('张飞','张辽'),{a:'张飞',d:'张辽'});
  assert.deepEqual(duelStandards('诸葛亮','司马懿'),{a:'诸葛',d:'司马'});
  assert.deepEqual(duelStandards('夏侯惇','夏侯渊'),{a:'夏侯惇',d:'夏侯渊'});
});

function school(home,away,p='a'){
  const rules=battleDuel(),e=p==='a'?'d':'a';
  const general=c=>({...c,hero:c.id,present:true});
  const b={id:'练招',playerSide:p,commanders:{[p]:general(home),[e]:general(away)}};
  assert.ok(rules.command(b,{command:'duel'}));
  const before=structuredClone(b);
  const {weapon}=battleRegalia(b.duel[p]);
  const course=duelTraining(b.duel,rules,weapon);
  return {rules,course,b,before,p,e,weapon};
}

test('全名册各练七招，示范与本人精准发力的战果、气力、连招和绝技完全一致',()=>{
  const arts=new Set(),weapons=new Set();
  const {armory,keyframes}=duelChoreography();
  for(const [i,c] of officers.entries()){
    const {rules,course,b,before,p,weapon}=school(c,officers[(i+1)%officers.length],i%2?'a':'d');
    weapons.add(weapon);
    assert.equal(course.entries.length,7);
    for(const [j,{move,skill,setup,goal}] of course.entries.entries()){
      const demo=course.demonstrate(j);
      const round=setup==null?1:2;
      assert.equal(demo.current.round,round);
      assert.equal(demo.history.length,round);
      assert.equal(demo.current.time,0);
      if(!skill&&weapon!=='长枪'&&j===0)assert.doesNotMatch(goal,/枪/);
      if(round===2)assert.equal(demo.seek(1),false);
      if(j>=3&&!skill)assert.equal(demo.current.turn.links[p],move);
      if(skill){
        const art=rules.style(b.duel[p]);arts.add(art);
        assert.equal(demo.history[1].played[p],art);
        const kit=armory(weapon);
        assert.equal(course.form.name,kit.arts[art].name);
        const h=demo.history[1],stops=keyframes(demo.current,h,weapon);
        assert.equal(stops[1].time,art==='roar'?.37:kit.forms[art].peak);
        assert.ok(stops.every((s,i)=>!i||stops[i-1].time<s.time));
        if(art==='blade'||art==='return')assert.equal(course.form.name.at(-1),weapon.at(-1));
        if(h.reply){
          const answer=kit.answers[h.reply.kind];
          assert.equal(stops.find(k=>k.time===1.714).label,answer.label);
          assert.ok(course.form.goal.includes(answer.name));
        }
        if(art==='shift')assert.equal(demo.current[p].energy,1);
        if(['blade','gallop','return'].includes(art))assert.equal(demo.history[1].reply.kind,art);
      }
      assert.ok(course.start());
      assert.equal(course.start(),false);
      assert.equal(course.step(rules.windowFor(move).beat),null);
      assert.ok(course.focus());assert.equal(course.focus(),false);
      const result=course.step(4);
      assert.ok(result.paused&&result.ended&&course.attempted);
      assert.equal(course.current,undefined);
      assert.deepEqual(result.history,demo.history);
      assert.equal(course.best[j],2);
      assert.match(course.feedback(result.history.at(-1)),/精准.*正中/);
      assert.equal(course.step(4),null);
    }
    assert.deepEqual(before,b);
  }
  assert.equal(arts.size,6);
  assert.equal(weapons.size,7);
});

test('练招可暂停、重试和逐拍回看，错过发力不会触发追风，也不会抹掉最佳表现',()=>{
  const find=name=>officers.find(c=>c.name===name);
  const {rules,course,b,before,p,e}=school(find('马超'),find('许褚'));
  assert.ok(!course.start()&&!course.focus()&&!course.pause());
  for(const i of [-1,7,1.5,undefined,'1'])assert.equal(course.demonstrate(i),null);
  const demo=course.demonstrate(6),{impact,reply,end}=rules.timing;
  demo.seek(2,impact);const first=demo.current[e].spirit;
  assert.equal(demo.current.history[1].reply.landed,false);
  demo.seek(2,reply);assert.equal(demo.current[e].spirit,first-10);
  assert.equal(demo.current.history[1].reply.landed,true);
  demo.seek(2,impact);assert.equal(demo.current[e].spirit,first);
  for(const [delta,score,label] of [[.18,1,/成功.*晚 0.18/],[0,2,/精准/],[-.34,2,/失时.*早/],
    [.38,2,/失时.*晚/],[null,2,/未发力/]]){
    assert.ok(course.start());assert.ok(course.pause());
    course.step(3);assert.equal(course.current.time,0);assert.equal(course.focus(),false);
    assert.ok(course.pause());course.step(Infinity);assert.equal(course.current.time,0);
    if(delta!=null){
      course.step(rules.moves[0].beat+delta);
      assert.ok(course.focus());
    }
    const result=course.step(end),h=result.history[1];
    assert.match(course.feedback(h),label);
    assert.equal(course.best[6],score);
    assert.equal(h.played[p],'gallop');
    assert.equal(!!h.reply,delta!=null&&Math.abs(delta)<=.26);
  }
  assert.deepEqual(b,before);
});
