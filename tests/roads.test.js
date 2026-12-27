// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../src/game.js');
const geo=require('../src/world/geography.js').create();
const sites=require('../data/live-sites.js');
const {chengduSimulation}=require('../src/campaign/simulation.js');
const {chengduWorks}=require('../src/city/works.js');
const {liveRoads,liveRoadSurvey}=require('../src/city/roads.js');
const survey=liveRoadSurvey(geo),atlas=liveRoads(survey),{curves}=atlas;
const land=chengduWorks(sites[8]),district=atlas.district(land);
const empty=district.plan([]),start=empty.snap({x:-690,z:-2020});
const end={x:-361,z:-2052},style={mode:'arc',control:{x:-565,z:-2258}};
const plain=({x,z})=>({x,z});
const cities=G.create().cities.map((c,i)=>({...c,x:G.atlas.places[i].x,y:G.atlas.places[i].z}));
function game(save,player=0){
  let value;
  const sim=chengduSimulation(data=>{value=data},{legacyEdits:true});
  function send(type,opts={}){
    value=null;sim.receive({type,...opts});return value;
  }
  const init=send('init',{cities,links:G.neighbors,save,sites,survey,player});
  send('building',{value:true});
  const build=(k,a,b,style)=>send('construct',{k,a:plain(a),b:b&&plain(b),style});
  const read=()=>JSON.parse(send('save').manual);
  return {init,send,build,read};
}
function nearby(q,at,off=0){return atlas.along(q.l,q.at+at,off)}
function shape(road){return curves.shape(road.a,road.b,road.controls)}
const close=(a,b,tolerance=.025)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

test('全图每段官道沿用地形线，河岸与湖岸的 Worker 校验与地图一致',()=>{
  assert.equal(survey.tracks.length,610);
  let checked=0;
  for(const [id,line] of survey.tracks.entries()){
    for(let j=2;j<line.length;j+=2){
      if(line[j]===line[j-2]&&line[j+1]===line[j-1])continue;
      const p=district.local((line[j-2]+line[j])*.5,(line[j-1]+line[j+1])*.5);
      const found=district.official(p,1).find(l=>l.kind==='official'&&l.id===id&&l.peer===j);
      const sea=survey.ferries[id];
      if(sea&&j>2*sea.first&&j<=2*sea.last){
        assert.equal(found,undefined,'不能把航线当作可接驳的官道');
        continue;
      }
      assert.ok(found,'route '+id+' edge '+j);
      close(atlas.project(p,found).d,0);checked++;
    }
  }
  assert.ok(checked>10000);
  const checkWater=(x,z)=>assert.equal(atlas.waterAt({x:x*1000,z:z*1000}),geo.shore(x,z)<.001);
  for(const l of geo.rivers)for(let i=1;i<l.pts.length;i+=9){
    const p=l.pts[i];checkWater(p.x+p.width*.5,p.z);checkWater(p.x,p.z+p.width);
  }
  for(const l of geo.lakes)checkWater((l.w+l.e)/2,(l.n+l.s)/2);
  // Fractional samples across the Arabian Sea, Persian Gulf and Caspian.
  for(let i=0;i<2000;i++)checkWater(-4897.27+(i*17.31)%4500,-1239.1+(i*73.74)%4290);
});

test('272 城保留通达的初始街坊，新开局不在官道上自动生成院落',()=>{
  let checked=0;
  for(const f of G.factions.keys()){
    const {send}=game(null,f);
    for(const c of cities.filter(c=>c.f===f)){
      const {grid,stats}=send('switch',{id:c.id});
      const plan=atlas.district(chengduWorks(sites[c.id])).plan(grid);
      const net=plan.connect();
      assert.equal(stats.offline,0,c.name);
      assert.ok(grid.every((k,i)=>!k||net.online[i]),c.name);
      assert.ok(plan.lots.every(o=>!plan.nearest(o,27,l=>l.kind==='official')),c.name);
      checked++;
    }
  }
  assert.equal(checked,272);
});

