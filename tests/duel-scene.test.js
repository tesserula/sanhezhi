// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../vendor/three.min.js');
const {battleRig}=require('../src/battle/rig.js');
const {battleEquipment,battleRegalia}=require('../src/battle/equipment.js');
const {battleMesh}=require('../src/battle/mesh.js');
const {battleDuel}=require('../src/battle/duel.js');
const {duelChoreography}=require('../src/battle/duel-motion.js');
const {duelTraining}=require('../src/battle/duel-training.js');
const {battleDuelScene,duelSparks}=require('../src/battle/duel-scene.js');
const {duelFooting}=require('../src/battle/nature.js');
const {officers}=require('../src/game.js');
const {timing,moves}=battleDuel();
const V=(...p)=>new T.Vector3(...p);
const commander=name=>{
  const o=officers.find(o=>o.name===name);
  return {...o,name,hero:o?.id,present:true};
};

test('落蹄给地表留下压痕，提蹄后草地回弹，倒带无残影，退场不影响主战场',()=>{
  const {pose,map,origin}=duelFooting(T);
  const at={x:30,z:-16},riders={};
  for(const s of ['a','d']){
    riders[s]={x:at.x+(s==='a'?-3:3),z:at.z,fx:1,fz:0,scale:1,duel:{rear:0},
      rig:{feet:[V(.22,0,-.57),V(-.22,0,-.57),V(.22,0,.57),V(-.22,0,.57)]}};
  }
  const data=map.image.data;
  const peaks=()=>data.reduce((n,v,i)=>n+Number(i%4===0&&v>203),0);
  assert.equal(0,origin.z);pose(at,riders);
  const both=data.slice(),n=peaks();assert.ok(n>0);
  riders.a.duel.rear=1;pose(at,riders);
  assert.ok(peaks()<n);
  riders.a.duel.rear=0;pose(at,riders);
  assert.deepEqual(data,both);
  pose(null);assert.equal(origin.z,0);
  map.dispose();
});

test('发力只从实际按下时改变动作，失手检查腕部，重戟压下与追风换线有别',()=>{
  const {ride,bind,approachSounds}=duelChoreography();
  const of=(d,s)=>battleRegalia(d[s]).weapon;
  const d={player:'a',round:1,stage:'clash',a:{name:'吕布'},d:{name:'张飞'},
    turn:{move:0,choice:2,armed:true,enemyArt:true},history:[]};
  const before=ride(d,'a',.83);
  Object.assign(d.turn,{at:.88,focus:'hit',perfect:true});
  assert.deepEqual(ride(d,'a',.83),before);
  assert.ok(ride(d,'a',1.12).force>.99);
  d.turn.focus='miss';d.turn.at=.25;
  assert.ok(ride(d,'a',.4).miss>.99);
  assert.deepEqual(approachSounds(d,of).map(c=>c[1]),['bridle','bellow','grunt','sweep']);
  assert.ok(ride(d,'d',.39).cry>.99);
  const high=bind(d);assert.equal(high.hammer,1);
  d.history.push({played:{a:'force'},winner:'a',lost:{a:0,d:43}});
  assert.deepEqual(bind(d),high);
  assert.ok(ride(d,'a',1.68).crush>.99);
  assert.ok(ride(d,'d',1.68).crush<-.99);
  d.a.name='马超';d.history[0]={played:{a:'gallop'},reply:{kind:'gallop',by:'a'}};
  assert.ok(high.y>bind(d).y+.45&&bind(d,true).y>bind(d).y+.32);
});

