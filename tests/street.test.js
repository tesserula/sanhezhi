// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const T=require('../vendor/three.min.js');
const people=require('../src/world/people/models.js');
const gait=require('../src/world/people/motion.js');
const street=require('../src/world/people/street.js');
const market=require('../src/world/people/market.js');
const sound=require('../src/world/people/sound.js');
const paths=require('../src/world/people/paths.js');
const bytes=fs.readFileSync(require.resolve('../assets/town_mesh.bin'));
const models=people.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),T);
const rig=gait.rig(T),pi=Math.PI;
function person(id,kind,task,size=1){
  const style=people.cast[kind];
  const look={...style,task,market:task==='buy'};
  const height=size*(look.elder?.956:1)*(look.female?.938:1);
  const speed=style.pace*1.04;
  const who={id,kind,look,height,width:height*.977,speed,seed:id*17.4,stride:gait.stride(speed,height,look,id)};
  return {x:0,z:0,angle:0,length:10.7,phase:.21,speed,who,task,floor:.279};
}
function pose(o,time){
  const {who:w}=o;
  const joints=rig.pose(w.look,o.cycle,w.stride,time,w.seed,o.cover,o.activity,models[w.kind].contact);
  const world=new T.Matrix4().makeRotationY(o.yaw).scale(new T.Vector3(w.width,w.height,w.height));
  world.setPosition(o.px,o.level,o.pz);
  const point=(j,x=0,y=0,z=0)=>new T.Vector3(x,y,z).applyMatrix4(joints[j]).applyMatrix4(world);
  const hand=i=>point(gait.bone.hand+i,(2*i-1)*.181,gait.shoulder-gait.upper-gait.lower-.081,.01);
  return {hand,point,joints};
}
function neighbours(kind,other){
  const a=person(11,kind,'talk'),b=person(12,other,'talk');
  b.angle=pi;
  const speed=Math.min(a.speed,b.speed,1.26);
  const arrival=(a.length*.5-.661)/speed+.36;
  street.pair(a,b,{offset:-arrival,period:a.length/speed+9+.72});
  function sample(t,rain=0){
    for(const o of [a,b]){
      paths.stroll(o,arrival+t,rain);
      street.visit(o,arrival+t);
    }
    for(const o of [a,b])street.talk(o);
    return [a.who.look.social,b.who.look.social];
  }
  return {a,b,sample,arrival};
}

test('街谈双方先停步，交替开口与应答，告别后分开，时钟跳转不会重复推进',()=>{
  const {a,b,sample,arrival}=neighbours(0,5);
  let last,stopped,signs=[],closest=Infinity;
  const snapshot=()=>[a,b].flatMap(o=>[o.px,o.pz,o.yaw,o.cycle,o.activity,o.who.look.social?.speak]);
  for(let n=-120;n<=720;n++){
    const t=n/60,[x,y]=sample(t);
    if(last){
      for(const [i,o] of [a,b].entries()){
        assert.ok(Math.hypot(o.px-last[i*6],o.pz-last[i*6+1])<.024);
        assert.ok(Math.abs(o.yaw-last[i*6+2])<.048);
      }
    }
    last=snapshot();
    closest=Math.min(closest,Math.hypot(a.px-b.px,a.pz-b.pz));
    if(t>=.16&&t<8.65){
      const feet=[a,b].flatMap(o=>[o.px,o.pz,o.cycle,o.activity]);
      stopped??=feet;assert.deepEqual(feet,stopped);
      assert.ok(!a.activity&&!b.activity&&x.focus>.99&&y.focus>.99);
      assert.ok(!x.speak||!y.speak);
      const speaker=x.speak?'a':y.speak?'b':null;
      if(speaker&&speaker!==signs.at(-1))signs.push(speaker);
    }
  }
  assert.ok(closest>.84&&closest<.97);
  assert.ok(!a.who.look.social&&!b.who.look.social);
  assert.deepEqual(signs,['a','b','a']);
  sample(3.024);const expected=snapshot();
  sample(31817.34);sample(3.024,1);
  assert.deepEqual(snapshot(),expected);
  assert.ok(Number.isFinite(arrival));
});

