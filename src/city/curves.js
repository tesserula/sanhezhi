// SPDX-License-Identifier: MPL-2.0
/* A road order is a line, a quadratic arc, or a cubic connection. Store the
 * control points, never the screen coordinates or the sampled mesh. Shared
 * by the planning overlay, road graph, district survey and Worker. */
function liveCurves(geometry){
  'use strict';
  const {line,along,project,length,clamp,clean,valid}=geometry;
  const unit=(x,z)=>{
    const d=Math.hypot(x,z)||1;
    return {dx:x/d,dz:z/d};
  };
  const shift=(p,v,d)=>clean({x:p.x+v.dx*d,z:p.z+v.dz*d});
  const half=(a,b)=>({x:(a.x+b.x)*.5,z:(a.z+b.z)*.5});
  const parts=l=>l.parts||[l];
  const whole=l=>l.curve||l;
  // De Casteljau subdivision bounds chord error independently of camera
  // zoom. Preserve the parameter interval of each edge for smooth normals.
  function shape(a,b,controls=[],id=-1,k=1){
    const segment=(p,q)=>line(p,q,'road',id,0,undefined,k);
    const path=segment(a,b);
    if(!controls.length)return path;
    path.controls=controls;
    path.parts=[];path.len=0;
    function divide(points,start,end,depth){
      const startPoint=points[0],endPoint=points.at(-1);
      const l=segment(startPoint,endPoint);
      if(depth<10&&points.slice(1,-1).some(p=>project(p,l).d>.17)){
        let row=points;
        const left=[startPoint],right=[endPoint],mid=(start+end)/2;
        while(row.length>1){
          row=row.slice(1).map((p,i)=>half(row[i],p));
          left.push(row[0]);right.unshift(row.at(-1));
        }
        divide(left,start,mid,depth+1);
        divide(right,mid,end,depth+1);
      }else if(l.len>.0001){
        Object.assign(l,{curve:path,s:path.len,start,end});
        path.parts.push(l);path.len+=l.len;
      }
    }
    divide([a,...controls,b],0,1,0);
    return path;
  }
  function tangent(l,at){
    if(!l.curve)return {dx:l.dx,dz:l.dz};
    const {a,b,controls}=l.curve,[c,d]=controls;
    const t=l.start+(l.end-l.start)*clamp(at/l.len,0,1),v=1-t;
    const component=k=>d?v*v*(c[k]-a[k])+2*t*v*(d[k]-c[k])+t*t*(b[k]-d[k]):
      v*(c[k]-a[k])+t*(b[k]-c[k]);
    const result=unit(component('x'),component('z'));
    return result.dx||result.dz?result:{dx:l.dx,dz:l.dz};
  }
  // Distance along the centreline is the common coordinate for heights,
  // frontage spacing, travel, cost and the placement of roadside fixtures.
  function pose(path,s){
    let l=path;
    if(path.parts?.length){
      let i=0,j=path.parts.length-1;
      while(i<j){
        const m=(i+j+1)>>1;
        if(path.parts[m].s<=s)i=m;else j=m-1;
      }
      l=path.parts[i];
    }
    const at=clamp(s-(l.s||0),0,l.len);
    return {...along(l,at),...tangent(l,at),l,at};
  }
  function nearest(p,path){
    let best;
    for(const l of parts(path)){
      const q=project(p,l);
      if(!best||q.d<best.d)best=q;
    }
    if(best)best.s=(best.l.s||0)+best.at;
    return best;
  }
  function count(path){return Math.max(1,Math.ceil(path.len/(path.parts?6:12)))}
  function profile(path){
    const n=count(path);
    return Array.from({length:n+1},(_,i)=>pose(path,path.len*i/n));
  }
  // At a dead end extend its tangent. Along an existing through-road
  // enter at a right angle, placing a genuine T rather than a long overlap.
  function branch(q,to,deadEnd){
    const {dx,dz}=tangent(q.l,q.at),x=to.x-q.x,z=to.z-q.z;
    if(deadEnd){
      const sign=(q.l.s||0)+q.at<whole(q.l).len/2?-1:1;
      return {dx:sign*dx,dz:sign*dz};
    }
    const sign=dx*z-dz*x<0?-1:1;
    return {dx:-sign*dz,dz:sign*dx};
  }
  function design(a,b,style,anchor){
    const mode=style?.mode||'straight',d=length(a,b);
    if(mode==='straight')return {controls:[],mode};
    if(mode==='link'){
      const p=anchor(a),q=anchor(b);
      if(!p||!q)return {error:'连接线两端须落在已有道路上'};
      const u=branch(p,b,p.deadEnd),v=branch(q,a,q.deadEnd);
      const span=d*.42;
      return {controls:[shift(a,u,span),shift(b,v,span)],mode};
    }
    if(mode==='free'&&valid(style.heading)){
      const {x,z}=style.heading,h=unit(x,z);
      const turn=(h.dx*(b.x-a.x)+h.dz*(b.z-a.z))/(d||1);
      return {controls:[shift(a,h,d/Math.max(1.4,2*turn))],mode};
    }
    if((mode==='arc'||mode==='free')&&valid(style.control)){
      return {controls:[clean(style.control)],mode};
    }
    return {error:'请先定下转向点'};
  }
  function tight(path){
    const v=path.parts;
    if(!v)return false;
    for(let i=1;i<v.length;i++){
      const a=v[i-1],b=v[i];
      const turn=a.dx*b.dx+a.dz*b.dz;
      // Leave at least five metres inside the inner edge at tight bends.
      if(turn<0||length(a.a,b.b)<(10+path.width)*Math.abs(a.dx*b.dz-a.dz*b.dx))return true;
    }
    return !v.length;
  }
  return {parts,whole,shape,tangent,pose,nearest,count,profile,design,tight};
}
if(typeof module!=='undefined')module.exports={liveCurves};