test('610 条官道均可接支路，逐城在支路旁新建里坊',()=>{
  // Sample both banks of each approach. A nearby bridge, river or
  // starter street may rule out the first plot beside a given junction.
  const center={x:0,z:0},routes=new Set(),built=new Set();
  function branch(l,city,region,plan,grid,k){
    const reverse=survey.ends[l.id][1]===city.id;
    for(const d of [300,1200,2200,3600,5300,l.len/2]){
      if(d>=l.len-20)continue;
      const at=reverse?l.len-d:d,a=atlas.along(l,at);
      if(atlas.length(a,center)>15500||!region.legal(a))continue;
      for(const offset of [-160,160]){
        const b=atlas.along(l,at,offset);
        const order=plan.segment(a,b,atlas.roadSpec(k).cost,{},k);
        if(order.error)continue;
        const next=region.plan(grid,[{a:order.l.a,b:order.l.b,k}]);
        for(const side of [-30,30]){
          const p=atlas.along(order.l,110,side),lot=next.plot(p);
          if(lot.error||lot.o.id!==undefined||lot.l.kind!=='road')continue;
          assert.deepEqual(next.connect().open,[true],city.name+' · 官道 '+l.id);
          return {a,b,p};
        }
      }
    }
  }
  for(const f of G.factions.keys()){
    const {send,build}=game(null,f);
    for(const city of cities.filter(c=>c.f===f)){
      const {grid}=send('switch',{id:city.id});
      const region=atlas.district(chengduWorks(sites[city.id])),plan=region.plan(grid);
      const k=[29,1,30,31][city.id%4];
      for(const l of region.official(center,15500)){
        if(l.kind!=='official'||!survey.ends[l.id].includes(city.id))continue;
        if(routes.has(l.id)&&built.has(city.id))continue;
        const site=branch(l,city,region,plan,grid,k);
        if(!site)continue;
        routes.add(l.id);
        if(built.has(city.id))continue;
        send('building',{value:true});
        const road=build(k,site.a,site.b);
        assert.deepEqual(road.open,[true],city.name+' · '+road.msg);
        const lot=build(2,site.p);
        assert.equal(lot.parcels?.[0]?.k,2,city.name+' · '+lot.msg);
        built.add(city.id);
      }
      assert.ok(built.has(city.id),city.name);
    }
  }
  assert.equal(routes.size,610);
  assert.equal(built.size,272);
});

test('分区、设施都须临路，禁止越境、穿墙、占水、重铺、越权和超支',()=>{
  const {send,build,read}=game(),a={x:1800.25,z:-2000.02},b={x:2211.4,z:-2114.43};
  const initial=read();
  for(const k of [2,3,4,5,6,11,13,16,18,20,22,25,27,28])assert.match(build(k,a).msg,/须临路/);
  assert.match(build(1,a,{x:a.x+2,z:a.z}).msg,/8 米/);
  assert.match(build(1,a,{x:500000,z:-2000}).msg,/辖界/);
  assert.match(build(1,{x:0,z:0},{x:300,z:200}).msg,/受保护/);
  assert.match(build(1,{x:-1250,z:650},{x:-1210,z:620}).msg,/水面/);
  assert.match(build(1,start,nearby(start,210)).msg,/已有道路/);
  assert.match(build(1,a,b,{mode:'link'}).msg,/已有道路/);
  assert.match(build(10,start).msg,/保护/);
  send('building',{value:false});
  assert.match(build(1,a,b).msg,/建造模式/);
  send('building',{value:true});send('focus',{value:false});
  assert.match(build(1,a,b).msg,/建造模式/);
  assert.deepEqual(read(),initial);
  const poor=game(JSON.stringify({...initial,gold:2}));
  assert.match(poor.build(1,start,end,style).msg,/府库不足/);
  assert.equal(poor.read().roads.length,0);
});