test('晚辈空手才拱手，持物与雨伞的手不会被打招呼的动作抢走',()=>{
  const {a,sample}=neighbours(0,5);
  const open=sample(-.13)[0];
  assert.equal(open.left.curl,1);
  const arms=pose(a,0);
  assert.ok(arms.hand(0).distanceTo(arms.hand(1))<.091);
  a.who.look.market=true;
  const occupied=sample(-.13,1)[0];
  assert.ok(a.cover);
  assert.equal(occupied.left.weight+occupied.right.weight+occupied.greet,0);
  const {point}=pose(a,0);
  for(const [i,id] of [gait.bone.bag,gait.bone.cover].entries()){
    const palm=point(gait.bone.hand+i,(2*i-1)*.183,gait.shoulder-gait.upper-gait.lower-.082,.01);
    assert.ok(point(id).distanceTo(palm)<1e-6);
  }
});

test('迎面相逢只与一人打招呼，错开回礼，隔着桥面或远处同向走不配对',()=>{
  const a=person(1,0),b=person(2,5),c=person(4,1);
  function place(o,x,angle){
    o.length=40;o.x=x;o.angle=angle;o.phase=(.5-2.37*o.speed/o.length)*.5;
  }
  place(a,0,0);place(b,1.22,pi);place(c,1.72,pi);
  const list=[a,b,c],arrange=street.greetings(list);
  function sample(t){
    arrange(t);
    for(const o of list)paths.stroll(o,t,0);
    for(const o of list)if(o.neighbour)street.passing(o,t);
    return list.map(o=>o.who.look.social?.greet||0);
  }
  const first=sample(1.52);
  assert.equal(a.neighbour,b);assert.equal(b.neighbour,a);assert.equal(c.neighbour,null);
  assert.ok(first[0]>.9&&first[1]<.1);
  assert.ok(sample(2.1)[1]>.25);
  assert.deepEqual(sample(3.18),[0,0,0]);
  sample(226);assert.deepEqual(sample(1.52),first);
  b.floor=2.29;c.angle=0;
  street.greetings(list)(1.52);
  assert.ok(list.every(o=>!o.neighbour));
});

test('并肩时边走边聊，先后回应，前后排队和超车时不扭头攀谈',()=>{
  const a=person(1,0),b=person(2,1);
  const list=[a,b],match=street.greetings(list);
  for(const o of list){o.length=40;o.phase=.25}
  b.x=1.21;
  function sample(t){
    match(t);
    for(const o of list)paths.stroll(o,t,0);
    for(const o of list)if(o.neighbour)street.passing(o,t);
  }
  let first,second;
  for(let n=0;n<228;n++){
    const t=n/60;
    sample(t);
    assert.equal(a.neighbour,b);assert.equal(b.neighbour,a);
    for(const o of list){
      const s=o.who.look.social;
      assert.equal(s.greet,0);
      assert.equal(o.activity,1);
      assert.ok(Math.abs(o.pz-t*o.speed)<1e-10);
      if(s.speak>.15){
        assert.equal(o.neighbour.who.look.social.speak,0);
        if(o.reply)second=o;else first=o;
      }
    }
    if(n===60)assert.ok(a.action.yaw>.5&&b.action.yaw<-.5);
  }
  assert.ok(first&&second&&first!==second);
  b.x=0;b.z=1.16;street.greetings(list)(.8);
  assert.equal(a.neighbour,null);
  b.x=1.13;b.z=0;b.speed=a.speed+.4;street.greetings(list)(.8);
  assert.equal(a.neighbour,null);
});

test('行人避开两人交谈的空当，交谈结束后重新开放通道',()=>{
  const {a,b,sample}=neighbours(2,4),solve=paths.lanes(),p=person(21,0);
  p.angle=Math.atan2(.661,-.444);p.phase=.25;
  sample(4);
  paths.stroll(p,0,0);
  assert.equal(a.space.solid,1);
  solve([a,b,p,a.space]);
  assert.ok(Math.hypot(p.px,p.pz)>.59);
  for(const o of [a,b])assert.ok(Math.hypot(o.px-p.px,o.pz-p.pz)>.64);
  sample(12);assert.equal(a.space.solid,0);
  paths.stroll(p,0,0);solve([a,b,p]);
  assert.ok(Math.hypot(p.px,p.pz)<.001);
});