test('武将兵器的实际尖端与握柄后端符合接触解算长度',()=>{
  const kit=battleMesh(T),equipment=battleEquipment(T,kit,{});
  for(const [hero,name,weapon] of [[4,'关羽','偃月刀'],[5,'张飞','蛇矛'],[6,'赵云','长枪'],[48,'吕布','方天戟'],
    [160,'张郃','长戟'],[12,'徐晃','长斧'],[97,'黄忠','长刀']]){
    const look=battleRegalia({hero,name}),b=new kit.Builder(['limb']);
    assert.equal(look.weapon,weapon);
    equipment.general(b,[0,0,0],look);
    assert.ok(b.p.every(Number.isFinite));
    const shaft=b.p.filter((_,i)=>i%3===1&&b.x.limb[(i-1)/3]===5);
    assert.ok(Math.abs(Math.min(...shaft)+.95)<1e-5);
    assert.ok(Math.abs(Math.max(...shaft)-look.reach)<1e-5);
    const silk=b.p.filter((_,i)=>i%3===1&&b.x.limb[(i-1)/3]===(look.socket===1.84?31:30));
    assert.ok(Math.max(...silk)<look.socket-.05&&Math.min(...silk)<look.socket-.4);
    assert.ok(b.n.every(Number.isFinite));
  }
});

function mount(player,home='张飞',away='张郃'){
  const rig=battleRig(T),riders={},views=new Map(),sparks=[];
  const camera={aspect:1.6},focus=V(1,3,6),cam={yaw:.64,pitch:.24,dist:111,user:false,cancel(){}};
  const floor=(x,z)=>.05*(x+z);
  for(const side of ['a','d']){
    views.set(side,{unit:{side,id:side+'3',type:'cavalry',count:1},cav:true,kind:'rider',ally:side===player,
      faces:[side==='a'?.79:.53],leader:battleRegalia(commander(side==='a'?home:away))});
  }
  const scene=battleDuelScene(views,cam,camera,focus,floor,rig,(v,u)=>{riders[u.side]=v.actors[0]},
    (a,b,at)=>sparks.push(at.clone()));
  return {update:(d,dt)=>scene.update(d,dt,()=>{}),rig,riders,sparks,focus,camera,cam,floor,close:scene.close};
}
test('七类兵器各有起手、抬肘和翻腕，双手托架时握在同一根杆上，出招前放开',()=>{
  const {technique}=duelChoreography(),orders=new Set(),height={};
  for(const name of ['赵云','张飞','关羽','黄忠','徐晃','吕布','张郃']){
    for(const move of [0,1,2]){
      const shot=mount('a',name);
      const d={player:'a',round:1,stage:'clash',history:[],turn:{move,choice:0}};
      let held=0;
      for(let i=0;i<84;i++){
        d.time=i/60;
        shot.update(d,1/60);
        const a=shot.riders.a,r=a.rig,{stroke}=a.duel;
        assert.ok(Number.isFinite(stroke.roll)&&Number.isFinite(stroke.elbow));
        if(i===40){
          orders.add(technique(a.leader.weapon,move));
          if(move===0)height[name]=r.tip.y-a.y;
        }
        if(stroke.grasp===1){
          held++;
          assert.ok(r.left.distanceTo(r.right.clone().addScaledVector(r.dir,.362))<.003);
          assert.ok(Math.abs(r.length-r.exposed-.256)<1e-5,'双手合握时枪杆不得滑动');
        }
        if(i>64)assert.equal(stroke.grasp,0);
      }
      assert.equal(held>=10,move===1);
      shot.close();
    }
  }
  assert.equal(orders.size,21);
  assert.ok(height.徐晃>height.黄忠+.45&&height.黄忠>height.赵云+.65);
  assert.ok(height.赵云>height.关羽+.2);
});