test('任意荒地独立铺路，路中交叉后接通官道，拆除、重接和撤销在建地块',()=>{
  const {init,send,build,read}=game(),a={x:1800.25,z:-2000.02},b={x:2211.4,z:-2114.43};
  const first=build(1,a,b),road=shape(first.roads[0]);
  assert.deepEqual(first.open,[false]);assert.deepEqual(first.roads[0].a,a);
  assert.deepEqual(first.grid,init.grid);
  assert.equal(first.gold,init.gold-Math.round(atlas.length(a,b)/6));
  const at=atlas.along(road,75,-30);
  assert.equal(build(4,at).builds.length,1);
  const id=init.grid.length;
  assert.equal(send('step',{days:3}).live[id],false);
  assert.match(build(1,atlas.along(road,75,-95),atlas.along(road,75,40)).msg,/建筑/);
  const u=atlas.along(road,250,-100),v=atlas.along(road,250,100);
  assert.deepEqual(build(1,u,v).open,[false,false]);
  const access=empty.nearest(v,3000,l=>l.kind==='official');
  const joined=build(1,v,access);
  assert.deepEqual(joined.open,[true,true,true]);assert.equal(joined.live[id],true);
  assert.equal(joined.stats.ops[4],init.stats.ops[4]+1);
  const mid=atlas.along(shape(joined.roads[2]),210);
  const broken=build(10,mid);
  assert.deepEqual(broken.open,[false,false]);assert.equal(broken.live[id],false);
  assert.equal(build(1,v,access).live[id],true);
  const site=atlas.along(road,148,30);
  assert.equal(build(6,site).builds.length,1);
  assert.equal(build(10,site).builds.length,0);assert.equal(read().parcels.length,1);
});

test('官道两侧可直接规划和建井，沿道路实际距离预报供水并分配户籍',()=>{
  const {init,send,build,read}=game();
  const p=nearby(start,140,-31),q=nearby(start,140,31),far=nearby(start,510,-31);
  assert.equal(build(2,p).builds.length,1);
  assert.equal(build(2,far).builds.length,2);
  assert.equal(build(3,nearby(start,300,31)).builds.length,3);
  const home=init.grid.length;
  const live=send('step',{days:3});
  assert.equal(live.live[home],true);assert.equal(live.stats.offline,0);
  assert.deepEqual(send('well',{a:q,revision:4}).well,{gained:[home],lost:[]});
  assert.equal(build(11,q).builds.length,1);
  const done=send('step',{days:4});
  assert.deepEqual(done.stats.watered,[home]);
  assert.equal(done.stats.homes,init.stats.homes+176);
  assert.equal(send('household',{i:home}).household.length,40);
  assert.equal(read().roads.length,0);
  assert.equal(build(10,p).parcels[0],null);
  assert.ok(build(4,p).parcels[0].k===4);
});

test('弧路按弧长计费，内外弯分别沿切线排屋，整段拆除再接回',()=>{
  const {init,send,build,read}=game();
  const arc=build(1,start,end,style),path=shape(arc.roads[0]);
  assert.ok(path.len>atlas.length(start,end)+80);
  assert.equal(arc.gold,init.gold-Math.round(path.len/6));
  assert.equal(arc.mesh.routes.length,curves.count(path));
  assert.ok(arc.mesh.routes.some(([x,z])=>z<-2120));
  assert.deepEqual(arc.open,[true]);
  assert.match(build(1,start,end,style).msg,/已有道路/);
  const outside=build(2,{x:-681,z:-2091},{x:-376,z:-2107});
  assert.equal(outside.builds.length,8);
  const both=build(3,{x:-633,z:-2055},{x:-415,z:-2061});
  assert.equal(both.builds.length,14);
  const ids=both.builds.map(v=>v.i);
  for(const [j,o] of both.parcels.entries()){
    const q=curves.nearest(o.foot,path),v=curves.pose(path,q.s);
    close(q.d,0);close(o.x+o.front*Math.sin(o.a),o.foot.x);
    close(o.z+o.front*Math.cos(o.a),o.foot.z);
    close(v.dx*Math.sin(o.a)+v.dz*Math.cos(o.a),0);
    for(const other of both.parcels.slice(j+1)){
      assert.ok(atlas.corners(o,-.2).every(c=>!atlas.covers(other,c)),'院墙不得相交');
    }
  }
  assert.equal(new Set(both.parcels.map(o=>o.a)).size,14);
  const middle=curves.pose(path,path.len/2);
  const chord={x:(start.x+end.x)/2,z:(start.z+end.z)/2};
  assert.equal(district.plan(init.grid,arc.roads).target(chord),null);
  assert.equal(read().roads.length,1);
  const done=send('step',{days:4});
  assert.ok(ids.every(i=>done.live[i]));
  assert.ok(done.mesh.agents.every(Number.isFinite));
  assert.ok(done.mesh.positions.every(Number.isFinite));
  const broken=build(10,middle);
  assert.equal(broken.roads.length,0);
  assert.equal(broken.stats.offline,14);
  assert.equal(build(1,start,end,style).stats.offline,0);
});