test('巡游选取正要开口的一组，切换镜头不会重排街角的人和时钟',()=>{
  const area={w:95,d:123,id:3};
  for(let town=0;town<272;town++){
    const spots=street.corners(area,town);
    assert.deepEqual(street.view(area,town,0),spots[0]);
    for(let k=0;k<120;k++){
      const t=k*.213,spot=street.view(area,town,t);
      const u=(t+spot.offset+spot.period+1.28)%spot.period-1.28;
      const slowest=1.04*people.cast[6].pace;
      assert.ok(u>=-1.28&&u+.86<spot.period-spot.length/slowest-.72);
    }
    assert.deepEqual(street.view(area,town,0),spots[0]);
  }
  assert.equal(street.corners({w:26,d:121},0).length,0);
});

test('双排市集沿长街相迎，街尾顺着弯道走，折返时不隔着摊位招手',()=>{
  for(const western of [false,true]){
    const area={w:84,d:52,id:2};
    const row=market.rows(area,{builders:true,western});
    const spots=street.corners(area,9,row);
    assert.equal(spots.length,4);
    assert.ok(spots.every(p=>p.x-p.length/2>0&&Math.abs(p.z)<-row.z-2));
    assert.deepEqual(street.view(area,9,0,row),spots[0]);
    const walkers=Array.from({length:Math.ceil(row.length*.63)},(_,i)=>({
      ...person(i+12,i%8),length:row.length,phase:i*.618%1,floor:row.floor
    }));
    paths.circuit(walkers.slice());
    const match=street.greetings(walkers),solve=paths.lanes();
    let turns=0,notices=0;
    for(let k=0;k<60*31;k++){
      const t=k/60;
      match(t);
      for(const o of walkers)paths.stroll(o,t,0);
      solve(walkers);
      for(const o of walkers){
        if(o.neighbour)street.passing(o,t);
        if(o.who.look.bend>1){
          turns++;
          assert.ok(!o.who.look.social?.greet);
        }
        if(o.who.look.social?.greet>.4)notices++;
        if(o.last){
          assert.ok(Math.hypot(o.px-o.last.x,o.pz-o.last.z)<.082);
          assert.ok(Math.cos(o.yaw-o.last.yaw)>.99);
          assert.ok(o.cycle>o.last.cycle);
        }
        o.last={x:o.px,z:o.pz,yaw:o.yaw,cycle:o.cycle};
      }
    }
    assert.ok(turns>0&&notices>0);
  }
});

function shop(kind,other,angle,sizeA=1,sizeB=1,nextKind){
  const sell=person(46,kind,'sell',sizeA),buy=person(53,other,'buy',sizeB);
  const c={sell,buy,goods:2,corner:true};
  const list=[sell,buy];
  if(nextKind!=null){
    c.next=person(54,nextKind,'buy',.96);
    list.push(c.next);
  }
  for(const o of list){
    const z=o===sell?-.67:.67;
    o.x=7+.175*Math.cos(angle)+Math.sin(angle)*z;
    o.z=8-.175*Math.sin(angle)+Math.cos(angle)*z;
    o.stall=o===sell?angle:angle+pi;o.counter=c;o.length=6.8;
  }
  market.open(c);
  function sample(time){
    for(const o of list){
      paths.stroll(o,time,1);market.browse(o,time);
    }
    for(const o of list)market.trade(o);
  }
  const at=t=>t/c.tempo-c.offset;
  return {sell,buy,c,at,sample};
}
test('摊位按真实交接动作发声，买卖双方只响一次，问价时没有钱货声',()=>{
  for(const id of [0,1,2]){
    const {sell,buy,c,sample}=shop(4,0,.42,1,1,3);
    c.goods=id;market.open(c);
    const ctx={scenic:true,distance:.01,pitch:.14,view:{width:.013},
      uniforms:{localAir:{value:{y:0,w:0}},night:{value:0}}};
    const cues=[];
    const listener=sound.create(ctx,{street(){},play(k,g,p){if(k!=='earth')cues.push([k,Math.sign(p)])}});
    for(const turn of [0,3]){
      cues.length=0;
      for(let i=0;i<390;i++){
        const time=c.period*turn-c.offset+i/30;
        sample(time);
        listener.begin(time);
        listener.market({x:0,z:0,w:95,d:95},0,0,0);
        for(const o of [sell,buy,c.next])listener.person(o.who,o.cycle,o.activity,o===sell?1:-1,0,4,false);
        listener.finish();
      }
      const parcel=id===0?[['pot',-1],['pot',1]]:[['cloth',1],['cloth',-1],['basket',1]];
      assert.deepEqual(cues,turn?[]:[['coins',1],...parcel,['basket',-1]]);
    }
  }
});