test('收缰、进退和横移时马蹄落地不滑，抬臂不拉长骨骼',()=>{
  for(const [home,away] of [['赵云','张郃'],['关羽','马超'],['张飞','吕布']]){
    const shot=mount('a',home,away);
    for(const [move,hz] of [[0,24],[1,60],[2,120]]){
      const d={stage:'ready',round:2,time:0,history:[{}],player:'a',a:{name:home},d:{name:away},
        turn:{move,choice:move,hint:move,armed:true,enemyArt:true}};
      const dt=1/hz,anchors=new Map();
      shot.update(d,dt);d.stage='clash';
      for(let i=0;i*dt<timing.end;i++){
        d.time=i*dt;
        if(d.time>=timing.impact)d.history[1]={winner:'draw'};
        shot.update(d,dt);
        for(const a of Object.values(shot.riders)){
          const r=a.rig;
          for(const [shoulder,hand] of [[r.P.shL,r.left],[r.P.shR,r.right]]){
            const at=shoulder.clone().sub(r.P.base).applyQuaternion(r.chest).add(r.root);
            assert.ok(at.distanceTo(hand)<.611,'肩到腕不能长于上下臂之和');
          }
          assert.ok(r.planted,'小步进退时始终有蹄支撑');
          for(const [k,p] of r.feet.entries()){
            const id=a.side+k;
            if(!(r.planted&(1<<k))){anchors.delete(id);continue}
            const x=a.x-a.scale*(p.x*a.fz+p.z*a.fx),z=a.z+a.scale*(p.x*a.fx-p.z*a.fz);
            const toe=V(x,a.y+a.scale*(p.y-.075),z);
            assert.ok(Math.abs(toe.y-shot.floor(x,z))<1e-5);
            if(anchors.has(id))assert.ok(anchors.get(id).distanceTo(toe)<.001,'支撑蹄绝对落点稳定');
            else anchors.set(id,toe);
          }
        }
      }
    }
  }
});
function exercise(home,away){
  for(const player of ['a','d']){
    const shot=mount(player,home,away);
    const dt=player==='a'?1/60:1/24;
    let cases=0;
    for(const [move,m] of moves.entries())for(const choice of [0,1,2]){
      const round=cases++%5+1;
      const d={player,stage:'ready',round,time:0,history:Array(round-1),a:{name:home},d:{name:away},
        turn:{move,choice,hint:choice,armed:!!home,enemyArt:!!away}};
      for(let n=0;n<30;n++)shot.update(d,dt);
      d.stage='clash';
      const winner=choice===move?'draw':choice===m.beats?player:player==='a'?'d':'a';
      const prev={};
      for(let t=0;t<timing.end;t+=dt){
        d.time=t;
        if(t>=timing.impact)d.history[round-1]={winner};
        shot.update(d,dt);
        const {a,d:b}=shot.riders;
        assert.equal(a.x<b.x,player==='a');
        assert.ok(a.rig.muzzle.distanceTo(b.rig.muzzle)>1.18);
        // Test the entire recovery, not only the keyframe with sparks.
        const [left,right]=player==='a'?[a,b]:[b,a];
        const overlap=left.rig.tip.x-right.rig.tip.x;
        assert.ok(overlap<1.06,'兵器交叠不能超过两件刃部');
        if(t>=1.8)assert.ok(overlap<0,'收招时两杆兵器不得再次交叉');
        for(const r of [a.rig,b.rig]){
          const side=r===a.rig?'a':'d';
          if(prev[side])assert.ok(prev[side].distanceTo(r.tip)<dt*24,'枪尖不能瞬移');
          const other=side==='a'?b.rig:a.rig;
          assert.ok(other.head.distanceTo(r.tip)>.4&&other.muzzle.distanceTo(r.tip)>.35,'刃部不得穿入对手或战马');
          if(home==='张飞'&&side==='a'&&t>.32&&t<.41){
            assert.ok(r.feet[0].y>.34&&r.feet[1].y>.32,'断喝时战马提起前蹄');
            assert.ok(r.feet[2].y<.15&&r.feet[3].y<.15,'两条后腿承重');
          }
          prev[side]=r.tip.clone();
          if(t>=timing.impact&&t<timing.impact+dt){
            assert.equal(shot.sparks.length,cases);
            const p=shot.sparks.at(-1);
            const contact=new T.Line3(r.grip,r.tip).closestPointToPoint(p,true,V());
            assert.ok(contact.distanceTo(p)<.045,'火星从两件兵器交接处发出');
            const overlap=r.tip.distanceTo(contact);
            assert.ok(overlap>.24&&overlap<.57,'接触点须在刃上，避开红缨和木杆');
          }
        }
      }
      assert.equal(shot.sparks.length,cases);
    }
    shot.close();
    assert.deepEqual(shot.focus.toArray(),[1,3,6]);
    assert.deepEqual([shot.cam.yaw,shot.cam.pitch,shot.cam.dist,shot.cam.user],[.64,.24,111,false]);
  }
}
test('九种招式组合在进攻与防守视角中都只击打一次，两枪在同一处交锋，马头保持间距',()=>exercise());
for(const [a,d] of [['张飞','吕布'],['关羽','马超'],['赵云','张郃']]){
  test(a+'对'+d+'，双方绝技同时出手，骑手与战马保持间距，两刃只交接一次',()=>exercise(a,d));
}
test('上挑、平刺和下切的交锋线按双方招法镜像，双方架枪只听杆响',()=>{
  const {bind,sounds}=duelChoreography();
  function point(move,choice){return bind({turn:{move,choice}})}
  for(const [a,b] of [[0,1],[1,2],[2,0]]){
    const x=point(a,b),y=point(b,a);
    assert.equal(x.y,y.y);assert.equal(x.x,-y.x);assert.equal(x.z,-y.z);
  }
  assert.ok(point(0,1).y>point(0,2).y+.3);
  assert.ok(point(0,2).y>point(2,1).y+.2);
  const d={round:1,history:[{lost:{a:0,d:0}}],turn:{move:1,choice:1}};
  assert.ok(bind(d).press);
  assert.deepEqual(sounds(d).map(s=>s[0]),['haft']);
  d.turn.move=0;
  assert.ok(sounds(d).some(s=>s[0]==='glance'));
});

