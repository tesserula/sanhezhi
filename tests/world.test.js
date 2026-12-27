// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const Han=require('../src/game.js'),world=require('../src/world/geography.js'),plans=require('../src/world/cities/plans.js');
const campaign=Han.create(),geo=world.create();
const original=JSON.stringify(campaign);
const near=(a,b,tolerance,message)=>assert.ok(Math.abs(a-b)<=tolerance,message+' '+a+' / '+b);
const locate=(t,x,z)=>({x:t.x+x*t.co+z*t.si,z:t.z+z*t.co-x*t.si});
test('外围实测地形与战役共用投影，山地、半岛、海洋和旧图边缘连续',()=>{
  const {outer}=geo;
  assert.equal(outer.step,4);
  assert.ok(outer.streams.length>100);
  for(const [name,lon,lat,min,max] of [
    ['恒河以南',78,21,100,850],['伊朗高原',53,32,950,2400],['阿尔卑斯山',8,46.5,1700,4400],
    ['喜马拉雅山',86.92,27.98,5700,9000],['黑海',34,43,0,0],['波斯湾',51,26,0,0],
    ['孟加拉湾',88,15,0,0],['地中海',18,35,0,0],['西太平洋',150,33,0,0]
  ]){
    const {x,z}=world.project(lon,lat),h=geo.base(x,z),pt=world.coordinates(x,z);
    assert.ok(x>=outer.west&&x<=outer.east&&z>=outer.north&&z<=outer.south,name);
    assert.ok(h>=min&&h<=max,name+' '+h);
    assert.equal(geo.shore(x,z)<0,max===0,name);
    near(pt.lon,lon,1e-6,name);near(pt.lat,lat,1e-6,name);
  }
  for(let i=1;i<60;i++){
    const x=i*world.W/60,z=i*world.H/60;
    for(const u of [0,world.W])near(geo.base(u-.0001,z),geo.base(u+.0001,z),1,'东西接缝');
    for(const v of [0,world.H])near(geo.base(x,v-.0001),geo.base(x,v+.0001),1,'南北接缝');
  }
});
test('天下镜头限制视野长边，俯仰和旋转后的四角始终落在地形内',()=>{
  const framing=require('../src/world/framing.js');
  const {west,north,east,south}=geo.outer;
  for(const aspect of [.41,.7,1,1.6,1920/890,3.6]){
    for(const span of [480,1500,1e6])for(const pitch of [.128,.56,1.18,1.57]){
      for(let i=0;i<24;i++)for(const x of [-1e6,1e6])for(const z of [-1e6,1e6]){
        const yaw=i*Math.PI/12,view={x,z,yaw,width:span,elevation:pitch};
        const {tangent}=framing.constrain(view,aspect,geo.outer);
        const {width,elevation}=view;
        assert.ok(Math.max(width,width/aspect)<=3840.0001);
        // Independent ray-plane intersection from the camera position.
        const d=.5*width/aspect/tangent,sy=Math.sin(yaw),cy=Math.cos(yaw);
        const s=Math.sin(elevation),c=Math.cos(elevation);
        for(const near of [-1,1])for(const side of [-1,1])for(const height of [-100,100]){
          const v=near*tangent,length=(d*s+height)/(s+c*v);
          assert.ok(length>0);
          const down=d*c-length*(c-s*v),across=length*tangent*side*aspect;
          const u=view.x+sy*down+cy*across,w=view.z+cy*down-sy*across;
          assert.ok(u>west&&u<east&&w>north&&w<south,JSON.stringify({view,aspect,u,w}));
        }
      }
    }
  }
  const close={...geo.towns[0],elevation:.173,yaw:.6,width:.2};
  const before={...close};
  framing.constrain(close,1.8,geo.outer);
  assert.deepEqual(close,before);
});
test('舆图与政略、兰伯特投影和城名一致',()=>{
  assert.deepEqual([geo.W,geo.H],[3840,3456]);
  assert.equal(geo.towns.length,272);
  assert.equal(new Set(geo.towns.map(t=>t.name)).size,272);
  assert.equal(new Set(geo.towns.map(t=>t.region)).size,22);
  for(const t of geo.towns){
    const c=campaign.cities[t.id];
    assert.equal(t.name,c.name);assert.equal(Han.scenario(campaign.scenarioId).owners[t.id],c.f);
    near(t.x,c.x*geo.W/100,1e-8,t.name);
    near(t.z,c.y*geo.H/100,1e-8,t.name);
    const p=world.project(t.lon,t.lat);
    near(t.x,p.x,.00006,t.name);near(t.z,p.z,.00006,t.name);
    const value=world.coordinates(t.x,t.z);
    near(t.lon,value.lon,.000001,t.name);near(t.lat,value.lat,.000001,t.name);
    assert.ok(t.x>geo.outer.west&&t.z>geo.outer.north&&t.x<geo.outer.east&&t.z<geo.outer.south);
    assert.ok(t.modern&&t.alias);
  }
});
test('双层局部高程与山川观景点无空值',()=>{
  const a=geo.raw.survey;
  assert.equal(a.size,353);assert.equal(a.step,16);
  assert.equal(a.samples,a.sites.reduce((n,o)=>n+o.size**2,0));
  assert.equal(a.samples,64695088);
  assert.equal(a.sites.filter(s=>s.step===32).length,72);
  assert.equal(a.sites.filter(s=>s.step===16).length,232);
  assert.ok(a.sites.every(s=>s.size===22*s.step+1));
  assert.equal(geo.vistas.length,36);assert.equal(a.sites.length,304);
  for(const p of [...geo.vistas,...geo.towns]){
    geo.configure(p.x,p.z,6);
    assert.ok(geo.station);
    assert.ok(geo.elevation(p.x,p.z)>=1);
    if(p.w)near(p.elev,geo.elevation(p.x,p.z),.001,p.name);
  }
  for(const [n,low] of [['华山',1600],['太白山',3300],['泰山主峰',1380]]){
    const t=geo.vistas.find(t=>t.name===n);geo.configure(t.x,t.z,5);
    assert.ok(geo.elevation(t.x,t.z)>low);
  }
  geo.configure(1700,1800,3000);
  assert.equal(geo.panel,null);assert.equal(geo.station,null);
  assert.ok(a.resident<=3);
});
test('304 张高程图按需解码，任意顺序读取一致且只常驻三张',()=>{
  const a=geo.raw.survey;
  const first=a.read(a.sites[0]);
  for(const o of a.sites.slice().reverse()){
    const grid=a.read(o);
    assert.equal(grid.length,o.size*o.size);
    assert.ok(grid[grid.length>>1]>=1);
    assert.ok(a.resident<=3);
  }
  const again=a.read(a.sites[0]);
  assert.notEqual(first,again);assert.deepEqual(first,again);
});
test('272 座城墙均在陆上，基座连续、道路主门可用、各城区不越界',()=>{
  for(const t of geo.towns){
    const a=plans.plan(t);
    assert.ok(a.inside(0,0),t.name);
    assert.equal(a.gates.filter(g=>g.main).length,4,t.name);
    for(const w of [1.55,16,38,222]){
      geo.configure(t.x,t.z,w);
      for(const e of a.walls)for(let i=0;i<=10;i++){
        const p=locate(t,world.mix(e.a[0],e.b[0],i*.1)/1000,world.mix(e.a[1],e.b[1],i*.1)/1000);
        near(t.elev,geo.elevation(p.x,p.z),.6,t.name+' 离地');
        if(w===1.55)assert.ok(geo.shore(p.x,p.z)>.028,t.name+' 临水');
      }
    }
    for(const d of a.districts){
      for(const i of [-1,1])for(const j of [-1,1])assert.ok(a.inside(d.x+d.w*.5*i,d.z+d.d*.5*j),t.name);
      for(const q of a.districts)if(q!==d)assert.ok(Math.abs(q.x-d.x)>=(d.w+q.w)/2||Math.abs(q.z-d.z)>=(d.d+q.d)/2,t.name);
    }
  }
});
test('关键城制和城门方位',()=>{
  const count=name=>plans.plan(geo.towns.find(t=>t.name===name)).gates.length;
  assert.equal(count('长安'),12);assert.equal(count('洛阳'),12);assert.equal(count('邺城'),7);
  const cd=plans.plan(geo.towns[8]),ye=plans.plan(geo.towns[3]);
  const capital=plans.plan(geo.towns[1]),luo=plans.plan(geo.towns[2]);
  assert.equal(cd.gates.length,16);assert.equal(luo.links.length,1);
  assert.equal(capital.gates[1].title,'安门');
  near(capital.area,36,.02,'长安城面积');
  const wy=capital.districts[0];
  assert.deepEqual([wy.title,wy.w,wy.d],['未央宫',2250,2150]);
  assert.ok(wy.x<0&&wy.z>0);
  const cang=capital.ponds[0];
  assert.ok(cang.built&&cang.x<wy.x&&cang.z>wy.z);
  assert.deepEqual(cang.rim.map(([x,z],i,a)=>Math.hypot(x-a[(i+1)%a.length][0],z-a[(i+1)%a.length][1])),[126,87,934,373,1060,460]);
  const wu=plans.plan(geo.towns[99]);
  assert.deepEqual([wu.gates.length,wu.canals.length*2],[8,8]);
  assert.ok(cd.divider<0);assert.ok(ye.cross<0);
  assert.equal(ye.districts.find(d=>d.kind==='terraces').x<0,true);
  assert.deepEqual([0,1,2,3].map(i=>plans.plan(geo.towns[2]).gates.filter(g=>g.side===i).length),[4,3,2,3]);
});
test('城门、分区、水巷、池苑与巡游用同一份城图',()=>{
  const a=geo.towns.map(plans.plan);
  assert.ok(a.every(p=>p.assigned));
  assert.equal(a.filter(p=>p.special).length,73);
  assert.equal(a.filter(p=>p.moat).length,35);
  assert.equal(a.flatMap(p=>p.districts).length,911);
  assert.equal(a.flatMap(p=>p.gates).length,1240);
  for(const p of a)assert.equal(new Set(p.districts.map(d=>d.title)).size,p.districts.length);
  assert.equal(a.flatMap(p=>p.gates).filter(g=>g.name).length,31);
  assert.equal(a.flatMap(p=>p.spans).length,367);
  assert.equal(a.flatMap(p=>p.ponds).length,20);
  for(const p of a){
    for(const g of p.gates)assert.ok(g.title&&p.gates[g.id]===g);
    for(const c of p.canals){
      assert.ok(c.to>c.from&&c.width>=9);
      assert.ok(p.spans.some(s=>!s.outer&&(c.axis?s.x:s.z)===c.at));
    }
    for(const o of p.ponds){
      const d=p.districts[o.index];
      assert.ok(d.ponds.includes(o));
      for(const [x,z] of o.rim){
        assert.ok(Math.abs(o.ox+x)<d.w*.5&&Math.abs(o.oz+z)<d.d*.5,o.title);
      }
    }
  }
});
test('610 条驿道双向可走、接入主城门且不切过第三座城',()=>{
  assert.equal(geo.tracks.length,610);
  assert.equal(new Set(Han.roads.map(r=>r.join('/'))).size,610);
  for(const route of geo.tracks){
    assert.equal(route,geo.track(route.b,route.a));
    assert.ok(route.total>0);
    for(const [id,p] of [[route.a,route.point(0)],[route.b,route.point(route.total)]]){
      const t=geo.towns[id],gates=plans.plan(t).gates.filter(g=>g.main).map(g=>locate(t,g.x/1000,g.z/1000));
      assert.ok(gates.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<.001),t.name);
      const plan=plans.plan(t);
      for(let u=.02;u<Math.min(6,route.total*.5);u+=.04){
        const v=route.sample(id===route.a?u:route.total-u),x=(v.x-t.x)*1000,z=(v.z-t.z)*1000;
        assert.ok(!plan.inside(x*t.co-z*t.si,x*t.si+z*t.co),t.name+' 驿道折返穿城');
      }
    }
    for(let i=0;i<route.total;i+=.53){
      const p=route.point(i),t=geo.nearest(p.x,p.z);
      assert.ok(Number.isFinite(p.y+p.s+p.angle));
      if(t.id!==route.a&&t.id!==route.b)assert.ok(geo.townDistance(t,p.x,p.z)>-.01,t.name);
      const water=p.x<0||p.z<0?geo.outer.wet(p.x,p.z):
        geo.raw.coast[Math.round(p.x)+(1+geo.W)*Math.round(p.z)]>1;
      assert.equal(water,p.sailing,t.name);
    }
  }
});
test('关楼、栈道和城门道路坐标相符',()=>{
  const passes=geo.vistas.filter(o=>o.heading!=null);
  assert.equal(passes.length,8);
  for(const a of passes){
    const route=geo.road(a.x,a.z,.002);
    assert.ok(route&&route.distance<.001,a.name);
    assert.ok(Math.cos(a.heading-route.angle)>.998,a.name);
    geo.configure(a.x,a.z,.24);
    const h=geo.elevation(a.x,a.z);
    if(a.name==='褒斜道')assert.equal(geo.river(a.x,a.z).line.name,'褒水');
    else for(let i=0;i<8;i++){
      near(geo.elevation(a.x+.014*Math.sin(i),a.z+.014*Math.cos(i)),h,.08,a.name);
    }
  }
  geo.configure(1700,1800,3000);
  assert.deepEqual(geo.track(1,18).bridges.map(o=>geo.rivers[o.riverId].name),['灞水']);
});
test('三峡横断面不继承岸坡，长江过峡水位不逆升',()=>{
  let level=Infinity;
  for(const i of [11,10,12]){
    const a=geo.vistas[i];
    geo.configure(a.x,a.z,5);
    const r=geo.river(a.x,a.z,3);
    assert.equal(r.line.name,'长江');
    const elevation=f=>geo.elevation(r.x+Math.cos(r.angle)*r.width*f,
      r.z-Math.sin(r.angle)*r.width*f);
    const center=elevation(0);
    assert.ok(center<=level+.5,a.name);
    level=center;
    for(const d of [.1,.3,i===10?.5:.41]){
      near(elevation(-d),center,.35,a.name+' 左岸');
      near(elevation(d),center,.35,a.name+' 右岸');
    }
    for(let d=-1.5;d<=1.5;d+=.125){
      const p=r.line.sample(r.s+d);
      near(geo.elevation(p.x,p.z),center,1.1,a.name+' 纵向');
    }
  }
});
test('水系、渡口、桥梁和驿道相交',()=>{
  assert.equal(geo.rivers.length,233);
  for(const name of ['长江','黄河','淮水','汉水','郫江','检江','洛水','秦淮'])assert.ok(geo.rivers.some(r=>r.name===name),name);
  assert.equal(geo.crossings.length,479);
  assert.equal(geo.crossings.filter(b=>b.ferry).length,268);
  for(const [i,n] of [[8,'太湖'],[9,'洞庭湖'],[32,'天池']]){
    const p=geo.vistas[i];
    assert.equal(geo.lake(p.x,p.z)?.name,n);
    assert.ok(geo.shore(p.x,p.z)<0);
  }
  assert.ok(!geo.lakes.some(l=>['松花湖','洪泽湖','高邮湖'].includes(l.name)));
  const south=geo.towns[6],north=geo.towns[76];
  const hanshui=geo.river((south.x+north.x)*.5,(south.z+north.z)*.5);
  assert.ok(hanshui.line.name==='汉水'&&south.z>hanshui.z&&hanshui.z>north.z);
  for(const b of geo.crossings){
    const r=geo.rivers[b.riverId].sample(b.at),p=geo.tracks[b.roadId].sample(b.s);
    near(r.x,b.x,.00001,'水路横坐标');near(r.z,b.z,.00001,'水路纵坐标');
    near(p.x,b.x,.00001,'陆路横坐标');near(p.z,b.z,.00001,'陆路纵坐标');
  }
  assert.equal(JSON.stringify(campaign),original);
});

