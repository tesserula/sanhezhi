// SPDX-License-Identifier: MPL-2.0
'use strict';
// Build the campaign survey once from the same seeded streets as the 3D
// scene. No house scan or elevation search is needed when switching cities.
const fs=require('node:fs'),path=require('node:path');
const World=require('../src/world/geography.js');
const Plans=require('../src/world/cities/plans.js');
const {chengduWorks}=require('../src/city/works.js');
const {liveRoads,liveRoadSurvey}=require('../src/city/roads.js');
global.window=global;
global.THREE=require('../vendor/three.min.js');
global.HanWorld=World;
global.HanPlans=Plans;
require('../src/world/render/painter.js');
require('../src/world/cities/cities.js');
const geo=World.create();
const round=n=>Math.round(n*1000)/1000;
function approach(t,p){
  // Face the gate from outside. Prefer flat, dry ground to the compass north.
  // The x=6 trunk road always reaches the real bridge of the chosen gate.
  geo.configure(t.x,t.z,1.2);
  const options=[];
  for(const g of p.gates){
    const turn=(g.side+2)%4,a=turn*Math.PI/2,co=Math.cos(a),si=Math.sin(a);
    const gateX=g.x*co-g.z*si,gateZ=g.x*si+g.z*co;
    const edge=Math.min(...p.nodes.map(([x,z])=>x*si+z*co));
    const reach=p.open.includes(g.side)?18:p.moat?30+p.moat:18;
    const z=Math.min(edge-reach-27,gateZ-reach-31)-336;
    const x=gateX+240;
    let water=0,slope=0,relief=0;
    const c=Math.cos(t.angle+a),s=Math.sin(t.angle+a);
    const hh=(u,v)=>geo.surface(t.x+.001*(u*c+v*s),t.z+.001*(v*c-u*s))*1000;
    const h=hh(0,0);
    for(let j=-7;j<=7;j++)for(let i=-11;i<=11;i++){
      const u=x+i*48,v=z+j*48;
      const wx=t.x+.001*(u*c+v*s),wz=t.z+.001*(v*c-u*s);
      if(geo.shore(wx,wz)<.028)water++;
      const level=hh(u,v),dx=hh(u+24,v)-level,dz=hh(u,v+24)-level;
      slope+=Math.hypot(dx,dz);relief=Math.max(relief,Math.abs(level-h));
    }
    const score=water*250+slope/22+relief*.47+(gateZ-edge)*.3+(g.main?0:1)+(turn?2:0);
    options.push({turn,x:round(x),z:round(z),gate:round(gateZ-reach),water,score});
  }
  const {turn,x,z,gate,water}=options.sort((a,b)=>a.score-b.score)[0];
  if(water)console.warn(t.name,'near water',water);
  return {turn,x,z,gate};
}