test('钱串与布囊只有一份，面对不同身高、不同柜台方位时换手不跳动',()=>{
  for(const [a,b,angle] of [[0,1,0],[3,6,1.71],[6,3,-2.66],[5,4,pi],[4,7,-.474]]){
    const {sell,buy,c,at,sample}=shop(a,b,angle,1.066,.951);
    for(const [key,joint,t] of [['cash',gait.bone.panier,3.85],['goods',gait.bone.load,6.43]]){
      const points=[];
      for(const delta of [-.00001,.00001]){
        const time=at(t+delta);
        sample(time);
        assert.ok(!buy.cover&&!sell.cover);
        assert.equal(sell.who.look.social.left.curl,1);
        assert.equal(buy.who.look.social.right.curl,1);
        const holders=[sell,buy].filter(o=>o.who.look.social[key]);
        assert.equal(holders.length,1);
        assert.equal(holders[0],(delta>0)===(key==='goods')?buy:sell);
        const {point}=pose(holders[0],time);
        const center=point(joint);
        points.push(center,point(joint,.054,-.021,.033));
        assert.ok(Math.hypot(center.x-7,center.z-8)<.14);
        for(const [i,o] of [sell,buy].entries()){
          const {hand}=pose(o,time);
          assert.ok(Math.abs(hand(i).distanceTo(center)-.066)<.002,'手心应扣在提绳上');
        }
      }
      assert.ok(points[0].distanceTo(points[2])<1e-6&&points[1].distanceTo(points[3])<1e-6);
    }
    sample(at(4)+3*c.period);
    assert.ok(sell.who.look.social.goods);
    assert.ok(!buy.who.look.social.cash&&!sell.who.look.social.cash);
    sample(at(7)+3*c.period);
    assert.ok(!buy.who.look.social.goods&&sell.who.look.social.goods);
  }
});
test('收钱转为取货时手腕连续，提绳换手前后指节逐渐收放',()=>{
  for(const [a,b] of [[6,4],[4,7],[0,5],[3,1]]){
    const {sell,buy,at,sample}=shop(a,b,.62,.951,1.066);
    const previous=[];
    for(let j=0;j<=540;j++){
      const time=at(j/60);
      sample(time);
      for(const [i,o] of [sell,buy].entries()){
        const {hand,joints}=pose(o,time),p=hand(i);
        const rotation=new T.Quaternion().setFromRotationMatrix(joints[gait.bone.hand+i]);
        const {curl}=i?o.who.look.social.right:o.who.look.social.left;
        const last=previous[i];
        if(last){
          assert.ok(p.distanceTo(last.p)<.041);
          assert.ok(rotation.angleTo(last.rotation)<.17);
          assert.ok(Math.abs(curl-last.curl)<.14);
        }
        previous[i]={p,rotation,curl};
      }
    }
  }
});

test('顾客带着货物离柜，提篮收好货物，绕回摊前，重访不漂移',()=>{
  const {buy,sell,c,at,sample}=shop(3,1,.76);
  let last,lastAngle,furthest=0,basket=false;
  for(let j=-1;j<Math.ceil(c.period*60)+2;j++){
    const time=j/60;
    sample(time);
    const position=new T.Vector3(buy.px,buy.level,buy.pz);
    if(last){
      assert.ok(position.distanceTo(last)<.023);
      assert.ok(Math.abs(Math.sin(buy.yaw-lastAngle))<.091);
    }
    assert.equal(sell.px,sell.x);assert.equal(sell.pz,sell.z);
    last=position;lastAngle=buy.yaw;
    furthest=Math.max(furthest,Math.hypot(buy.px-buy.x,buy.pz-buy.z));
    if(buy.tradeTime>11.944&&buy.tradeTime<12.06){
      const {point}=pose(buy,time);
      const centre=point(gait.bone.bag,.121,-.22,0);
      const knot=point(gait.bone.load);
      assert.ok(knot.distanceTo(centre)<.073);
      basket=true;
    }
  }
  assert.ok(basket&&furthest>2.5);
  sample(at(1));
  assert.equal(buy.activity,0);
  assert.ok(sell.who.look.social.speak>0);
  assert.equal(buy.who.look.social.speak,0);
});