test('实战反击与追击真正分成两次交锋，攻守互换、低帧和慢放都把火星落在刃部',()=>{
  for(const player of ['a','d'])for(const hz of [24,60,120]){
    for(const [name,kind,move,choice] of [['关羽','blade',1,1],['赵云','return',0,1],
      ['马超','gallop',2,1],['张飞','counter',0,2]]){
      const enemy=player==='a'?'d':'a',dt=1/hz;
      const shot=mount(player,player==='a'?name:'吕布',player==='d'?name:'吕布');
      const rules=battleDuel();
      const fighter=name=>({name,skill:94,wit:83,spirit:100,specialty:0,energy:4});
      const d={stage:'ready',round:2,player,history:[{}],time:0,[player]:fighter(name),[enemy]:fighter('吕布'),
        turn:{hint:choice,choice,armed:kind!=='counter',links:{[player]:0},enemyArt:true}};
      const b={duel:d};
      shot.update(d,dt);assert.ok(rules.command(b,{command:'duelMove',value:move,round:2}));
      let separate=false,hits=0;
      const prev={};
      for(let i=0;i*dt<timing.end-dt;i++){
        if(!d.turn.focus&&d.time>=moves[move].beat)assert.ok(rules.command(b,{command:'duelFocus',round:2}));
        rules.tick(b,dt);
        shot.update(d,dt);
        const {a,d:foe}=shot.riders;
        assert.ok(a.rig.muzzle.distanceTo(foe.rig.muzzle)>1.18);
        const gap=shot.riders[enemy].rig.tip.x-shot.riders[player].rig.tip.x;
        if(d.time>1.65&&d.time<1.82&&gap>.1)separate=true;
        if(d.time>2.44)assert.ok(gap>0);
        for(const f of [a,foe]){
          const r=f.rig;
          if(prev[f.side])assert.ok(prev[f.side].distanceTo(r.tip)<24*dt,'换招不能瞬移');
          prev[f.side]=r.tip.clone();
          if(shot.sparks.length>hits){
            const at=shot.sparks.at(-1);
            const point=new T.Line3(r.grip,r.tip).closestPointToPoint(at,true,V());
            assert.ok(point.distanceTo(at)<.008,'接触地点在两刃上');
            assert.ok(point.distanceTo(r.tip)>.23&&point.distanceTo(r.tip)<.57);
          }
        }
        hits=shot.sparks.length;
      }
      assert.equal(d.history[1].reply.kind,kind);
      assert.ok(separate);assert.equal(hits,2);
      assert.ok(shot.sparks[0].distanceTo(shot.sparks[1])>.17);
      // Seeking never fires an impact callback. The two-segment tassel
      // stays pinned to the ferrule even during a recovery across frames.
      d.replay=d.paused=true;
      const bone=(a,id,p)=>{
        const data=shot.rig.texture.image.data,offset=(a.row*shot.rig.slots+id)*12;
        const dot=k=>data[offset+k]*p.x+data[offset+4+k]*p.y+data[offset+8+k]*p.z+data[offset+4*k+3];
        return V(dot(0),dot(1),dot(2));
      };
      const saved=new Map();
      for(const time of [2.23,1.7,2.054,1.7,2.23]){
        d.time=time;d.revision=(d.revision||0)+1;
        d.history[1].reply.landed=time>=timing.reply;
        shot.update(d,0);
        assert.equal(shot.sparks.length,2);
        const a=shot.riders[player],r=a.rig,knot=r.P.handR.clone();
        knot.y+=a.leader.socket-.061;
        assert.ok(bone(a,5,knot).distanceTo(bone(a,15,knot))<1e-5);
        knot.y-=.122;
        assert.ok(bone(a,15,knot).distanceTo(bone(a,16,knot))<1e-5);
        if(saved.has(time))assert.ok(saved.get(time).distanceTo(r.tip)<1e-5);
        saved.set(time,r.tip.clone());
      }
      shot.close();
    }
  }
});