test('海东、三韩、倭地各有地方城图，海峡三段航线与海岸、船队和陆路分离',()=>{
  const seat=name=>geo.towns.find(t=>t.name===name);
  const local=geo.towns.filter(t=>plans.plan(t).eastern);
  assert.equal(local.length,12);
  assert.equal(local[0].id,229);
  assert.equal(local.filter(t=>t.kind==='yayoi').length,6);
  for(const [name,spot] of [['沃沮','鱼盐场'],['伯济','汉水大屋'],['目支','苏涂祭场'],['狗邪','铁市'],
    ['一支','原之辻大屋'],['奴国','铜器工房'],['吉野里','北内郭祭殿']]){
    const town=seat(name),p=plans.plan(town);
    assert.ok(p.districts.some(a=>a.title===spot&&a.role),name);
    geo.configure(town.x,town.z,1.6);
    assert.equal(geo.station.name,name);
  }
  assert.equal(geo.tracks.filter(t=>t.sea).length,3);
  assert.equal(Han.crossesSea(seat('一支').id,seat('狗邪').id),false);
  for(const [a,b] of [['狗邪','对马'],['对马','一支'],['一支','末卢']]){
    const i=seat(a).id,j=seat(b).id,line=geo.track(i,j),{start,end}=line.sea;
    assert.ok(Han.crossesSea(i,j)&&Han.crossesSea(j,i));
    assert.ok(start>0&&end-start>20&&end<line.total);
    assert.ok(!line.point(0).sailing&&!line.point(line.total).sailing);
    for(let s=start+.05;s<end;s+=.1){
      const p=line.point(s);
      assert.ok(p.sailing&&p.y===0);
      assert.ok(geo.raw.coast[Math.round(p.x)+(1+geo.W)*Math.round(p.z)]>1);
      assert.equal(geo.road(p.x,p.z,.01),null);
    }
  }
});

