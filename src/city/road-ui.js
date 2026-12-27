// SPDX-License-Identifier: MPL-2.0
/* Browser side of road construction. Only the pointer ghost, projections
 * and the current terrain samples live here. The Worker replays the same
 * geometric checks before touching any account or starting a project. */
function liveRoadUI(atlas,land,geo,screen,rules){
  'use strict';
  const region=atlas.district(land),town=geo.towns[land.cityId];
  let plan,cache=null,state;
  const ground=p=>{
    const q=region.world(p),x=q.x*.001,z=q.z*.001;
    return (geo.elevation(x,z)-town.elev)*1.18;
  };
  function apply(next){
    state=next;cache=null;
    plan=region.plan(next.grid,next.roads,next.parcels);
    land.inner=(x,z)=>region.inside({x,z});
    land.clearance=plan.clearance();
  }
  function roadAt(p,r){
    const q=plan.nearest(p,Math.max(r,9));
    if(!q)return null;
    const {l}=q;
    const mode=l.kind==='road'&&state.roads[l.id]?.mode;
    const shape=({arc:'弧线',free:'连续曲线',link:'连接线'})[mode];
    const name=region.label(l)+(shape?' · '+shape:'');
    const route=l.kind==='road'&&state.roads[l.id];
    return {...q,name,order:route?.order,due:route?.due,active:l.kind==='road'?state.open[l.id]:l.kind==='lane'?state.live[l.id]:true};
  }
  function elevation(o){
    const samples=atlas.corners(o);
    for(let j=0;j<4;j++){
      const a=samples[j],b=samples[(j+1)%4];
      samples.push({x:(a.x+b.x)*.5,z:(a.z+b.z)*.5});
    }
    const h=samples.concat(o).map(ground);
    return {h:Math.max(...h)+.24,base:Math.min(...h),roadH:ground(o.foot)+.16};
  }
  function preview(k,a,b,limit,style={},snap=true,anchored=false){
    if(!a)return null;
    if(!k){
      const o=plan.pick(a),q=!o&&roadAt(a,limit);
      return {a,o,q};
    }
    if(atlas.roadSpec(k)){
      const link=style.mode==='link',r=link?Math.max(16,limit*1.5):snap?limit:0;
      const from=plan.snap(a,anchored?.2:r,!link);
      if(link&&!from.l)return {a,pin:true,error:'先选一条已有道路'};
      if(!b)return {a:from,q:from.l&&roadAt(from,limit),pin:true,control:style.control};
      if((style.mode==='arc'||style.mode==='free')&&!style.control&&!style.heading){
        return {a:from,b,aiming:true,error:atlas.length(from,b)<8?'请拉开转向点':''};
      }
      const to=plan.snap(b,r,!link);
      const order=plan.segment(from,to,state.costs[k],style,k);
      const result={...order,a:from,b:to,style,heights:[]};
      if(!order.error){
        if(order.cost>rules.bands.at(-1).limit)result.error='单段工费超过 500 金，请分段规划';
        result.heights=order.profile.map(p=>ground(p)+.17);
      }
      return result;
    }
    if(k===10){
      const t=plan.target(a,10);
      if(!t)return {a,error:'点选可拆的路段或院落'};
      const road=t.l?.kind==='road'?state.roads[t.id]:null;
      const busy=road?road.due:state.builds.some(b=>b.i===t.id);
      const planned=road?road.order&&!busy:state.civic?.plots.includes(t.id);
      return {...t,a,planned,cost:planned?0:state.costs[k],
        error:t.fixed?'官道与城门通道受保护':busy?'工程施工中，须待完工':''};
    }
    const result={...plan.row(a,b,k),a,b};
    if(!result.error){
      result.cost=result.items.length*state.costs[k];
      result.heights=result.items.map(elevation);
      const l=result.l;
      result.isolated=l?.kind==='road'?!state.open[l.id]:l?.kind==='lane'&&!state.live[l.id];
    }
    return result;
  }
  function polygon(o){
    const pts=atlas.corners(o).map(q=>screen(q,o.h)),path=new Path2D();
    if(pts.some(q=>q.distance<=0))return null;
    for(const p of pts)path.lineTo(p.x,p.y);
    path.closePath();return path;
  }
  function stroke(l,center,radius){
    if(l.curve||l.parts){
      const path=new Path2D();
      let last;
      for(const edge of atlas.curves.whole(l).parts){
        const range=atlas.clip(edge,center,radius);
        if(!range)continue;
        const a=screen(atlas.along(edge,range[0])),b=screen(atlas.along(edge,range[1]));
        if(a.distance<=0||b.distance<=0)continue;
        if(!last||Math.hypot(a.x-last.x,a.y-last.y)>.1)path.moveTo(a.x,a.y);
        path.lineTo(b.x,b.y);last=b;
      }
      return last?path:null;
    }
    const range=atlas.clip(l,center,radius);
    if(!range)return;
    const [lo,hi]=range,path=new Path2D();
    const n=Math.max(1,Math.ceil((hi-lo)/Math.max(15,radius/90)));
    let first=true;
    for(let i=0;i<=n;i++){
      const p=screen(atlas.along(l,lo+(hi-lo)*i/n));
      if(p.distance<=0){first=true;continue}
      if(first)path.moveTo(p.x,p.y);else path.lineTo(p.x,p.y);
      first=false;
    }
    return path;
  }
  function prepare(key,center,radius,w,h){
    if(cache?.key===key)return cache;
    const lines=[],lots=[],labels=new Map(),streets=[],seen=new Set();
    for(const l of plan.nearby(center,radius)){
      if(l.curve){
        if(seen.has(l.curve))continue;
        seen.add(l.curve);
      }
      const path=stroke(l,center,radius);
      if(!path)continue;
      const range=atlas.clip(l,center,radius),[lo,hi]=range;
      const p=screen(atlas.along(l,(lo+hi)*.5));
      const width=Math.max(1.6,l.width*p.scale*.001);
      lines.push({l,path,width});
      if(l.kind==='road'){
        const route=atlas.curves.whole(l);
        const mid=screen(atlas.curves.pose(route,route.len/2));
        const point=mid.x>70&&mid.x<w-70&&mid.y>62&&mid.y<h-120?mid:p;
        if(route.len*point.scale*.001>90){
          const r=state.roads[l.id],open=state.open[l.id],text=region.label(l)+' · '+(r.order?(r.due?'在建':'规划中'):open?l.width+' 米 · '+l.speed+'×':'断路');
          streets.push({p:point,text,open,score:Math.abs(point.x-w/2)+Math.abs(point.y-h/2)});
        }
      }
      if(l.kind!=='official')continue;
      // One legible name per route, away from toolbars and screen edges.
      for(const f of [.5,.38,.62,.25,.75,.12,.88]){
        const q=screen(atlas.along(l,lo+(hi-lo)*f));
        if(q.distance<=0||q.x<65||q.y<75||q.x>w-65||q.y>h-106)continue;
        const score=Math.abs(q.x-w*.5)*.34+Math.abs(q.y-h*.31);
        if(!labels.has(l.id)||labels.get(l.id).score>score)labels.set(l.id,{score,p:q,name:region.label(l)});
      }
    }
    for(const o of plan.lots){
      if(Math.abs(o.x-center.x)>radius+50||Math.abs(o.z-center.z)>radius+50)continue;
      const path=polygon(o);
      if(path)lots.push({o,path});
    }
    return cache={key,lines,lots,labels,streets:streets.sort((a,b)=>a.score-b.score)};
  }
  function paintRoad(g,path,width,outline,fill){
    g.strokeStyle=outline;g.lineWidth=width+2;g.stroke(path);
    g.strokeStyle=fill;g.lineWidth=width;g.stroke(path);
  }
  function fixed(l){return l.kind==='official'||l.kind==='ring'||l.kind==='gate'}
  function paper(g,view){
    const {key,center,radius,w,h}=view;
    g.save();g.lineCap=g.lineJoin='round';
    for(const {l,path,width} of prepare(key,center,radius,w,h).lines){
      if(fixed(l))paintRoad(g,path,width,'#4d4223b3','#ba9d70');
    }
    g.restore();
  }
  function overlay(g,view,k,colors,caption,snapping,showStreets){
    const {key,center,radius,w,h}=view,{lines,lots,labels,streets}=prepare(key,center,radius,w,h);
    g.save();g.lineCap=g.lineJoin='round';
    for(const {l,path,width} of lines){
      const isPublic=fixed(l),main=l.kind==='official';
      const surveyed=l.kind==='road'&&state.roads[l.id].order;
      const off=l.kind==='road'?!state.open[l.id]:l.kind==='lane'&&!state.live[l.id];
      const ink=surveyed?'#90e0d9':off?'#ff8b61':main?'#ffd17c':isPublic?'#e4bd77':'#e9d7a4';
      paintRoad(g,path,width,'#392a1a88',ink+(main?'7c':isPublic?'4d':'55'));
      if(main||l.kind==='road'||off){
        g.setLineDash(main?[7,6]:[3,6]);
        g.strokeStyle=ink;g.lineWidth=main?1.65:1.25;g.stroke(path);g.setLineDash([]);
      }
    }
    for(const {o,path} of lots){
      const waiting=state.civic?.plots.includes(o.id);
      const offline=!waiting&&!state.live[o.id]&&!state.builds.some(b=>b.i===o.id);
      const c=offline?'#ff8265':colors[o.k];
      if(waiting)g.setLineDash([5,3]);
      g.fillStyle=c+(waiting?'70':'49');g.fill(path);g.strokeStyle=c+'e0';g.lineWidth=waiting?2:1;g.stroke(path);
      if(waiting)g.setLineDash([]);
    }
    if(atlas.roadSpec(k)&&snapping){
      const points=cache.knots??=plan.junctions().map(n=>({...screen(n),end:n.count===1&&!n.turn}));
      for(const p of points){
        if(p.distance<=0||p.x<0||p.y<0||p.x>w||p.y>h)continue;
        const r=p.end?4.2:3.1;
        g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);
        g.fillStyle=p.end?'#312917':'#153e34';g.fill();
        g.lineWidth=1.55;g.strokeStyle=p.end?'#f9d685':'#a4d8af';g.stroke();
      }
    }
    if(caption){
      for(const {name,p} of [...labels.values()].sort((a,b)=>a.score-b.score).slice(0,w<530?1:3)){
        caption(p,name,'#ffdb91',[0,-28,28]);
      }
      if(showStreets)for(const {p,text,open} of streets.slice(0,w<530?3:7)){
        caption(p,text,open?'#ffedc0':'#ff947a',[0,-26,26]);
      }
    }
    g.restore();
  }
  function ghost(g,d,k,view,colors,tag){
    if(!d)return;
    const p=screen(d.a),q=d.b?screen(d.b):p,warning=d.error||k===10;
    const road=atlas.roadSpec(k);
    const tint=warning?'#ff9873':d.isolated?'#ffc875':road?'#ffe8a0':k?colors[k]:'#ffe8a0';
    g.save();g.lineCap=g.lineJoin='round';
    const dot=(p,r,fill)=>{
      g.lineWidth=2;g.strokeStyle='#2f2418';g.fillStyle=fill;
      g.beginPath();g.arc(p.x,p.y,r,0,Math.PI*2);g.fill();g.stroke();
      g.beginPath();g.arc(p.x,p.y,r+2,0,Math.PI*2);g.lineWidth=1.25;g.strokeStyle=fill;g.stroke();
    };
    const name=(p,text)=>{
      if(p.distance<=0)return;
      const half=6*text.length+19;
      const x=Math.max(half,Math.min(view.w-half,p.x));
      const y=Math.max(69,Math.min(view.bottom-17,p.y<104?p.y+36:p.y-35));
      tag({x,y},text,tint);
    };
    if(road&&(d.aiming||d.control||d.l?.controls)){
      const handles=d.aiming?[q]:(d.l?.controls||[d.control]).map(o=>screen(o));
      g.setLineDash([5,4]);g.lineWidth=1.6;g.strokeStyle='#fff3c8';
      g.beginPath();g.moveTo(p.x,p.y);
      for(const h of handles)g.lineTo(h.x,h.y);
      if(d.l)g.lineTo(q.x,q.y);
      g.stroke();g.setLineDash([]);
      for(const h of handles){
        g.save();g.translate(h.x,h.y);g.rotate(Math.PI/4);
        g.lineWidth=2;g.strokeStyle='#fff0bc';g.fillStyle='#124c48';
        g.fillRect(-4,-4,8,8);g.strokeRect(-4,-4,8,8);g.restore();
      }
    }
    if(d.l&&(road||k===10)){
      const path=stroke(d.l,view.center,view.radius);
      if(path){
        paintRoad(g,path,Math.max(2.5,q.scale*d.l.width*.001),'#251e15c9',tint+'c9');
        g.setLineDash([6,5]);g.strokeStyle='#fff8d7';g.lineWidth=1.5;g.stroke(path);g.setLineDash([]);
      }
    }
    if(road){
      for(const hit of d.junctions||[])dot(screen(hit),4,'#9cebd2');
      dot(p,d.a.l||d.a.relay?6:4,tint);
      if(d.b&&!d.aiming)dot(q,d.b.l||d.b.relay?6:4,tint);
      if(d.error)name(q,d.error);
      else if(d.aiming)name(q,'定转向 · '+Math.round(atlas.length(d.a,d.b))+' 米');
      else if(d.b)name(q,Math.round(d.l.len)+' 米 · '+d.cost+' 金');
      else if(d.q)name(p,(d.a.junction?'接入路口 · ':'接入')+d.q.name);
      else if(d.a.relay)name(p,'接通支路 · 运力 +500');
    }else if(!k&&d.q){
      const {l}=d.q,path=stroke(l,view.center,view.radius);
      if(path)paintRoad(g,path,Math.max(4,p.scale*l.width*.001),'#665323',tint+'ad');
      name(p,d.q.name+(d.q.order?(d.q.due?' · 在建':' · 规划中'):d.q.active?' · '+l.speed+'×':' · 断路'));
    }else{
      for(const o of d.items?.length?d.items:d.o?[d.o]:[]){
        const path=polygon(o);
        if(!path)continue;
        g.fillStyle=tint+'86';g.strokeStyle='#352715';g.lineWidth=3;g.fill(path);g.stroke(path);
        g.strokeStyle=tint;g.lineWidth=2;g.stroke(path);
        if(o.foot&&k&&k!==10&&!d.error){
          const a=screen(o),b=screen(o.foot);
          g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
          dot(b,3,tint);
        }
      }
      if(d.error){
        g.strokeStyle=tint;g.lineWidth=2.1;
        g.beginPath();g.moveTo(q.x-5,q.y-5);g.lineTo(q.x+5,q.y+5);
        g.moveTo(q.x+5,q.y-5);g.lineTo(q.x-5,q.y+5);g.stroke();name(q,d.error);
      }else if(!k&&d.o){
        const i=d.o.id;
        if(state.civic?.plots.includes(i))name(p,rules.title(d.o.k)+' · 留地');
        else name(p,state.names[d.o.k]+(state.builds.some(b=>b.i===i)?' · 在建':!state.live[i]?' · 断路':state.stats.short.includes(i)?' · 缺员':' · 通路'));
      }else if(k===10)name(p,d.planned?'撤回规划 · 免费':'拟拆'+state.names[d.k]+' · '+d.cost+' 金');
      else if(d.items?.length)name(q,rules.title(k)+' × '+d.items.length+(rules.uses[k]?' · 按需营造':' · 预计 '+d.cost+' 金'));
    }
    g.restore();
  }
  return {apply,region,roadAt,preview,paper,overlay,ghost,polygon,get plan(){return plan}};
}