test('回马枪、回马刀和回马戟的手腕、锋尖、音色与拆招提示跟随实际兵器',()=>{
  const rules=battleDuel(),{keyframes,sounds}=duelChoreography();
  const tips=[],wrists=[];
  for(const [home,skill,label,sound] of [['赵云','回马枪','回身','glance'],
    ['夏侯惇','回马刀','回斩','cleave'],['孙坚','回马戟','回钩','cleave']]){
    const b={playerSide:'a',commanders:{a:commander(home),d:commander('张郃')}};
    rules.command(b,{command:'duel'});
    const weapon=battleRegalia(b.duel.a).weapon;
    const lesson=duelTraining(b.duel,rules,weapon);
    const track=lesson.demonstrate(6),shot=mount('a',home);
    const h=track.history[1];
    assert.equal(lesson.form.name,skill);
    assert.equal(h.reply.amount,8);
    track.seek(2,1.714);
    const d=track.current;
    assert.equal(keyframes(d,h,weapon,'长戟').find(k=>k.time===1.714).label,label);
    const enemy=keyframes({...d,player:'d'},h,'长戟',weapon);
    assert.equal(enemy.find(k=>k.time===1.714).label,label);
    assert.deepEqual(sounds(d,true,weapon).map(([name])=>name),['steel',sound]);
    shot.update(d,0);
    const a=shot.riders.a;
    const point=a.rig.tip.clone().sub(V(a.x,a.y,a.z));
    const wrist=a.duel.stroke.roll;
    for(const [i,tip] of tips.entries()){
      assert.ok(point.distanceTo(tip)>.19,skill+'回收路线应有区别');
      assert.ok(Math.abs(wrists[i]-wrist)>.6,skill+'翻腕方向应有区别');
    }
    tips.push(point);wrists.push(wrist);
    track.seek(2,timing.reply);
    shot.update(track.current,0);
    for(const f of Object.values(shot.riders)){
      const r=f.rig,bind=f.duel.cross;
      const touch=new T.Line3(r.grip,r.tip).closestPointToPoint(bind,true,V());
      assert.ok(touch.distanceTo(bind)<.008,'回身以后的第二击要在兵刃上');
      assert.ok(touch.distanceTo(r.tip)>.23&&touch.distanceTo(r.tip)<.57);
    }
    shot.close();
  }
});

test('六种绝技逐帧对照，连续播放与直接定位的骑手、坐骑和兵刃骨骼相同',()=>{
  const rules=battleDuel();
  for(const [home,away] of [['关羽','黄忠'],['赵云','张郃'],['马超','赵云'],
    ['吕布','关羽'],['张飞','吕布'],['张郃','徐晃'],['徐晃','典韦'],['夏侯惇','张郃'],
    ['孙坚','张郃'],['庞德','关羽'],['管亥','吕布'],['皇甫嵩','黄忠'],['卢植','张飞']]){
    const b={playerSide:'a',commanders:{a:commander(home),d:commander(away)}};
    rules.command(b,{command:'duel'});
    const school=duelTraining(b.duel,rules,battleRegalia(b.duel.a).weapon);
    const track=school.demonstrate(6),run=mount('a',home,away),seek=mount('a',home,away);
    const bones=scene=>scene.rig.texture.image.data.subarray(0,4*scene.rig.slots*12);
    track.speed();
    for(let i=0;i<timing.end*60;i++){
      if(i)track.advance(1/60);
      const pose=track.current;
      run.update(pose,1/60);
      seek.update({...pose,revision:i,paused:true},0);
      assert.deepEqual(bones(run),bones(seek),home+' 第 '+i+' 帧');
      for(const a of Object.values(run.riders)){
        const r=a.rig;
        const back=r.grip.clone().addScaledVector(r.tip.clone().sub(r.grip).normalize(),
          -a.scale*(r.length-r.exposed+.95));
        const heel=new T.Line3(back,r.grip).closestPointToPoint(r.croup,true,V());
        assert.ok(heel.distanceTo(r.croup)>.284*a.scale,'收杆避开马臀');
      }
    }
    assert.equal(seek.sparks.length,0);
    run.close();seek.close();
  }
});

