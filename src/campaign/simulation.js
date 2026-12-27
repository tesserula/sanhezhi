// SPDX-License-Identifier: MPL-2.0
/* One clock for the realm. Offscreen districts use cached capacities and
 * stock flows. Road tracing, traffic, building geometry and hover forecasts
 * are reserved for the one district currently being inspected. */
function chengduSimulation(send){
  'use strict';
  const makeWorks=typeof module==='undefined'?chengduWorks:require('../city/works.js').chengduWorks;
  const makeRoads=typeof module==='undefined'?liveRoads:require('../city/roads.js').liveRoads;
  const makeArmies=typeof module==='undefined'?liveArmies:require('./armies.js').liveArmies;
  const makeBattle=typeof module==='undefined'?liveBattle:require('../battle/simulation.js').liveBattle;
  const works=makeWorks(),{width:W,height:H,size:N,gate}=works;
  const book=typeof module==='undefined'?chengduCatalog():require('../city/catalog.js').chengduCatalog();
  const {tools,policies,advisors}=book,names=tools.map(t=>t.name);
  // Economic days begin at midnight. Every era uses the same 30-day months.
  const yields=[1,1,1.5,.5],hourMs=2000;
  let era,calendarOffset;
  const seasonAt=d=>Math.floor((d+calendarOffset+300)/90)%4;
  function calendar(d){
    const season=seasonAt(d),date=d+calendarOffset;
    return {year:(era.year??era.id)+Math.floor(date/360),month:Math.floor(date/30)%12+1,day:d%30+1,
      hour:world.hour,season,rate:yields[season],nextRate:yields[(season+1)%4],
      untilSeason:90-(date+300)%90,untilTax:10-d%10,untilRecruit:5-d%5};
  }
  const serviceOrder=[9,6,...tools.filter(t=>t.crew&&t.id!==9&&t.id!==6).map(t=>t.id)];
  const ix=(x,y)=>x+W*y;
  const adj=i=>[i>=W?i-W:-1,i%W?i-1:-1,i%W<W-1?i+1:-1,i<N-W?i+W:-1].filter(j=>j>=0);
  const graph=Array.from({length:N},(_,i)=>adj(i));
  function network(grid){
    const dist=Array(N).fill(-1),queue=[gate];dist[gate]=0;
    for(const i of queue)for(const j of graph[i])if(grid[j]===1&&dist[j]<0){
      queue.push(j);dist[j]=dist[i]+1;
    }
    const online=grid.map((k,i)=>k===1?dist[i]>=0:k>1&&graph[i].some(j=>dist[j]>=0));
    return {online,dist,queue};
  }
  let world,links,sitesByCity,officers,districts,armies,active,roadAtlas,battleEngine,fieldKernel;
  let speed=0,focus=true,hidden=false,building=false,clock=0,last=0,showTraffic=true;
  let battleNotice='',waitingForField=false;
  // The follow camera covers about 76 m. An ordinary campaign second can
  // cover 280 m, so keep the entire simulation on one slower clock while
  // watching the ranks on foot. Retain the original rate for the route view.
  let escort=0;
  const rate=()=>escort&&speed?1/200:speed;
  const plans=new Map(),baselines=new Map();
  function report(msg,id,type='民'){
    world.log.unshift({day:world.day,hour:world.hour,msg,id,type});
    world.log.length=Math.min(80,world.log.length);
  }
  // Stable layouts keyed by size, local land use and access roads. The
  // original Chengdu grid remains byte-for-byte compatible with old saves.
  function original(){
    const grid=Array(N).fill(0);
    for(let y=3;y<H;y++)grid[ix(6,y)]=1;
    for(let x=2;x<=18;x++)grid[ix(x,7)]=1;
    for(let x=4;x<=15;x++)grid[ix(x,11)]=1;
    for(let y=4;y<=11;y++)grid[ix(14,y)]=1;
    for(let x=3;x<=13;x++)if(x!==6)grid[ix(x,6)]=4;
    for(const x of [4,5,7,8,9,10,11,12,13,15])grid[ix(x,8)]=2;
    for(const x of [7,8,9,10,11])grid[ix(x,10)]=2;
    grid[ix(5,10)]=6;grid[ix(12,10)]=3;grid[ix(13,10)]=3;
    grid[ix(15,10)]=5;grid[ix(15,9)]=5;grid[ix(14,12)]=9;
    return grid;
  }
  // The city plan determines the first road network, not the current lord.
  // A captured port keeps its market and a captured pass keeps its barracks.
  function basePlan(c){
    const {id,rank,kind}=c;
    const style=['pass','gorge','frontier'].includes(kind)?'fort':
      ['bank','port','canal','wu','jianye'].includes(kind)?'port':
      ['plain','dyke'].includes(kind)?'plain':'court';
    const clear=sitesByCity[id].clear;
    const east=13+(id*7%5),west=2+id%3,key=id===8?'old':[style,rank,east,west,clear].join('/');
    if(plans.has(key))return plans.get(key);
    if(id===8){const grid=original();plans.set(key,grid);return grid}
    const grid=Array(N).fill(0);
    const along=(y,lo,hi)=>{for(let x=lo;x<=hi;x++)grid[ix(x,y)]=1};
    const across=(x,lo,hi)=>{for(let y=lo;y<=hi;y++)grid[ix(x,y)]=1};
    across(6,style==='port'?5:3,14);
    let farm,market,barracks,extra;
    if(style==='fort'){
      // A defended approach, a short transverse lane and a supply yard.
      along(5,west,east);across(east,5,11);
      along(8,west,10);along(11,6,east+1);
      farm=[8,4];market=[5,9];barracks=[east+1,9];extra=23;
    }else if(style==='port'){
      // A long trading street with short lanes back to the granary.
      along(5,west,12);across(west,5,8);
      along(8,west-1,east+3);across(east,8,11);along(11,5,east);
      farm=[5,4];market=[east+1,7];barracks=[5,11];extra=17;
    }else if(style==='plain'){
      // Parallel farm roads leave room to extend the field strips.
      along(4,west,east-2);along(7,west-1,east+2);
      across(east,6,11);along(11,4,east+1);
      farm=[9,5];market=[east-2,10];barracks=[east+1,9];extra=15;
    }else{
      // A regular ring of court wards on both sides of an avenue.
      along(3,6,east);across(east,3,11);
      along(7,west-1,east+2);along(11,4,east+1);
      farm=[10,2];market=[12,8];barracks=[east+1,6];extra=14;
    }
    const plots=[];
    for(let y=1;y<=12;y++)for(let x=1;x<W-1;x++){
      const i=ix(x,y);
      if(grid[i]||clear?.includes(i)||y===12&&(x===7||x===11))continue;
      if(graph[i].some(j=>grid[j]===1))plots.push({i,x,y});
    }
    // A parcel must have a public street at its edge. Cluster related
    // activities around a shared junction and leave the relay spur free.
    function put(k,n,[u,v]){
      const score=p=>Math.abs(p.x-u)+Math.abs(p.y-v)*(k===4?3.4:k===5?.6:1.6);
      plots.sort((a,b)=>score(a)-score(b)||a.i-b.i);
      for(const {i} of plots.splice(0,n))grid[i]=k;
    }
    put(6,1,[5,10]);put(9,1,[east,12]);
    put(5,rank>2?2:1,barracks);put(3,rank>2?2:1,market);
    if(rank>=3)put(extra,1,style==='fort'?barracks:style==='plain'?farm:market);
    put(4,5+rank,farm);put(2,5+2*rank,[9,9]);
    plans.set(key,grid);return grid;
  }
  function district(city,stored){
    const id=city.id,site=sitesByCity[id],rank=city.rank,base=basePlan(city);
    const dir='北西南东'[site.turn],suburb=dir+'郊',gateName=dir+'门';
    const villageName=id===8?'锦北村':city.name+dir+'村';
    const product=id===8?'蜀锦':'织锦';
    const vacant=site.lots.map(([x,z],j)=>({id:N+j,x,z}));
    const townStart=N,townEnd=townStart+vacant.length;
    const s={grid:base,infill:vacant.map(()=>0),roads:[],parcels:[],builds:[],
      gold:id===8?2800:1150+rank*275+city.trade*4,food:id===8?5800:2100+rank*610+city.farm*7,
      pop:id===8?1200:(5+2*rank)*80-(city.id%3)*20,target:rank>=3?100:40,trained:0,
      training:[],reserve:0,silk:0,brocade:0,arms:0,policy:0,advisor:0,village:0,streak:0,loss:0,out:0,rebate:0};
    const occupied=i=>i<N?s.grid[i]:i<townEnd?s.infill[i-N]:s.parcels[i-townEnd]?.k||0;
    const uses=()=>s.grid.concat(s.infill,s.parcels.map(o=>o?.k||0));
    if(stored){
      for(const key of Object.keys(s)){
        const value=stored[key];
        if(Number.isSafeInteger(value)&&(value>=0||key==='rebate')&&!Array.isArray(s[key]))s[key]=value;
      }
      if(!policies[s.policy])s.policy=0;
      if(!advisors[s.advisor])s.advisor=0;
      const valid=k=>Number.isInteger(k)&&tools[k]?.group&&(k===1||!tools[k].width);
      if(Array.isArray(stored.grid)&&stored.grid.length===N){
        const grid=stored.grid.map((k,i)=>i===gate?1:valid(k)?k:0);
        if(grid.some((v,i)=>v!==base[i]))s.grid=grid;
      }
      s.infill=vacant.map((_,j)=>{
        const k=stored.infill?.[j];return valid(k)&&k!==1?k:0;
      });
      const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
      if(Array.isArray(stored.roads))s.roads=stored.roads.filter(r=>point(r?.a)&&point(r?.b)&&
        roadAtlas.length(r.a,r.b)>=8&&(r.k===undefined||roadAtlas.roadSpec(r.k))&&
        (!r.controls||Array.isArray(r.controls)&&r.controls.length<=2&&r.controls.every(point)));
      if(Array.isArray(stored.parcels))s.parcels=stored.parcels.map(o=>
        point(o)&&point(o.foot)&&Number.isFinite(o.a)&&o.w===44&&valid(o.k)&&o.k!==1?o:null);
      if(Array.isArray(stored.builds))s.builds=stored.builds.filter(b=>Number.isInteger(b?.i)&&occupied(b.i)>1&&Number.isInteger(b.due));
      if(Array.isArray(stored.training))s.training=stored.training.filter(b=>Number.isInteger(b?.n)&&b.n>0&&Number.isInteger(b.due));
    }
    function record(full){
      return {...s,grid:full||s.grid!==base?s.grid:undefined,
        infill:full||s.infill.some(Boolean)?s.infill:undefined,
        roads:full||s.roads.length?s.roads:undefined,parcels:full||s.parcels.length?s.parcels:undefined};
    }
    let sites,waterRange,waterPreview,waterKey,distances,entrances,live,stats;
    let paths=[],travellers=[],detail=null,area=null,plan=null,access=null;
    function roadPlan(grid=s.grid,roads=s.roads,parcels=s.parcels){
      area??=roadAtlas.district(detail||makeWorks(site));
      return area.plan(grid,roads,parcels);
    }
    const note=msg=>{
      // Routine background production is visible in its own ledger. Only
      // news about managed districts and strategic events enter the log.
      if(world.cityId===id||s.grid!==base||s.infill.some(Boolean)||s.roads.length||s.parcels.length)report(city.name+' · '+msg,id);
    };
    function rebuild(){
      const extended=s.roads.length||s.parcels.length;
      const simple=!detail&&!extended&&s.grid===base&&!s.infill.some(Boolean)&&!s.builds.length;
      const cached=simple&&baselines.get(base);
      if(cached){
        sites=cached.sites;
        stats={...cached.stats,id,vacant:vacant.length};
        economy();return;
      }
      const active=uses();
      for(const item of s.builds)active[item.i]=0;
      plan=detail||extended?roadPlan():null;
      access=extended?plan.connect():null;
      const net=access||network(active.slice(0,N));
      distances=net.dist;
      live=active.map((k,i)=>!!k&&(i<N?net.online[i]:i<townEnd||access.on(i)));
      const counts=tools.map(()=>0),placed=tools.map(()=>0),pending=tools.map(()=>0);
      sites=tools.map(()=>[]);
      for(const {i} of s.builds)pending[occupied(i)]++;
      for(const k of uses())if(k)placed[k]++;
      active.forEach((k,i)=>{if(live[i]){counts[k]++;sites[k].push(i)}});
      const open=access?.open.filter(Boolean).length||0;
      s.roads.forEach((r,j)=>{
        const k=r.k||1;
        placed[k]++;
        if(access.open[j])counts[k]++;
      });
      stats={id,counts,placed,pending,offline:active.filter((k,i)=>k&&!live[i]).length+s.roads.length-open,
        second:access?.second??(s.grid[333]===1&&net.online[333]),vacant:s.infill.filter(k=>!k).length,
        inner:active.slice(N,townEnd).filter(Boolean).length};
      if(simple){
        const {id:ignored,...summary}=stats;
        baselines.set(base,{sites,stats:summary});
      }
      if(detail||counts[11])waterRange=waterNetwork(active);
      waterKey=null;
      if(detail){
        entrances=access?.entrances||works.entrances(s.grid,distances);
        paths=[];
        if(focus&&showTraffic)routes();
      }else live=distances=area=plan=access=null;
      economy();
    }
    function trace(){
      paths=[];
      for(const list of sites)for(const i of list){
        if(i>=N&&i<townEnd||s.grid[i]===1)continue;
        if(access){paths.push({i,k:occupied(i),route:access.trace(i)});continue}
        const route=[];
        let j=entrances[i];
        while(j>=0){
          route.push(j);
          if(j===gate)break;
          j=graph[j].find(x=>distances[x]===distances[j]-1);
        }
        paths.push({i,k:s.grid[i],route});
      }
    }
    // Build the polylines once per layout. Ambient pedestrians inside the
    // old city already use its streets. The new ones start at the actual
    // courtyard gates, use the shoulders of the road and stop at the bridge.
    function routes(){
      if(!paths.length)trace();
      travellers=[];
      const nodes=s.grid.map((_,i)=>{
        const x=i%W,y=Math.floor(i/W);
        return {...detail.point(x,y),h:detail.grade(x,y)};
      });
      for(const {i,k,route} of paths){
        if(!route.length)continue;
        const home=nodes[i]||s.parcels[i-townEnd];
        const road=access?route.map(p=>({...p,h:detail.roadHeight(p,plan,s.roads,home)})):route.map(j=>nodes[j]);
        const a=road[0],end=road.at(-1);
        const fraction=i<N?Math.min(.95,24/roadAtlas.length(home,a)):(home.w/2-1)/home.front;
        road.unshift({x:home.x+(a.x-home.x)*fraction,z:home.z+(a.z-home.z)*fraction,
          h:(i<N?(a.h+home.h)*.5:home.h)+.046});
        if(roadAtlas.length(end,nodes[gate])<.1)road.push({...detail.gates[0],h:.155});
        else if(road.length===2&&i>=townEnd){
          // A lot directly on a highway has no intermediate junction.
          const curb=plan.nearest(a,8)?.l;
          if(curb){
            a.speed=curb.speed;a.width=curb.width;
            const at=roadAtlas.project(a,curb).at;
            const q=roadAtlas.along(curb,at>curb.len*.5?Math.max(0,at-58):Math.min(curb.len,at+58));
            road.push({...q,h:detail.roadHeight(q,plan,s.roads,home)});
          }
        }
        const segments=[];
        let total=0;
        for(let j=1;j<road.length;j++){
          const p=road[j-1],q=road[j],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz);
          if(len<.01)continue;
          const dir=Math.atan2(dx,dz),factor=p.speed||1;
          // This cumulative coordinate measures elapsed travel time at
          // walking pace. Crossing a junction changes speed, never position.
          segments.push({p,q,len,dir,at:total,factor,dx:dx/len,dz:dz/len});
          total+=len/factor;
        }
        if(!total)continue;
        const n=k===3?6:k===2?3:2;
        for(let j=0;j<n;j++){
          const id=i*7+j,cart=j===0&&([6,13,15,20,24].includes(k)||k===4&&i%2===0);
          // Short trips keep the local alleys populated as well as the trunk road.
          const length=j===0?total:Math.min(total,24+48*(1+id%3));
          travellers.push({segments,id,length,cart,gear:cart||k===4?1:k===5||tools[k].group==='military'?2:id%3,
            speed:cart?.94:.98+(id*13%41)*.014,phase:(id*.61803399)%1});
        }
      }
    }
    function poses(){
      const result=new Float32Array(travellers.length*works.poseSize);
      let j=0;
      const time=(24*world.day+world.hour)*hourMs/1000+clock/1000;
      for(const {segments,id,length,cart,gear,speed,phase} of travellers){
        const t=(time*speed+phase*length*2)%(2*length);
        const back=t>length,pos=back?2*length-t:t;
        let n=0,hi=segments.length;
        while(n+1<hi){
          const mid=(n+hi)>>1;
          if(segments[mid].at<=pos)n=mid;else hi=mid;
        }
        const {p,q,len,dir,at,dx,dz,factor}=segments[n];
        const d=(pos-at)*factor;
        // Smooth the change of heading around a right-angle junction.
        const other=d<3?segments[n-1]:d>len-3?segments[n+1]:null;
        let yaw=dir;
        if(other){
          const turn=Math.atan2(Math.sin(other.dir-dir),Math.cos(other.dir-dir));
          yaw+=turn*(3-Math.min(d,len-d))/6;
        }
        const angle=yaw+(back?Math.PI:0);
        const span=Math.min(1.5,(p.width||9)/9);
        const lane=Math.min(1,pos/4,(length-pos)/4)*(n===0?.69:span*(cart?1.2:.67+(id%6)*.26));
        result[j++]=p.x+dx*d+Math.cos(angle)*lane;
        result[j++]=p.z+dz*d-Math.sin(angle)*lane;
        result[j++]=p.h+(q.h-p.h)*d/len+.025;
        result[j++]=angle;
        result[j++]=Math.sin((3.41+1.75*speed*factor)*time+phase*19);
        result[j++]=gear;result[j++]=id;result[j++]=cart?1:0;
      }
      return result;
    }
    // Build catchments only after construction or a road change. For suburban
    // lots, walk the road graph from the actual courtyard gates, not through
    // the back wall of the neighbour. Inner streets form a separate network.
    function waterNetwork(active){
      const range={},fronts=works.entrances(s.grid.map(v=>v||11),distances);
      const houses=sites[2].map(i=>({i}));
      const byRoad=new Map();
      for(const {i} of houses){
        if(i>=N)continue;
        const j=fronts[i];
        if(!byRoad.has(j))byRoad.set(j,[]);
        byRoad.get(j).push(i);
      }
      const served=new Map();
      const outside=sites[2].filter(i=>i<N||i>=townEnd);
      for(let i=0;i<N;i++){
        const entry=fronts[i];
        if((!detail&&active[i]!==11)||(s.grid[i]&&active[i]!==11)||entry<0||distances[entry]<0)continue;
        if(access&&!served.has(entry))served.set(entry,access.supply(i,outside,entry));
        if(!served.has(entry)){
          const visited=new Set([entry]),queue=[[entry,0]],lots=[];
          for(const [j,d] of queue){
            if(byRoad.has(j))lots.push(...byRoad.get(j));
            if(d<6)for(const next of graph[j]){
              if(distances[next]<0||visited.has(next))continue;
              visited.add(next);queue.push([next,d+1]);
            }
          }
          served.set(entry,lots);
        }
        range[i]=served.get(entry);
      }
      if(access)for(const id of sites[11])if(id>=townEnd||access.refront.has(id))range[id]=access.supply(id,outside);
      for(const o of vacant){
        if((!detail||occupied(o.id))&&active[o.id]!==11)continue;
        const distance=p=>Math.abs(p.x-o.x)+Math.abs(p.z-o.z);
        range[o.id]=vacant.filter(p=>active[p.id]===2&&distance(p)<=350)
          .sort((a,b)=>distance(a)-distance(b)||a.id-b.id).map(p=>p.id);
      }
      return range;
    }
    function crew(workers){
      // Existing military registrations take precedence over new employment.
      // Structural caps include unfinished and disconnected sites, but only
      // connected and fully staffed establishments provide services.
      const ops=stats.counts.slice(),short=[],roles=[];
      let guards=0,staff=0,canAddWell=false;
      for(const k of serviceOrder){
        const {job,crew}=tools[k];
        const count=ops[k]=Math.min(ops[k],Math.floor(workers/crew));
        const jobs=count*crew;
        if(k===11)canAddWell=workers>=jobs+crew;
        if(jobs){
          workers-=jobs;
          if(k===9)guards=jobs;else staff+=jobs;
          roles.push([job,jobs]);
        }
        for(let j=count;j<sites[k].length;j++)short.push(sites[k][j]);
      }
      const advisor=ops[28]?s.advisor:0;
      if(advisor){
        const office=roles.find(r=>r[0]===tools[28].job);
        office[1]--;
        roles.unshift([advisors[advisor].title,1]);
      }
      return {ops,roles,guards,staff,short,advisor,canAddWell};
    }
    function waterService(wells,extraId,extraRange){
      const supplied=new Set(),byWell={};
      for(const id of wells){
        const lots=byWell[id]=[];
        const range=id===extraId?extraRange:waterRange[id];
        for(const house of range||[]){
          if(supplied.has(house))continue;
          supplied.add(house);lots.push(house);
          if(lots.length===4)break;
        }
      }
      return {watered:[...supplied],byWell};
    }
    // Inserting a well with a lower parcel id can free capacity at another
    // well. Preview the net change after reassignment, including overlaps.
    function wellChange(wells,watered,canAdd,id,range){
      const next=[...wells,id].sort((a,b)=>a-b);
      if(!canAdd)next.pop();
      const future=waterService(next,id,range).watered;
      const lost=watered.filter(i=>!future.includes(i));
      const gained=future.filter(i=>!watered.includes(i));
      return {gained,lost};
    }
    function previewWells(wells,watered,canAdd){
      if(!detail)return;
      const key=wells.length*2+Number(canAdd);
      if(key===waterKey)return;
      waterKey=key;waterPreview={};
      for(const id of Object.keys(waterRange).map(Number)){
        if(occupied(id))continue;
        waterPreview[id]=wellChange(wells,watered,canAdd,id,waterRange[id]);
      }
    }
    function wellAt(p){
      if(!plan||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!area.legal(p))return;
      const {o,error}=plan.plot(p);
      if(error||!o)return;
      if(o.id!==undefined)return waterPreview[o.id];
      const index=s.parcels.indexOf(null),id=townEnd+(index<0?s.parcels.length:index);
      const homes=sites[2].filter(i=>i<N||i>=townEnd);
      const range=(access||plan.previewAccess||(plan.previewAccess=plan.connect())).supplyAt(o.foot,homes);
      return wellChange(sites[11].slice(0,stats.ops[11]),stats.watered,stats.canAddWell,id,range);
    }
    function economy(){
      const training=s.training.reduce((n,b)=>n+b.n,0),serving=s.trained+training+s.out;
      const workers=Math.floor(s.pop*.60);
      const {ops:a,roles,guards,staff,short,advisor,canAddWell}=crew(Math.max(0,workers-serving));
      const available=workers-serving-guards-staff;
      const wells=sites[11].slice(0,a[11]),{watered,byWell}=waterService(wells);
      previewWells(wells,watered,canAddWell);
      const homes=a[2]*80+watered.length*16,beds=a[5]*100;
      const policy=a[25]?s.policy:0,tax=policies[policy];
      const registry=2400+400*a[26],settle=40+20*a[12]+tax.settle;
      const merchants=Math.max(0,Math.min(a[3]*40+a[18]*20,Math.floor(s.pop/12)+a[18]*20,available));
      const farmers=Math.max(0,Math.min(a[4]*40,available-merchants));
      const free=Math.max(0,available-merchants-farmers),idle=s.pop-workers;
      const wet=Math.min(a[7]*400,farmers),milled=Math.floor(Math.min(a[15]*160,farmers)/2);
      const harvest=Math.floor((4*farmers+wet)*yields[seasonAt(world.day)]*(advisor===1?1.2:1));
      const gross=harvest+milled,second=stats.second;
      const cap=300+1000*a[6]+500*second+400*a[20];
      const arrivals=Math.min(cap,gross),need=Math.ceil(s.pop-s.out+(s.trained+training+guards)/2);
      const net=arrivals-need,reserveMax=a[13]*600;
      // Unstaffed or dismantled relief stores return their balance. The reserve
      // and the displayed food supply never contain the same grain twice.
      if(s.reserve>reserveMax){s.food+=s.reserve-reserveMax;s.reserve=reserveMax}
      const order=Math.max(0,Math.min(100,56+16*a[9]+12*(a[23]+a[25])+tax.order-
        3*stats.offline-Math.ceil(Math.max(0,s.pop-homes)/40)-(s.food?0:20)));
      const marketRate=order>=90?115:order>=80?110:order>=60?100:80;
      const business=Math.floor((merchants*3+Math.min(merchants,60*a[17]))*tax.rate*marketRate/10000);
      const poll=Math.floor(Math.min(s.pop,1200*a[26])/100)*2;
      // The current ten-day forecast and the actual settlement use one ledger.
      // Produce silk first, then weave, then sell. No speculative sale of goods
      // awaiting labour, raw material or buyers.
      const silk=Math.min(12*a[16],Math.max(0,120*a[16]-s.silk));
      const woven=Math.min(6*a[19],Math.floor((s.silk+silk)/2),Math.max(0,60*a[19]-s.brocade));
      const demand=merchants?Math.floor(merchants/20)+2*a[17]+6*a[18]:0;
      const sales=Math.min(s.brocade+woven,demand),unitPrice=advisor===2?20:14;
      const revenue=sales*unitPrice;
      let expenses=0,saved=0,scholars=a[14]*5;
      for(const k of serviceOrder){
        expenses+=a[k]*tools[k].upkeep;
        if(k!==14&&scholars){
          const trained=Math.min(scholars,a[k]);
          saved+=trained*Math.min(tools[k].upkeep,3);scholars-=trained;
        }
      }
      const salary=Math.ceil((serving+guards)/4),trade=business+poll+revenue-salary-expenses+saved;
      const batch=40+40*a[8]+(advisor===3?20:0),drill=(a[8]?5:10)-(advisor===3?2:0);
      const prices=tools.map(t=>a[27]&&t.group?Math.ceil(t.cost*9/10):t.cost);
      const days=tools.map(t=>a[27]&&t.days?t.days-1:t.days);
      roles.push(['商贩',merchants],['农民',farmers],['平民',free],['驻军',s.trained],
        ['在训',training],['外派',s.out],['老幼',idle]);
      Object.assign(stats,{ops:a,roles,guards,staff,short,advisor,policy,registry,settle,order,canAddWell,
        marketRate,business,poll,salary,expenses,saved,trade,homes,beds,merchants,farmers,free,idle,
        wet,milled,watered,byWell,gross,cap,arrivals,need,net,reserveMax,silk,woven,demand,sales,unitPrice,revenue,
        prices,days,training,serving,second,batch,drill,villageDays:a[25]?20:30,
        value:Math.max(0,Math.min(100,30+merchants/4+a[9]*12+a[6]*8+10*second+watered.length*2-
          stats.offline*4-Math.max(0,s.pop-homes)/40)),
        traffic:Math.round(100*gross/cap)});
    }
    function edit(ids,k){
      if(!Number.isInteger(k)||(!tools[k]?.group&&k!==10)||!Array.isArray(ids)||k!==1&&tools[k]?.width)return '请选择有效工具';
      // Never accept a demolition that crosses the wall, even as a mixed drag.
      // Only the surveyed infill ids are valid. The historic wards, roads and
      // landmarks have no mutable records in the save.
      const inner=ids.some(i=>i>=townStart);
      if(inner&&k===10)return '城内地块受保护，不能拆除';
      if(inner&&k===1)return '城内已有街巷，请在空地上补建';
      if(inner&&ids.some(i=>!Number.isInteger(i)||i<townStart||i>=townEnd||occupied(i)))
        return '城内仅可在标出的空地补建，原有街坊不可改建';
      const list=[...new Set(ids)].filter(i=>Number.isInteger(i)&&i>=0&&i<townEnd&&i!==gate&&(k===10?occupied(i):!occupied(i)));
      if(!list.length)return '此处已占用或超出可建范围';
      const grid=s.grid.slice(),infill=s.infill.slice();
      if(inner){
        for(const i of list)infill[i-N]=k;
      }else{
        for(const i of list)grid[i]=k===10?0:k;
        const net=network(grid);
        if(k!==10&&list.some(i=>!net.online[i]))return k===1?'道路须接入'+gateName+'路网':'地块须紧邻通向'+gateName+'的道路';
        if(k===10){
          const operating=grid.filter((v,i)=>v===5&&net.online[i]&&live[i]).length+infill.filter((v,i)=>v===5&&live[N+i]).length;
          if(operating*100<stats.serving)return '仍有军籍占用该营位，请先复员';
        }
      }
      if(tools[k].limit&&list.length+stats.placed[k]>tools[k].limit)
        return names[k]+'全城限建 '+tools[k].limit+' 处，含在建及断路地块';
      const days=stats.days[k],price=list.length*stats.prices[k];
      if(price>s.gold)return '府库不足';
      s.gold-=price;s.grid=grid;s.infill=infill;
      if(k===10)s.builds=s.builds.filter(b=>!list.includes(b.i));
      else if(k!==1)for(const i of list)s.builds.push({i,due:world.day+days});
      rebuild();
      const msg=(inner?'城内补建':'')+names[k]+' × '+list.length+'　耗金 '+price+(days?'，'+days+' 日后落成':'');
      note(msg);return msg;
    }
    // Reconstruct the preview from its two ground points. The caller cannot
    // nominate a free parcel id, its orientation, the price or the road it uses.
    function construct({k,a,b,heights=[],style}){
      if(!Number.isInteger(k)||(!tools[k]?.group&&k!==10)||!a||!Number.isFinite(a.x)||!Number.isFinite(a.z))
        return '请选择有效工具与落点';
      if(!plan||!area.legal(a))return '已越过本城辖界';
      if(b&&(!Number.isFinite(b.x)||!Number.isFinite(b.z)||!area.legal(b)))return '已越过本城辖界';
      const grid=s.grid.slice(),roads=s.roads.slice(),parcels=s.parcels.slice();
      let builds=s.builds.slice(),price=stats.prices[k],msg;
      if(tools[k].width){
        const r=plan.segment(a,b,price,style,k);
        if(r.error)return r.error;
        const {l}=r;
        price=r.cost;
        if(price>s.gold)return '府库不足';
        const n=r.profile.length;
        const levels=Array.isArray(heights)&&heights.length===n&&heights.every(Number.isFinite)?heights.slice():[];
        const road={a:l.a,b:l.b,k,levels};
        if(l.controls)Object.assign(road,{mode:r.mode,controls:l.controls});
        roads.push(road);
        msg='修筑'+names[k]+' '+Math.round(l.len)+' 米';
      }else if(k===10){
        const hit=plan.target(a,10);
        if(!hit)return '请选择要拆除的道路或院落';
        if(hit.fixed)return '官道、环城道与城门通道受保护';
        if(hit.l?.kind==='road')roads.splice(hit.id,1);
        else{
          if(hit.id<N)grid[hit.id]=0;
          else parcels[hit.id-townEnd]=null;
          builds=builds.filter(v=>v.i!==hit.id);
        }
        while(parcels.length&&!parcels.at(-1))parcels.pop();
        if(stats.serving){
          const after=roadPlan(grid,roads,parcels).connect();
          const active=i=>live[i]&&(i<N?after.online[i]:i<townEnd||after.on(i));
          const beds=sites[5].filter(i=>occupied(i)===5&&active(i)&&(i<N?grid[i]:i<townEnd||parcels[i-townEnd])).length*100;
          if(beds<stats.serving)return '仍有军籍占用该营位，请先复员';
        }
        msg='拆除'+names[hit.k];
      }else{
        const {items,error}=plan.row(a,b,k);
        if(error)return error;
        if(!items.length)return '地块须紧邻道路';
        if(tools[k].limit&&items.length+stats.placed[k]>tools[k].limit)
          return names[k]+'全城限建 '+tools[k].limit+' 处，含在建及断路地块';
        price*=items.length;
        if(price>s.gold)return '府库不足';
        for(const [j,o] of items.entries()){
          let i=o.id;
          if(i!==undefined)grid[i]=k;
          else{
            let index=parcels.indexOf(null);
            if(index<0)index=parcels.length;
            i=townEnd+index;
            const level=heights[j];
            const h=Number.isFinite(level?.h)?level.h:.24;
            parcels[index]={...o,k,h,roadH:Number.isFinite(level?.roadH)?level.roadH:h,
              base:Number.isFinite(level?.base)?level.base:h-1.6};
          }
          builds.push({i,due:world.day+stats.days[k]});
        }
        msg=names[k]+' × '+items.length+' · '+stats.days[k]+' 日后落成';
      }
      if(price>s.gold)return '府库不足';
      s.grid=grid;s.roads=roads;s.parcels=parcels;s.builds=builds;
      s.gold-=price;rebuild();
      msg+=' · 耗金 '+price;
      if(tools[k].width&&!access.open.at(-1))msg+=' · 尚未接通官道或城门';
      note(msg);return msg;
    }
    // Between construction, training, settlement and harvest dates the
    // same net food flow applies. No graph searches or households per tick.
    function day(){
      let changed=false;
      if(s.builds.some(b=>b.due<=world.day)){
        const done=s.builds.filter(b=>b.due<=world.day);
        s.builds=s.builds.filter(b=>b.due>world.day);rebuild();changed=true;
        if(done.some(b=>b.i<N||b.i>=townEnd))note('城外新建地块已落成。');
        if(done.some(b=>b.i>=N&&b.i<townEnd))note('城内补建工程落成，已接入街巷。');
      }
      const train=s.training.some(t=>t.due<=world.day);
      if(train)for(const batch of s.training.filter(t=>t.due<=world.day)){
        s.trained+=batch.n;city.troops+=batch.n;note(batch.n+' 名新兵编入驻军。');
      }
      if(train)s.training=s.training.filter(t=>t.due>world.day);
      if(train||seasonAt(world.day)!==seasonAt(world.day-1))economy();
      if(world.day%5===0){
        let dirty=false;
        const smiths=stats.ops[21];
        s.arms+=Math.max(0,Math.min(40*smiths,120*smiths-s.arms));
        const armed=Math.min(s.gold,s.arms);
        const n=Math.min(stats.batch,s.target-stats.serving,stats.beds-stats.serving,
          stats.free+stats.farmers,armed+Math.floor((s.gold-armed)/2));
        if(n>0&&s.food>=stats.need){
          dirty=true;
          const used=Math.min(s.arms,n);
          s.training.push({n,due:world.day+stats.drill});s.gold-=n*2-used;s.arms-=used;
          note(n+' 人入营受训。'+(used?'领械 '+used+' 套。':''));
        }else if(s.target<stats.serving&&s.trained){
          dirty=true;
          const r=Math.min(stats.serving-s.target,s.trained,40);
          s.trained-=r;city.troops-=r;note(r+' 人复员返乡。');
        }
        const delta=Math.min(stats.settle,stats.homes-s.pop,stats.registry-s.pop);
        if(delta>0&&s.food>0){s.pop+=delta;dirty=true}
        if(dirty)economy();
      }
      s.rebate+=stats.net;
      const flow=Math.trunc(s.rebate/10);s.rebate-=flow*10;
      const relief=flow<0?-Math.min(-flow,s.reserve,12*stats.ops[13]):
        Math.min(flow,stats.reserveMax-s.reserve,8*stats.ops[13]);
      s.reserve+=relief;
      const wasEmpty=!s.food;
      s.food=Math.max(0,s.food+flow-relief);
      if(wasEmpty!==!s.food)economy();
      if(world.day%10===0){
        s.silk+=stats.silk-2*stats.woven;
        s.brocade+=stats.woven-stats.sales;
        s.gold=Math.max(0,s.gold+stats.trade);
        if(stats.sales)note(product+'售出 '+stats.sales+' 匹，得 '+stats.revenue+' 金。');
        const stock=city,shipment=Math.min(Math.max(0,s.food-2000),stats.ops[24]*500,150000-stock.stock);
        if(shipment>0){
          s.food-=shipment;stock.stock+=shipment;note('军仓转入 '+shipment+' 份粮，民粮留足 2,000 份。');
        }
        if(!s.food){stock.morale=Math.max(20,stock.morale-5);note(suburb+'粮尽，军心动摇。')}
        if(stats.ops[16]||stats.ops[19])economy();
      }
      if(!s.village&&s.pop>=1200&&stats.homes>=1200&&stats.ops[9]&&s.food>0){
        s.streak=(s.streak||0)+1;
        if(s.streak>=stats.villageDays){s.village=1;note(suburb+'聚居满 '+s.streak+' 日，立'+villageName+'。')}
      }else s.streak=0;
      return changed;
    }
    // Candidates are actual household members. Their names and registry
    // numbers stay constant, including when an office suspends operations.
    function citizen(n){
      const number=n+1;n+=id===8?0:(id+1)*137;
      const surname='邓张陈王周许孙赵李冯马刘杨徐杜郑'[(n*7+Math.floor(n/5))%16];
      const name=surname+'安景文子伯仲元永长季怀孟廷明怀平'[Math.floor(n/13)%16]+'和青远武云林川秋兰宁邑仪舒容义良'[n%16];
      return {id:number,name};
    }
    const candidates=[null,citizen(12),citizen(38),citizen(74)];
    function household(i){
      let start=0;
      const cap=id=>stats.watered.includes(id)?96:80;
      for(const id of sites[2]){
        if(id===i)break;
        start+=cap(id);
      }
      if(!sites[2].includes(i))return [];
      const residents=[],appointed=candidates[stats.advisor];
      // Two of five residents are dependants. Keep the final partial family
      // contiguous, even when a 16-person well expansion leaves a remainder.
      const rank=n=>{
        if(s.pop%5===2&&n===s.pop-1)return Math.floor(s.pop*.6)-1;
        return n%5<2?Math.floor(n/5)*2+n%5+Math.floor(s.pop*.6):Math.floor(n/5)*3+n%5-2;
      };
      const chosen=appointed?rank(appointed.id-1):0;
      for(let n=start;n<Math.min(start+cap(i),s.pop);n++){
        let pos=rank(n);
        if(pos===chosen)pos=0;else if(pos===0)pos=chosen;
        const job=stats.roles.find(([,count])=>(pos-=count)<0)?.[0]||'平民';
        residents.push({...citizen(n),job});
      }
      return residents;
    }
    function govern(type,id){
      const tax=type==='policy',office=tax?25:28,option=(tax?policies:advisors)[id];
      if(!Number.isInteger(id)||!option)return '请选择有效的政务';
      if(!stats.ops[office])return '须有运作中的'+names[office];
      if(s[type]===id)return '';
      if(!tax){
        if(s.gold<option.cost)return '府库不足';
        s.gold-=option.cost;
      }
      s[type]=id;
      const msg=tax?'县署改行'+option.name+'。':id?'任命'+candidates[id].name+'为'+option.title+'。':'招贤馆主事已卸任。';
      note(msg);economy();return msg;
    }
    function warm(elevation){
      detail=makeWorks(site);detail.survey(elevation);rebuild();
    }
    function cool(){
      detail=null;paths=[];travellers=[];waterPreview=distances=live=entrances=area=plan=access=null;
      if(!stats.ops[11]&&!sites[11].length)waterRange=null;
      else waterRange=Object.fromEntries(sites[11].map(i=>[i,waterRange[i]]));
    }
    function traffic(value){
      if(!value){travellers=[];return}
      if(detail&&!travellers.length)routes();
    }
    function layout(){
      const grid=uses();
      const anchors={};
      for(const k of [2,3,4,5,6]){
        const ids=sites[k].filter(i=>i<N);
        if(!ids.length)continue;
        const x=ids.reduce((n,i)=>n+i%W,0)/ids.length;
        const y=ids.reduce((n,i)=>n+Math.floor(i/W),0)/ids.length;
        const d=i=>(i%W-x)**2+(Math.floor(i/W)-y)**2;
        anchors[k]=ids.reduce((a,b)=>d(a)<d(b)?a:b);
      }
      const facilities=Object.fromEntries(Object.keys(book.groups).map(g=>[g,[]]));
      grid.forEach((k,i)=>{if(tools[k].crew)facilities[tools[k].group].push(i)});
      const refront=new Map();
      if(access)for(const [i,p] of access.refront){
        refront.set(i,{...p,roadH:detail.roadHeight(p,plan,s.roads)});
      }
      const mesh=detail.bake(grid,s.builds,entrances,{roads:s.roads,refront,profiles:plan.paths.map(roadAtlas.curves.profile),
        streets:plan.paths.map(l=>tools[l.k]),parcels:s.parcels,second:stats.second,
        clear:access&&plan.clearance().near});
      mesh.agents=poses();mesh.levels=detail.levels.slice();
      return {grid,gate,live,names,candidates,anchors,facilities,mesh,roads:s.roads,parcels:s.parcels,open:access?.open||[]};
    }
    rebuild();
    return {s,record,day,warm,cool,economy,household,govern,edit,construct,wellAt,layout,traffic,poses,uses,
      get stats(){return stats},get waterPreview(){return waterPreview},get moving(){return travellers.length>0}};
  }
  // The selected district stays at the top level to accept original v1
  // Chengdu campaigns. Never save terrain, meshes, viewport or tool state.
  function serialize(){
    return JSON.stringify({...world,phase:world.armies.length?clock/hourMs:0,...active.record(true),
      districts:districts.map((d,i)=>i===world.cityId?null:d.record(false))});
  }
  // V1 retained the number posted abroad, but dropped the posting details
  // on arrival. Match registrations to existing garrisons, never add troops.
  function restorePostings(load,initial){
    const home=8;
    const travelling=world.armies.reduce((sum,m)=>sum+(m.units[home]||0),0);
    let left=Math.max(0,(load.out||0)-travelling);
    if(!left)return;
    const posted=left;
    const nearby=new Set(links[home]);
    const hosts=world.cities.filter(c=>c.id!==home&&c.f===0)
      .sort((a,b)=>Number(nearby.has(b.id))-Number(nearby.has(a.id)));
    for(const c of hosts){
      const base=initial[c.id];
      const gain=c.troops-(base.f===0?base.troops:0);
      if(gain<=0)continue;
      c.posts[home]=Math.min(gain,left);
      left-=c.posts[home];
      if(!left)break;
    }
    // A later dispatch may have erased all evidence of the receiving
    // garrison. Release those untraceable registrations, not the population.
    load.out-=left;
    report('接续成都旧档，按驻军增量补录外派军籍 '+(posted-left)+' 人。'+
      (left?'另有 '+left+' 人驻地不详，解除外派登记。':''),home,'军');
  }
  let pendingLayout=false,epoch=0,scenario,campaigns;
  const lookup=id=>id===0?campaigns.legacy:campaigns.scenarios.find(e=>e.id===id);
  function initialize(m){
    roadAtlas??=makeRoads(m.survey||require('../city/roads.js').liveRoadSurvey());
    scenario=m;
    links=m.links;
    const defaults=typeof module==='undefined'?null:require('../game.js');
    campaigns=m.campaigns||defaults;
    sitesByCity=m.sites||(defaults&&require('../../data/live-sites.js'));
    officers=m.officers||defaults.officers;
    let load;
    try{load=JSON.parse(m.save)}catch{}
    const savedEra=lookup(load?.scenarioId??0);
    const valid=(e,f)=>Number.isInteger(f)&&!!e?.factions[f];
    // Only migrate known prefixes. The appended cities take the saved era's defaults.
    const count=load?.cities?.length;
    const oldAtlas=(count===229&&m.cities[count]?.name==='沃沮')||
      (count===241&&m.cities[count]?.name==='楼兰');
    if(![1,2].includes(load?.v)||!savedEra||(!oldAtlas&&load.cities?.length!==m.cities.length)||load.grid?.length!==N||
       !Number.isSafeInteger(load.day)||load.day<0||!valid(savedEra,load.player??0)||
       !load.cities.every((c,i)=>c?.id===i&&valid(savedEra,c.f)))load=null;
    era=load?savedEra:lookup(m.scenarioId??campaigns.defaultId);
    calendarOffset=(era.month-1)*30;
    const player=load?.player??m.player??0,home=era.factions[player].home;
    const cities=m.cities.map((c,i)=>{
      const old=load?.cities[i],troops=old?.troops??era.troops[i];
      return {...c,rank:c.rank??defaults?.atlas.places[i].rank??3,kind:c.kind??defaults?.atlas.places[i].kind,
        f:old?.f??era.owners[i],troops,stock:old?.stock??Math.floor(troops*2.4),
        tax:old?.tax??0,hero:old?.hero??era.heroes[i],morale:old?.morale??c.morale,wall:old?.wall??c.wall,
        posts:old?.posts||{},appointed:old?.appointed||0};
    });
    const cityId=load?(load.v===1?8:load.cityId):home;
    const day=load?.day||0,hour=Number.isInteger(load?.hour)&&load.hour>=0&&load.hour<24?load.hour:8;
    world={v:2,scenarioId:era.id,player,cityId:cities[cityId]?cityId:home,day,hour,cities,
      seed:load?.seed??m.seed??era.id,difficulty:load?.difficulty??m.difficulty??1,status:load?.status||'playing',
      peace:era.factions.map((_,f)=>load?.peace?.[f]??0),cooldown:era.factions.map((_,f)=>load?.cooldown?.[f]??0),
      loyalty:era.loyalty.map((f,i)=>load?.loyalty?.[i]??f),
      sequence:load?.sequence||0,phase:0,
      armies:(load?.armies||[]).map(a=>a.units?a:{from:a.from,to:a.to,f:0,n:a.n,start:day,due:a.due,
        tid:0,units:a.local?{[a.from]:a.local}:{},hero:cities[a.from].hero,morale:cities[a.from].morale}),
      log:load?.log?.length?load.log:[],battle:load?.battle||null};
    for(const m of world.armies)if(!m.mid)m.mid=++world.sequence;
    if(load?.v===1){
      world.log=world.log.map(l=>({...l,id:8,type:'民'}));
      restorePostings(load,m.cities.map((c,i)=>({...c,f:era.owners[i],troops:era.troops[i]})));
    }
    if(!world.log.length)report(cities[world.cityId].name+'开市，粮车入城。',world.cityId,'令');
    speed=escort=0;clock=load?.phase>=0&&load.phase<1?load.phase*hourMs:0;building=false;focus=showTraffic=true;
    districts=cities.map((c,i)=>district(c,i===world.cityId?load:load?.districts?.[i]));
    const completeBattle=(battle,result)=>{
      if(battle!==world.battle)return;
      battleNotice=armies.battleResult(battle,result)||'';
      world.battle=null;speed=0;clock=0;
      if(!world.cities.some(c=>c.f===world.player))world.status='lost';
      else if(world.cities.every(c=>c.f===world.player))world.status='won';
    };
    battleEngine=makeBattle(world,officers,era.factions,completeBattle);
    if(fieldKernel)battleEngine.useKernel(fieldKernel);
    armies=makeArmies(world,links,book,officers,districts,report,era.factions,battleEngine);
    battleEngine.restore();
    // Keep an in-progress save at its exact time and speed until the
    // restored field is visible. This transient flag is never serialized.
    waitingForField=!!(m.waitForField&&world.battle);
    active=districts[world.cityId];active.warm(m.elevation);
    epoch++;pendingLayout=false;
  }
  function snapshot(layout=false,msg='',save=true,deployed=null){
    const {day,log,cities,cityId,player,status,peace,cooldown,loyalty,difficulty}=world;
    if(escort&&!world.armies.some(m=>m.mid===escort))escort=0;
    const {s,stats}=active;
    const data={scenarioId:era.id,fraction:clock/hourMs,day,hour:world.hour,calendar:calendar(day),cityId,epoch,player,status,difficulty,peace,cooldown,loyalty,
      gold:s.gold,food:s.food,pop:s.pop,stats,trained:s.trained,target:s.target,
      silk:s.silk,brocade:s.brocade,reserve:s.reserve,arms:s.arms,costs:stats.prices,days:stats.days,
      policy:s.policy,advisor:s.advisor,training:s.training,builds:s.builds,village:s.village,
      streak:s.streak,armies:world.armies,log,msg,speed:world.battle?0:rate(),focus,
      threats:world.armies.map((_,i)=>i).filter(i=>{
        const m=world.armies[i];
        return m.f!==player&&cities[m.to].f===player&&peace[m.f]<=m.due;
      }).sort((a,b)=>world.armies[a].due-world.armies[b].due||(world.armies[a].startHour||0)-(world.armies[b].startHour||0)),
      cities:cities.map(c=>[c.troops,c.stock,c.f,c.morale,c.tax,c.wall,c.hero,c.appointed]),
      provinces:districts.map(({s,stats})=>({pop:s.pop,food:s.food,gold:s.gold,works:s.builds.length,
        next:s.builds.length?Math.min(...s.builds.map(b=>b.due))-day:0,
        village:s.village,net:stats.net,trade:stats.trade,offline:stats.offline,trained:s.trained,stable:stats.ops[22],depot:stats.ops[24]}))};
    if(layout&&!focus){
      pendingLayout=true;
      data.grid=active.uses();
    }else if(layout||focus&&pendingLayout){
      Object.assign(data,active.layout());pendingLayout=false;
    }
    if(active.waterPreview!==snapshot.preview){data.waterPreview=active.waterPreview;snapshot.preview=active.waterPreview}
    if(deployed)data.deployed=deployed;
    if(world.battle)data.battle=world.battle;
    if(save)data.save=serialize();
    send(data);
  }
  function day(interactive=false){
    if(world.status!=='playing')return false;
    world.day++;world.phase=0;armies.advance(interactive);
    let changed=false;
    for(const d of districts){
      if(d.day()&&d===active)changed=true;
    }
    return changed;
  }
  function advanceHours(hours,interactive=false){
    let changed=false;
    while(hours>0&&world.status==='playing'){
      // Jump to the next midnight or arrival. Empty hours never run the city economies.
      const end=Math.min(24,world.hour+hours);
      let next=end;
      for(const m of world.armies)if(m.due===world.day&&m.startHour>world.hour)next=Math.min(next,m.startHour);
      hours-=next-world.hour;
      world.hour=next%24;
      if(!world.hour){
        changed=day(interactive)||changed;
        if(world.battle)break;
      }
       else if(world.armies.length){
         armies.arrivals(interactive);
         if(world.battle)break;
       }
    }
    if(world.cities[world.cityId].f!==world.player)building=false;
    if(world.status!=='playing'){building=false;speed=0;clock=0}
    return changed;
  }
  function receive(m){
    const type=m.type;
    if(type==='hidden'){hidden=!!m.value;last=performance.now();return}
    if(type==='init'){initialize(m);return snapshot(true)}
    if(type==='battleKernel'){
      const instantiate=typeof module==='undefined'?battleKernel:require('../battle/engine.js').battleKernel;
      fieldKernel=instantiate(m.compiled);
      battleEngine?.useKernel(fieldKernel);
      return send({kernelReady:!!fieldKernel});
    }
    if(!world)return;
    if(type==='battleReady'){
      if(m.epoch===epoch&&world.battle?.id===m.id){waitingForField=false;last=performance.now()}
      return;
    }
    if(type==='battle'){
      if(!world.battle||waitingForField)return;
      battleNotice='';
      battleEngine.command(m);
      const notice=battleNotice;battleNotice='';
      return snapshot(false,notice,true);
    }
    if(type==='reset'){
      const id=m.scenarioId??campaigns.defaultId,player=m.player??0;
      if(!Number.isInteger(player)||!lookup(id)?.factions[player])return;
      initialize({...scenario,scenarioId:id,player,difficulty:m.difficulty??1,save:m.save,elevation:m.elevation,seed:m.seed});
      return snapshot(true);
    }
    if(type==='switch'){
      if(!Number.isInteger(m.id)||world.cities[m.id]?.f!==world.player)return snapshot(false,'此城不在我军治下',false);
      building=false;focus=showTraffic=true;active.cool();
      world.cityId=m.id;active=districts[m.id];active.warm(m.elevation);
      epoch++;return snapshot(true);
    }
    if(m.epoch!==undefined&&m.epoch!==epoch)return;
    if(type==='focus'){
      focus=!!m.value;if(!focus)building=false;
      active.traffic(focus&&showTraffic);
      return snapshot(false,'',false);
    }
    if(type==='traffic'){
      showTraffic=!!m.value;active.traffic(focus&&showTraffic);
      if(showTraffic&&focus&&!hidden)send({agents:active.poses(),epoch});
      return;
    }
    const city=world.cities[world.cityId],ours=city.f===world.player;
    if(type==='building'){building=focus&&ours&&world.status==='playing'&&m.value===true;return}
    if(type==='well'){
      if(ours&&building&&focus&&!hidden){
        const well=active.wellAt(m.a);
        if(well)send({well,revision:m.revision,epoch});
      }
      return;
    }
    if(type==='household'){
      if(ours)send({household:active.household(m.i),i:m.i,epoch});
      return;
    }
    if(type==='save'){send({manual:serialize()});return}
    if(world.status!=='playing')return snapshot(false,'战局已定',false);
    if(type==='escort'){
      escort=world.armies.some(a=>a.mid===m.mid)?m.mid:0;
      if(escort&&m.resume&&!speed)speed=1;
      last=performance.now();return snapshot(false,'',false);
    }
    if(type==='speed'){
      if([0,1,3,8].includes(m.value)){speed=m.value;escort=0}
      last=performance.now();return snapshot(false,'',!speed&&world.armies.length>0);
    }
    if(type==='step'){
      if(world.battle)return snapshot(false,'战场进行中',false);
      const hours=m.hours??m.days*24;
      if(Number.isSafeInteger(hours)&&hours>=0)return snapshot(advanceHours(hours));
      return;
    }
    if(type==='march'){
      const before=world.sequence;
      world.phase=clock/hourMs;
      const msg=armies.dispatch(m.from,m.to,m.n,m.tid,world.player,m.manual===true);
      snapshot(false,msg, true,world.sequence===before?null:world.sequence);
      return;
    }
    if(!ours)return snapshot(false,'仅可经营己方城池',false);
    const {s}=active;
    let msg='';
    if(type==='edit'||type==='construct'){
      if(!building||!focus||hidden)return snapshot(false,'请先进入建造模式',false);
      const previous=s.grid;
      msg=type==='construct'?active.construct(m):active.edit(m.ids,m.k);
      return snapshot(previous!==s.grid,msg,previous!==s.grid);
    }else if(type==='policy'||type==='advisor')msg=active.govern(type,m.id);
    else if(type==='levy'&&Number.isSafeInteger(m.delta))s.target=Math.max(0,Math.min(1200,s.target+m.delta));
    else if(type==='ship'){
      if(s.food<1000)msg='本城须有至少 1,000 份民粮';
      else if(city.stock>149500)msg='军仓余量不足 500 份';
      else{s.food-=500;city.stock+=500;msg=city.name+'向军仓调粮 500 份';report(msg,city.id,'军')}
    }else if(type==='governor')msg=armies.governor(city.id,m.hero);
    else if(type==='truce')msg=armies.truce(city.id,m.f);
    else return;
    snapshot(false,msg);
  }
  function tick(now){
    const elapsed=Math.min(2000,now-last);last=now;
    if(!active||hidden)return;
    if(world.battle){
      if(!waitingForField&&battleEngine.tick(elapsed/1000)){
        // The strategic clock is frozen. Keep the autosave current
        // without rebuilding every city's UI on each simulation tick.
        if(world.battle)send({battleOnly:true,epoch,battle:world.battle,save:serialize()});
        else{
          const notice=battleNotice;battleNotice='';
          snapshot(false,notice,true);
        }
      }
      return;
    }
    if(!speed)return;
    clock+=elapsed*rate();
    const hours=Math.floor(clock/hourMs);
    let layout=false;
    if(hours){
      clock-=hours*hourMs;
      const dayBefore=world.day,forces=world.armies.length;
      layout=advanceHours(hours,true);
      if(dayBefore!==world.day||forces!==world.armies.length||layout)snapshot(layout);
      else send({timeOnly:true,epoch,fraction:clock/hourMs,hour:world.hour,calendar:calendar(world.day),save:serialize()});
    }
    if(!hours&&world.armies.length)send({travel:clock/hourMs,epoch});
    if(focus&&showTraffic&&active.moving&&!layout)send({agents:active.poses(),epoch});
  }
  return {receive,tick};
}
if(typeof module!=='undefined')module.exports={chengduSimulation};

function chengduThread(){
  const engine=chengduSimulation(data=>{
    const buffers=data.mesh?Object.values(data.mesh).filter(ArrayBuffer.isView).map(a=>a.buffer):
      data.agents?[data.agents.buffer]:[];
    postMessage(data,buffers);
  });
  onmessage=e=>engine.receive(e.data);
  // Some engines reject the compiled module when deserializing it in a
  // worker. Release the pending battle entry with the JS rules intact.
  onmessageerror=()=>postMessage({kernelReady:false});
  setInterval(()=>engine.tick(performance.now()),80);
}