test('六个西部区域的城图、近景和两条西行路线可用',()=>{
  const framing=require('../src/world/framing.js');
  const western=geo.towns.filter(t=>plans.plan(t).western);
  assert.equal(western.length,31);
  assert.deepEqual([...new Set(western.map(t=>t.region))],['西域','中亚','犍陀罗','天竺','安息','大秦']);
  for(const t of western){
    const p=plans.plan(t);
    assert.equal(p.districts.length,4);
    assert.ok(p.districts.every(d=>d.role&&d.title));
    const view={x:t.x,z:t.z,yaw:.57,elevation:.39,width:.11};
    framing.constrain(view,1.7,geo.outer);
    assert.deepEqual([view.x,view.z,view.width],[t.x,t.z,.11]);
    geo.configure(view.x,view.z,view.width);
    assert.equal(geo.station.name,t.name);
    assert.equal(geo.panel.id,t.id);
  }
  const index=n=>geo.towns.find(t=>t.name===n).id;
  for(const chain of ['玉门 交河 龟兹 疏勒 撒马尔罕 布哈拉 木鹿 百门城 拉伽 埃克巴坦那 泰西封 哈特拉 帕尔米拉',
    '阳关 楼兰 于阗 疏勒 巴克特拉 迦毕试 富楼沙 呾叉始罗 秣菟罗 毗提舍 波坦']){
    const ids=chain.split(' ').map(index);
    for(let i=1;i<ids.length;i++){
      const path=geo.track(ids[i-1],ids[i]);
      assert.ok(path&&!path.sea);
      const view={...path.point(path.total/2),width:.12,elevation:.43,yaw:.2};
      framing.constrain(view,1.6,geo.outer,true);
      assert.equal(view.width,.12);
    }
  }
});