test('举戟待发时直接出招或收兵都从手上现有的姿势开始',()=>{
  for(const concede of [false,true])for(const hint of [0,1,2]){
    const shot=mount('a','吕布','徐晃'),dt=1/120;
    const d={stage:'ready',player:'a',round:2,time:0,a:{name:'吕布'},d:{name:'徐晃'},
      turn:{hint,choice:(hint+1)%3,armed:true},history:[{}]};
    for(let i=0;i<70;i++)shot.update(d,dt);
    if(concede)Object.assign(d,{stage:'verdict',winner:'d',conceded:true});
    else{d.stage='clash';d.turn.move=0}
    for(let i=0;i<64;i++){
      const previous=Object.values(shot.riders).map(a=>a.rig.tip.clone());
      if(!concede)d.time+=dt;
      shot.update(d,dt);
      for(const [i,a] of Object.values(shot.riders).entries())
        assert.ok(a.rig.tip.distanceTo(previous[i])<dt*(concede?10:17));
    }
    assert.equal(shot.sparks.length,0);
    shot.close();
  }
});

test('恢复一场暂停的单挑不会重放已经结算的碰撞',()=>{
  const shot=mount('d');
  const d={player:'d',stage:'clash',round:1,history:[{winner:'a'}],time:1.56,paused:true,turn:{move:0,choice:1}};
  shot.update(d,.05);
  const first=shot.riders.a.rig.tip.clone();
  for(let i=0;i<5;i++)shot.update(d,.1);
  assert.ok(shot.riders.a.rig.tip.distanceTo(first)<1e-6);
  d.paused=false;d.time=1.65;shot.update(d,.09);
  assert.equal(shot.sparks.length,0);
});
test('场地避开低洼河床，起步和退回原位的速度连续',()=>{
  const {ride,clearing}=duelChoreography();
  const floor=(x,z)=>x<37?-7:.11*Math.sin(x*.1)*Math.cos(z*.08);
  assert.ok(clearing(floor).x>=42);
  for(const move of [0,1,2]){
    const d={player:'a',stage:'clash',turn:{move,choice:move},history:[],round:1};
    const first=ride(d,'a',0),last=ride(d,'a',timing.end);
    assert.equal(first.x,last.x);assert.equal(first.z,last.z);
    assert.equal(first.speed,0);assert.equal(last.speed,0);
  }
});
test('刃口火星跟随真实交锋点，暂停或回放同一时刻的轨迹一致',()=>{
  const fx=duelSparks(T),camera=new T.PerspectiveCamera();
  camera.position.set(4,3,6);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const geo=fx.mesh.geometry,at=V(6,2.8,1);
  function read(age){
    fx.draw(camera,at,age,true,3);
    assert.ok(fx.mesh.position.equals(at));
    const n=geo.drawRange.count;
    assert.ok(n>0&&n<=geo.attributes.position.count);
    return geo.attributes.position.array.slice(0,n*3);
  }
  const first=read(.07);
  assert.ok(first.every(Number.isFinite));
  assert.notDeepEqual(first,read(.24));
  assert.deepEqual(first,read(.07));
  fx.draw(camera,at,.65,true,3);
  assert.equal(fx.mesh.visible,false);
  assert.equal(geo.drawRange.count,0);
  fx.dispose();
});