test('连修保留切向，自动连接线衔接两条路头和官道中段',()=>{
  const {build,read}=game();
  const r1=build(1,start,{x:-479,z:-2130},{...style,mode:'free'}),l1=shape(r1.roads[0]);
  const v=curves.pose(l1,l1.len);
  const r2=build(1,l1.b,{x:-462,z:-1970},{mode:'free',heading:{x:v.dx,z:v.dz}});
  const l2=shape(r2.roads[1]),u=curves.pose(l2,0);
  close(v.dx,u.dx,.001);close(v.dz,u.dz,.001);
  assert.deepEqual(r2.open,[true,true]);
  const to=empty.snap({x:-291,z:-2142},16);
  const second=game().build(1,start,to,{mode:'link'}),bridge=shape(second.roads[0]);
  assert.equal(bridge.controls.length,2);assert.equal(bridge.id,-1);
  const c0=curves.pose(bridge,0),c1=curves.pose(bridge,bridge.len);
  close(c0.dx*start.l.dx+c0.dz*start.l.dz,0,.001);
  close(c1.dx*to.l.dx+c1.dz*to.l.dz,0,.001);
  const a={x:1800,z:-2300},b={x:1920,z:-2300},c={x:2160,z:-2150},d={x:2160,z:-1960};
  build(1,a,b);build(1,c,d);
  const link=build(1,b,c,{mode:'link'});
  const path=shape(link.roads.at(-1));
  assert.equal(path.controls.length,2);
  close(curves.pose(path,0).dx,1);close(curves.pose(path,path.len).dz,1);
  assert.deepEqual(link.open,[true,true,false,false,false]);
  assert.deepEqual(read().roads.at(-1).controls,path.controls);
});

test('弧路交叉口连接真实道路，断路判定及造价忽略端点间的假想直线',()=>{
  const {build}=game();
  const arc=build(1,start,end,style),path=shape(arc.roads[0]);
  const mid=curves.pose(path,path.len/2);
  const chord={x:(start.x+end.x)/2,z:(start.z+end.z)/2};
  const detached=build(1,{x:chord.x,z:chord.z-21},{x:chord.x,z:chord.z+21});
  assert.deepEqual(detached.open,[true,false]);
  const crossing=build(1,{x:mid.x,z:mid.z-43},{x:mid.x,z:mid.z+43});
  assert.deepEqual(crossing.open,[true,false,true]);
  const network=district.plan(crossing.grid,crossing.roads);
  assert.ok(network.junctions().some(n=>atlas.length(n,mid)<1));
  assert.ok(network.junctions().length<path.parts.length);
  const snapped=network.snap({x:mid.x+2,z:mid.z-1},8);
  close(atlas.length(snapped,mid),0,.3);
});

test('旧城接驳、离屏建设、城市切换、重载与旧进度兼容',()=>{
  const {init,send,build}=game();
  const branch=build(1,land.point(11,11),land.point(11,14));
  assert.equal(branch.stats.second,true);
  assert.equal(branch.gold,init.gold-24);
  assert.equal(branch.stats.cap,init.stats.cap+500);
  const arc=build(1,start,end,style);
  const planned=build(2,{x:-681,z:-2091},{x:-376,z:-2107});
  const elsewhere=send('switch',{id:7});
  assert.deepEqual(elsewhere.roads,[]);assert.deepEqual(elsewhere.parcels,[]);
  const next=send('step',{days:7});
  assert.equal(next.provinces[8].works,0);
  const home=send('switch',{id:8});
  assert.deepEqual(home.roads,arc.roads);assert.deepEqual(home.parcels,planned.parcels);
  assert.deepEqual(home.open,[true,true]);
  assert.equal(home.stats.homes,init.stats.homes+8*80);
  const restored=game(home.save).init;
  assert.deepEqual(restored.mesh.routes,home.mesh.routes);
  assert.deepEqual(restored.parcels,home.parcels);
  assert.equal(restored.stats.second,true);
  const old=JSON.parse(init.save);delete old.roads;delete old.parcels;
  const loaded=game(JSON.stringify(old)).init;
  assert.deepEqual(loaded.grid,init.grid);assert.deepEqual(loaded.roads,[]);
  assert.deepEqual(loaded.parcels,[]);
});