test('摊前两人轮候，钱货只交给当值顾客，预测路线与实际进退一致',()=>{
  for(const [kind,nextKind] of [[1,6],[5,0]]){
    const {buy,sell,c,at,sample}=shop(3,kind,-1.57,1,1,nextKind);
    const both=[buy,c.next],last=[];
    const preview=both.map(o=>({...o,who:{...o.who,look:{}}}));
    for(let k=0;k<Math.ceil(c.period*60*4);k++){
      const time=k/60;
      sample(time);
      assert.ok(Math.hypot(buy.px-c.next.px,buy.pz-c.next.pz)>.78);
      for(const [i,o] of both.entries()){
        const f=preview[i];
        o.trajectory(f,time);
        assert.equal(f.px,o.px);assert.equal(f.pz,o.pz);
        if(last[i]){
          const {x,z,yaw,cycle}=last[i],angle=o.yaw-yaw;
          assert.ok(Math.hypot(o.px-x,o.pz-z)<.024);
          assert.ok(Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))<.099);
          assert.ok(Math.abs(o.cycle-cycle)<.043);
        }
        last[i]={x:o.px,z:o.pz,yaw:o.yaw,cycle:o.cycle};
      }
    }
    for(const n of [0,1,2,3,4,205,0]){
      const active=both[n%2],waiting=both[1-n%2];
      sample(at(3.59)+n*c.period);
      assert.equal(sell.customer,active);
      assert.equal(active.activity,0);
      assert.ok(!waiting.who.look.social.cash);
      assert.equal(!!active.who.look.social.cash,n%4!==3);
      sample(at(7.12)+n*c.period);
      const previous=waiting.who.look.social.goods;
      if(n%4===0)assert.ok(!previous);
      else{
        assert.equal(previous.stowed,1);
        const {point}=pose(waiting,at(7.12)+n*c.period);
        const base=point(gait.bone.load,0,-.163,0);
        assert.ok(base.distanceTo(point(gait.bone.bag,.121,-.376,0))<1e-6);
      }
      assert.equal(!!active.who.look.social.goods,n%4!==3);
      assert.equal(!!sell.who.look.social.goods,n%4===3);
    }
  }
});

test('酒陶、布帛与粮袋都有提绳，交接前后材质一致，三档网格对齐柜面',()=>{
  const {Accessory,fabric}=require('../src/world/people/mesh.js')(T);
  const gear=require('../src/world/people/cargo.js')(gait.bone,fabric,gait.grips);
  for(const [id,kind] of ['jug','silk','bag','jug','bag','bag'].entries()){
    const {c,sell,buy}=shop(0,5,1.1);
    c.goods=id;market.open(c);
    const ware=sell.who.look.ware;
    assert.equal(ware,buy.who.look.ware);
    assert.equal(ware.item,kind);
    const prop=people.extras.find(p=>p.goods===kind);
    for(let lod=0;lod<3;lod++){
      const batch=new Accessory(lod);
      gear.props(batch,prop);
      const g=batch.finish();
      g.computeBoundingBox();
      assert.ok(Math.abs(g.boundingBox.min.y+.163)<.002);
      assert.ok(g.boundingBox.max.y>-.018);
      assert.ok(g.attributes.joint.array.every(k=>k===gait.bone.load));
      for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite));
      if(kind==='silk'){
        // The cords and spirals alone can still produce a plausible
        // bounding box when the two cylinders of cloth collapse.
        const {position,tailor}=g.attributes,tri=new T.Triangle();
        let cloth=0;
        for(let i=0;i<g.index.count;i+=3){
          if(tailor.getX(g.index.getX(i))!==fabric.coat.type)continue;
          tri.setFromAttributeAndIndices(position,g.index.getX(i),g.index.getX(i+1),g.index.getX(i+2));
          cloth+=tri.getArea();
        }
        assert.ok(cloth>.08,'绢卷布面 '+cloth+' m²');
      }
    }
  }
});
