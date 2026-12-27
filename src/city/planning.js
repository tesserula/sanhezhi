// SPDX-License-Identifier: MPL-2.0
/* City plans inside the walls. Read-only ids are outside the address space of
 * both the 23 × 15 suburban grid and the individually surveyed vacant lots. */
function chengduPlanning(plan,land,rules){
  'use strict';
  // Variable-length street frontages follow the infill ids. Historic ids
  // must not move when a new frontage is added or demolished.
  const {vacant,size}=land,first=1_000_000;
  const protectedLots=[],painted=[];
  const add=(type,label,tint,o,sections=[o])=>{
    const item={...o,type,label,tint,sections,id:first+protectedLots.length};
    protectedLots.push(item);return item;
  };
  const historic=add('city',(land.name||'成都')+'旧城','#dad1a2',{x:0,z:0},[]);
  const kinds={palace:['宫苑','#d7b579'],office:['官署','#b1b0ef'],market:['市肆','#f5aa55'],granary:['粮仓','#e4c167']};
  Object.assign(kinds,{craft:['工坊','#d7886b'],garden:['苑囿','#b7c373'],estate:['府第','#c7b9a0'],
    terraces:['台榭','#cbb079'],relay:['驿馆','#dbb079'],kiln:['窑场','#da8a60']});
  const districts=plan.districts.map(o=>{
    const [usage,tint]=kinds[o.kind]||['地标','#d7b579'];
    return add('landmark',o.title,tint,{...o,usage});
  });
  const gates=plan.gates.map(o=>add('gate',o.title,'#e4c167',{...o,w:o.side%2?17:o.main?32:16,d:o.side%2?o.main?32:16:17}));
  const streets=plan.streets.map(o=>add('street','城内街道','#dcc8a1',
    {...o,w:o.yaw?o.length:o.width,d:o.yaw?o.width:o.length}));
  const wards=plan.wards.map(o=>{
    const commercial=o.shops>0&&o.shops>=o.courts*.32;
    const usage=o.yard?'园圃':commercial?'沿街市肆':'里坊';
    return add('ward',usage,o.yard?'#d5cc70':commercial?'#e9a04d':'#82c89a',{...o,usage},o.sections);
  });
  const walls=[];
  if(plan.divider!=null)walls.push(add('wall','中垣','#d5cba3',{x:plan.divider,z:0,w:7,d:plan.d*.97}));
  if(plan.cross!=null)walls.push(add('wall','横垣','#d5cba3',{x:0,z:plan.cross,w:plan.w*.97,d:7}));
  for(const o of plan.links)walls.push(add('wall',o.title,'#d5cba3',o));
  for(const c of plan.canals){
    const middle=(c.from+c.to)*.5,len=c.to-c.from;
    walls.push(add('canal','城渠','#6fa5b3',c.axis?{x:c.at,z:middle,w:c.width,d:len}:{x:middle,z:c.at,w:len,d:c.width}));
  }
  const lots=vacant.map((o,j)=>({...o,type:'lot',label:'城内 '+(j+1)+' 号地',tint:'#ffe8a9',sections:[o]}));
  painted.push(...wards,...streets,...districts,...walls,...gates);
  const has=(r,x,z)=>Math.abs(r.x-x)<=r.w/2&&Math.abs(r.z-z)<=r.d/2;
  function pick(x,z){
    if(Math.abs(x)>plan.w/2+13||Math.abs(z)>plan.d/2+13)return -1;
    for(const o of gates)if(has(o,x,z))return o.id;
    if(!plan.inside(x,z))return -1;
    for(const o of lots)if(has(o,x,z))return o.id;
    for(const o of districts)if(has(o,x,z))return o.id;
    for(const o of walls)if(has(o,x,z))return o.id;
    for(const o of streets)if(has(o,x,z))return o.id;
    for(const o of wards)if(has(o,x,z)&&o.sections.some(r=>has(r,x,z)))return o.id;
    return historic.id;
  }
  function get(i){return i<first?lots[i-size]:protectedLots[i-first]}
  const unavailable='城内受保护，不能拆除';
  function blocked(i,k,grid){
    if(i<size||!k)return '';
    if(k===10)return unavailable;
    if(i>=first)return '旧城已建地块受保护，请选择金框空地';
    if(grid[i])return '城内已建地块不能改建或拆除';
    if(k===1)return '城内已有街巷，可直接补建分区或设施';
    return '';
  }
  let lastKey,groups,visible,outline;
  // At city scale a plot can be only two pixels across. Match its visible
  // plus sign as well as the exact polygon, preferring the nearest marker.
  function marker(x,y,grid,radius,near){
    if(!visible)return -1;
    let best=-1;
    for(const o of lots){
      const p=visible.get(o.id)?.p;
      if(!p||grid[o.id]||p.distance<=near)continue;
      const d=Math.hypot(x-p.x,y-p.y);
      if(d<=radius){best=o.id;radius=d}
    }
    return best;
  }
  // Cache projections per camera pose, including off-screen rejection. Pointer
  // feedback and the simulation clock can reuse the paths without rebuilding.
  function draw(g,project,tag,key,w,h,state,tool,hover,stroke,colors,near,caption){
    if(lastKey!==key){
      lastKey=key;groups=new Map();visible=new Map();
      function polygon(path,pts){
        if(pts.some(p=>p.distance<=near)||pts.every(p=>p.x<0)||pts.every(p=>p.y<0)||
          pts.every(p=>p.x>w)||pts.every(p=>p.y>h))return false;
        path.moveTo(pts[0].x,pts[0].y);
        for(let i=1;i<pts.length;i++)path.lineTo(pts[i].x,pts[i].y);
        path.closePath();return true;
      }
      outline=new Path2D();
      for(const segment of plan.walls){
        const a=project(...segment.a),b=project(...segment.b);
        if(a.distance<=near||b.distance<=near)continue;
        outline.moveTo(a.x,a.y);outline.lineTo(b.x,b.y);
      }
      for(const o of [...painted,...lots]){
        let path=null;
        for(const r of o.sections){
          const x=r.x,z=r.z,u=r.w/2,v=r.d/2;
          const pts=[project(x-u,z-v),project(x+u,z-v),project(x+u,z+v),project(x-u,z+v)];
          const part=new Path2D();
          if(!polygon(part,pts))continue;
          path??=new Path2D();path.addPath(part);
        }
        if(!path)continue;
        const p=project(o.x,o.z);
        visible.set(o.id,{path,p});
        if(o.type!=='lot'){
          if(!groups.has(o.tint))groups.set(o.tint,new Path2D());
          groups.get(o.tint).addPath(path);
        }
      }
    }
    g.save();g.lineJoin='round';
    for(const [color,path] of groups){
      g.fillStyle=color+'41';g.strokeStyle=color+'9b';g.lineWidth=.86;
      g.fill(path);g.stroke(path);
    }
    g.strokeStyle='#d5bd88bc';g.lineWidth=2;g.stroke(outline);
    if(caption){
      for(const d of districts){
        const p=visible.get(d.id)?.p;
        if(p)caption(p,d.label,d.tint);
      }
    }
    for(const o of lots){
      const match=visible.get(o.id);
      if(!match)continue;
      const {path,p}=match,k=state.grid[o.id];
      const tint=k?colors[k]:'#ffe394',held=state.civic?.plots.includes(o.id);
      g.fillStyle=tint+(held?'30':k?'74':'70');g.fill(path);
      if(held)g.setLineDash([4,3]);
      g.strokeStyle='#332211cb';g.lineWidth=3;g.stroke(path);
      g.strokeStyle=tint;g.lineWidth=1.6;g.stroke(path);
      if(held)g.setLineDash([]);
      if(k||o.id===hover||p.distance<=near)continue;
      const r=w<510?5.25:6.6;
      g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);g.fillStyle='#332711';g.fill();
      g.lineWidth=1.2;g.stroke();
      g.beginPath();g.moveTo(p.x-r*.57,p.y);g.lineTo(p.x+r*.57,p.y);
      g.moveTo(p.x,p.y-r*.57);g.lineTo(p.x,p.y+r*.57);g.stroke();
    }
    const selected=stroke?.size?[...stroke][0]:hover;
    if(selected>=size){
      const o=get(selected),match=visible.get(selected);
      if(o&&match){
        const {path,p}=match;
        const k=state.grid[selected],forbidden=blocked(selected,tool,state.grid);
        const color=forbidden?'#ffac8f':tool?colors[tool]:o.tint;
        g.fillStyle=color+'4a';g.strokeStyle=color;g.lineWidth=2.4;g.fill(path);g.stroke(path);
        const status=state.civic?.plots.includes(selected)?rules.title(k)+' · 留地，可撤回':
          k?state.names[k]+(state.builds.some(b=>b.i===selected)?' · 在建':' · 禁拆'):
          o.type==='lot'?tool&&!forbidden?'规划'+rules.title(tool):'可补建':'不可拆';
        tag({x:p.x,y:p.y-21},o.label+' · '+status,color);
      }
    }
    g.restore();
  }
  // In the compatibility view draw the same surveyed houses, roofs, gates,
  // trees and worker-built road patches on paper. No zoning colours here.
  let survey;
  function village(g,project,data,inner,town){
    const a=project(0,0),b=project(1,0),scale=Math.hypot(b.x-a.x,b.y-a.y);
    g.save();g.translate(a.x,a.y);g.scale(scale,scale);if(!inner)g.rotate(land.angle);g.lineJoin='round';
    function box(x,z,w,d,c){
      g.fillStyle=c;g.fillRect(x-w/2,z-d/2,w,d);
    }
    function compound(o){
      g.strokeStyle='#52483a';g.lineWidth=1.1;
      g.strokeRect(o.x-o.w/2,o.z-o.d/2,o.w,o.d);
    }
    function roof(x,z,w,d,angle=0,type=1){
      g.save();g.translate(x,z);g.rotate(-angle);
      box(.74,1.64,w+1.4,d+1.6,'#241a159c');
      box(0,0,w+.87,d+1.13,type===3?'#86704a':type===2?'#654937':'#343b3c');
      box(0,-d*.25,w,d*.5,type===3?'#bda16a':type===2?'#905f43':'#596264');
      box(0,0,w+1,.53,'#988366');
      g.restore();
    }
    function buildings(o){
      for(const h of o.homes){
        if(o===data&&inner!==land.inner(h.x,h.z))continue;
        roof(h.x,h.z,h.w,h.d,h.angle,h.type);
      }
      for(const t of o.trees){
        if(o===data&&inner!==land.inner(t.x,t.z))continue;
        const r=t.h*(t.pine?.19:.31);
        g.fillStyle='#28351dd6';g.beginPath();g.arc(t.x+.53,t.z+.83,r,0,Math.PI*2);g.fill();
        g.fillStyle=t.pine?'#3a5135':'#667a36';g.beginPath();g.arc(t.x,t.z,r*.9,0,Math.PI*2);g.fill();
      }
    }
    if(inner){
      survey??=plan.homes?plan:HanCities.streetPlan(town,land);
      g.beginPath();for(const pt of plan.nodes)g.lineTo(...pt);
      g.closePath();g.strokeStyle='#638584';g.lineWidth=55;g.stroke();
      g.strokeStyle='#594d3d';g.lineWidth=24;g.stroke();
      g.strokeStyle='#ac9872';g.lineWidth=19;g.stroke();
      g.fillStyle='#98886c';g.fill();g.clip();
      for(const o of streets)box(o.x,o.z,o.w,o.d,'#bdab8a');
      for(const o of wards)for(const r of o.sections){
        box(r.x,r.z,r.w,r.d,o.yard?'#7d7c4f':'#928362');
        compound(r);
      }
      buildings(survey);
      for(const o of districts){
        box(o.x,o.z,o.w,o.d,'#a48e69');compound(o);
        const court=o.kind==='palace'||o.kind==='office';
        const columns=court?5:Math.ceil(o.w/31),rows=court?4:Math.ceil(o.d/28);
        for(let u=0;u<columns;u++)for(let v=0;v<rows;v++){
          if(court&&u===2)continue;
          const x=o.x+((u+.5)/columns-.5)*o.w,z=o.z+((v+.5)/rows-.5)*o.d;
          const w=o.w/columns*.66,d=o.d/rows*.46;
          if(o.kind==='granary'){
            g.fillStyle='#b69855';g.beginPath();g.arc(x,z,w*.42,0,Math.PI*2);g.fill();
          }else roof(x,z,w,d,0,court?5:2);
        }
        if(court)roof(o.x,o.z-o.d*.19,o.w*.31,o.d*.13);
      }
      for(const o of walls)box(o.x,o.z,o.w,o.d,o.type==='canal'?'#53828a':'#685b46');
      for(const o of gates)roof(o.x,o.z,o.w,o.d);
    }
    const {positions:pos,surfaces,colors,normals,pieces}=data;
    const channel=f=>Math.round(255*Math.min(1,Math.pow(f,1/2.2)));
    for(let i=0;i<pos.length;i+=12){
      if(inner!==land.inner(pos[i],pos[i+2])||Math.abs(normals[i+1])<.81)continue;
      const mat=surfaces[i+2];
      const dye=mat===14?'#c1ad88':mat===11?'#618888':
        'rgb('+channel(colors[i])+','+channel(colors[i+1])+','+channel(colors[i+2])+')';
      g.fillStyle=dye;g.strokeStyle=dye;g.lineWidth=.32;
      g.beginPath();
      for(let j=i;j<i+12;j+=3)g.lineTo(pos[j],pos[j+2]);
      g.closePath();g.fill();g.stroke();
    }
    for(const [name,parts] of Object.entries(pieces))for(const [x,,z,angle,m] of parts){
      if(inner!==land.inner(x,z))continue;
      if(name==='wall'||name==='stockade'){
        compound({x,z,w:44.86*m,d:44.86*m});
        roof(x+22.41*Math.sin(angle)*m,z+22.41*Math.cos(angle)*m,6.6*m,3.5*m,angle);
      }else if(name==='works'){
        for(const d of [-9,0,9])box(x,z+d*m,23*m,2*m,'#724a2b');
      }else if(name==='store'){
        g.fillStyle='#b99854';g.beginPath();g.arc(x,z,6*m,0,2*Math.PI);g.fill();
      }else if(name==='sluice')roof(x,z,3.4*m,36*m,angle,3);
      else if(name==='tower')roof(x,z,8*m,8*m,angle);
      else if(name==='loft'){
        roof(x,z,21*m,12*m,angle);roof(x-m,z-m,15*m,8*m,angle);
      }else if(name==='portico'||name==='stable')roof(x,z,18*m,7.5*m,angle,name==='stable'?3:1);
      else if(name==='well'||name==='que')roof(x,z,5*m,4*m,angle);
      else if(name==='forge'){
        g.fillStyle='#974932';g.beginPath();g.arc(x,z,3.2*m,0,2*Math.PI);g.fill();
        box(x,z,2.3*m,2.3*m,'#402b24');
      }else if(name==='mill'||name==='materials')roof(x,z,(name==='mill'?7:12)*m,5*m,angle,3);
      else if(name==='silk'||name==='herbs'||name==='arms'){
        g.save();g.translate(x,z);g.rotate(-angle);
        const palette=name==='silk'?['#b04934','#ebc171','#458889','#bb6265']:['#583a24','#ae8651'];
        for(let j=0;j<4;j++)box((j-1.5)*2*m,0,1.9*m,1.76*m,palette[j%palette.length]);
        g.restore();
      }
      else if(name==='hall'||name==='canopy')roof(x,z,(name==='hall'?20:12)*m,10*m,angle);
      else if(name==='stall'||name==='stall2')roof(x,z,4.6*m,3*m,angle,2);
    }
    buildings(data);
    g.restore();
  }
  return {get,pick,marker,draw,village,blocked,first,wards,streets,lots,districts};
}