test('四类道路分别按宽度退让，实际造价、路面、选路和车速使用同一标准',()=>{
  const {tools}=require('../src/city/catalog.js').chengduCatalog();
  for(const [k,w,speed,price] of [[29,4,.75,4],[1,9,1,8],[30,12,1.3,14],[31,16,1.6,22]]){
    const {send,init,build}=game();
    const end=nearby(start,0,300),road=build(k,start,end);
    assert.deepEqual(road.open,[true]);
    assert.equal(road.roads[0].k,k);
    assert.equal(road.stats.ops[k],init.stats.ops[k]+1);
    assert.equal(road.gold,init.gold-Math.round(300*price/48));
    assert.equal(tools[k].width,w);assert.equal(tools[k].speed,speed);
    assert.ok(road.mesh.routes.every(r=>r[4]===w));
    const l=district.plan(road.grid,road.roads).paths[0];
    const depot=build(6,atlas.along(l,245,30));
    assert.equal(depot.parcels[0].front,25.5+w/2);
    const id=init.grid.length*7;
    function cart(){
      const a=send('traffic',{value:true}).agents;
      for(let i=0;i<a.length;i+=land.poseSize)if(a[i+6]===id){
        assert.equal(a[i+7],1);
        return atlas.project({x:a[i],z:a[i+1]},l).at;
      }
      assert.fail('未找到沿路粮车');
    }
    // Wait for completion, then sample a straight leg away from either junction.
    send('step',{days:depot.builds[0].due});
    for(let i=0;i<420&&(cart()<=12||cart()>=210);i++)send('step',{hours:1});
    const begin=cart();assert.ok(begin>12&&begin<210);
    send('step',{hours:5});
    const distance=Math.abs(cart()-begin);
    close(distance,.94*10*speed,.01);
    assert.equal(game(depot.save).init.roads[0].k,k);
  }
});

test('更长的驰道比乡道更快时车马绕行，供水仍按真实路长计算',()=>{
  const u=nearby(start,0,240),v=nearby(start,210,0),w=nearby(start,0,330);
  const roads=[{a:plain(start),b:u,k:29},{a:v,b:u,k:31},{a:u,b:w,k:1}];
  const endpoint=nearby(start,0,285);
  const lot=foot=>({...foot,foot,a:0,front:30,w:44,k:2});
  const plan=district.plan([],roads,[lot(endpoint),lot(start),lot(v)]);
  const net=plan.connect(),id=plan.first;
  assert.ok(atlas.length(u,v)>atlas.length(start,u));
  close(atlas.length(net.trace(id).at(-1),v),0);
  assert.deepEqual(net.supply(id,[id+1,id+2]),[id+1]);
  roads[1].k=29;
  close(atlas.length(district.plan([],roads,[lot(endpoint)]).connect().trace(id).at(-1),start),0);
});

test('四种路面均支持弧线及连接线，宽路须为院落留下边缘',()=>{
  for(const k of [1,29,30,31]){
    const {build}=game();
    const arc=build(k,start,end,style);
    assert.equal(arc.roads[0].k,k);
    const width=atlas.roadSpec(k).width;
    assert.ok(arc.mesh.routes.every(r=>r[4]===width));
    const to=empty.snap({x:-291,z:-2142},16);
    const link=game().build(k,start,to,{mode:'link'});
    assert.equal(link.roads[0].controls.length,2);
    assert.ok(link.mesh.routes.every(r=>r[4]===width));
  }
  const o={x:1920,z:-2100,w:44,a:0,k:2,foot:{x:1920,z:-2130}};
  const plan=district.plan([],[],[o]),a={x:1800,z:-2073},b={x:2050,z:-2073};
  assert.equal(plan.segment(a,b,4,{},29).error,undefined);
  assert.match(plan.segment(a,b,22,{},31).error,/建筑/);
});

test('拆掉原有街口后沿旧路修一段驿道，原有院落也会恢复供给',()=>{
  const {init,build}=game(),home=8+8*23;
  assert.equal(init.grid[home],2);
  const cut=build(10,land.point(8,7));assert.equal(cut.live[home],false);
  const restored=build(30,land.point(7,7),land.point(9,7));
  assert.deepEqual(restored.open,[true]);assert.equal(restored.live[home],true);
  assert.equal(restored.grid[8+7*23],0);
  assert.ok(restored.mesh.positions.every(Number.isFinite));
  assert.equal(game(restored.save).init.live[home],true);
});