function reserve(t,p){
  const result=[],limit=Math.min(12,Math.max(1,Math.round(Math.sqrt(p.area)*3+t.rank)));
  const fixed=[...p.districts,...p.links,...p.gates.map(g=>({...g,w:24,d:24}))];
  for(const c of p.canals)fixed.push(c.axis?{x:c.at,z:0,w:c.width+6,d:p.d}:{x:0,z:c.at,w:p.w,d:c.width+6});
  if(p.divider!==null)fixed.push({x:p.divider,z:0,w:10,d:p.d});
  if(p.cross!==null)fixed.push({x:0,z:p.cross,w:p.w,d:10});
  for(const o of p.streets)fixed.push({...o,w:o.yaw?o.length:o.width,d:o.yaw?o.width:o.length});
  // Index the eaves, including the angled side rooms. A legal site must
  // have a clear square, plus a path to an existing public street.
  const bins=new Map();
  for(const h of p.homes){
    const c=Math.abs(Math.cos(h.angle)),s=Math.abs(Math.sin(h.angle));
    const box={x:h.x,z:h.z,w:h.w*c+h.d*s+2.3,d:h.d*c+h.w*s+2.3};
    const index=Math.floor(h.x/64)*1024+Math.floor(h.z/64);
    if(!bins.has(index))bins.set(index,[]);
    bins.get(index).push(box);
  }
  const close=(x,z,w,d,o)=>Math.abs(x-o.x)<(w+o.w)*.5&&Math.abs(z-o.z)<(d+o.d)*.5;
  const streets=p.streets.slice().sort((a,b)=>b.length-a.length);
  const room=(x,z,r)=>[-r,r].every(dx=>[-r,r].every(dz=>p.inside(x+dx,z+dz)));
  for(const w of [38,30,25,21,18,17,16]){
    if(result.length>=limit||(w<18&&result.length))break;
    for(const st of streets){
      const axis=!!st.yaw;
      const count=Math.max(1,Math.round((st.length-w)/(w<18?1.5:7)));
      const span=Math.max(0,st.length-w-3);
      for(let j=0;j<count;j++){
        const along=span*((j+.5)/count-.5);
        for(const dir of [1,-1]){
          const front=round((st.width+w)/2+(w<18?2.6:3.8));
          const x=round(st.x+(axis?along:dir*front)),z=round(st.z+(axis?dir*front:along));
          if(result.some(([u,v,b])=>Math.hypot(x-u,z-v)<Math.max(w<24?42:74,(b+w)*.77)))continue;
          if(fixed.some(o=>close(x,z,w+4,w+4,o))||!room(x,z,w/2+(w<18?6:9)))continue;
          const r=w/2,dx=axis?0:dir,dz=axis?dir:0;
          let used=false;
          for(let i=Math.floor(x/64)-1;i<=Math.floor(x/64)+1&&!used;i++)
            for(let k=Math.floor(z/64)-1;k<=Math.floor(z/64)+1&&!used;k++){
              const list=bins.get(i*1024+k);
              if(list?.some(o=>close(x,z,w+2,w+2,o)||close(x-dx*r,z-dz*r,dx?19:5,dz?19:5,o)))used=true;
            }
          if(used)continue;
          // Keep block boundary walls on the outside of the plot.
          if(p.wards.some(b=>b.sections.length===1&&b.sections[0].w===b.w&&close(x,z,w,w,b)&&
            (Math.abs(b.x-x)+r>b.w/2-.8||Math.abs(b.z-z)+r>b.d/2-.8)))continue;
          result.push([x,z,w,axis?(dir>0?2:0):(dir>0?3:1),front]);
          if(w<18)return result;
        }
      }
    }
  }
  if(result.length<=limit)return result;
  // Long avenues can fill an entire city's quota. Survey every street at
  // this width first, then spread the plots across the walled districts.
  const chosen=[];
  while(chosen.length<limit){
    let best=-1,index=0;
    for(const [i,[x,z,w]] of result.entries()){
      const distance=chosen.length?
        Math.min(...chosen.map(([a,b])=>Math.hypot((x-a)/p.w,(z-b)/p.d))):
        1.5-Math.hypot(x/p.w,z/p.d);
      const score=distance*(.85+.15*w/38);
      if(score>best){best=score;index=i}
    }
    chosen.push(result.splice(index,1)[0]);
  }
  return chosen;
}
const out=geo.towns.map(t=>{
  const p=HanCities.streetPlan(t,{vacant:[]});
  if(t.kind==='chengdu'){
    const base=chengduWorks();
    return {id:t.id,turn:0,x:base.origin.x,z:base.origin.z,gate:base.gates[0].z,second:base.gates[1].x,
      lots:base.vacant.map(o=>[o.x,o.z,o.w,o.side,o.front])};
  }
  return {id:t.id,...approach(t,p),lots:reserve(t,p)};
});
// Keep the starting courtyards off the same highways used by free construction.
const survey=liveRoads(liveRoadSurvey(geo));
for(const site of out){
  const blocked=survey.district(chengduWorks(site)).rightOfWay();
  if(blocked.length)site.clear=blocked;
}
const src='/* Generated by tools/live-sites.cjs. Metres in local city coordinates. */\n'+
  '(function(root){\n  const sites=[\n    '+out.map(s=>JSON.stringify(s)).join(',\n    ')+
  '\n  ];\n  if(typeof module!=="undefined")module.exports=sites;\n  else root.HanSites=sites;\n})(globalThis);\n';
fs.writeFileSync(path.resolve(__dirname,'../data/live-sites.js'),src);
console.log('towns',out.length,'lots',out.reduce((n,p)=>n+p.lots.length,0),'without sites',out.filter(p=>!p.lots.length).map(p=>geo.towns[p.id].name));
