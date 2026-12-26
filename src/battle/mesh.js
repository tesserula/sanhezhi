// SPDX-License-Identifier: MPL-2.0
/* Mesh kit shared by the battle troops and landscape. Parts keep their own
 * normals, UVs are remapped into an atlas rectangle, and extra per-vertex
 * floats (limb id, tint mask) ride along so one draw call holds a soldier. */
function battleMesh(T){
  'use strict';
  const v3=(x,y,z)=>new T.Vector3(x,y,z),UP=v3(0,1,0);
  function xf(x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
    return new T.Matrix4().compose(v3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),v3(sx,sy,sz));
  }
  /* A cylinder from point a to point b; r0 at a, r1 at b. */
  function seg(a,b,r0,r1,radial=8,open=false){
    const A=v3(...a),B=v3(...b),dir=B.clone().sub(A),len=Math.max(1e-4,dir.length());
    const g=new T.CylinderGeometry(r1,r0,len,radial,1,open);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP,dir.normalize()));
    g.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2);return g;
  }
  function lathe(points,segments,start=0,length=Math.PI*2){
    return new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),segments,start,length);
  }
  /* Tapered tube along a polyline with parallel-transport frames. Outward
   * winding: (ring i, k) → (ring i, k+1) → (ring i+1, k). */
  function tube(points,radii,radial=6,vScale=1){
    const pos=[],nrm=[],uv=[],idx=[];let normal=null,along=0;
    for(let i=0;i<points.length;i++){
      const p=points[i];
      const t=(i<points.length-1?points[i+1].clone().sub(p):p.clone().sub(points[i-1])).normalize();
      if(i>0&&i<points.length-1)t.add(p.clone().sub(points[i-1]).normalize()).normalize();
      if(!normal)normal=(Math.abs(t.y)<.9?UP.clone():v3(1,0,0)).cross(t).normalize();
      else normal.sub(t.clone().multiplyScalar(normal.dot(t))).normalize();
      const bin=t.clone().cross(normal);
      if(i)along+=p.distanceTo(points[i-1]);
      for(let k=0;k<=radial;k++){
        const a=k/radial*Math.PI*2,n=normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin,Math.sin(a));
        pos.push(p.x+n.x*radii[i],p.y+n.y*radii[i],p.z+n.z*radii[i]);nrm.push(n.x,n.y,n.z);uv.push(k/radial,along*vScale);
      }
    }
    for(let i=0;i<points.length-1;i++)for(let k=0;k<radial;k++){
      const a=i*(radial+1)+k,b=a+radial+1;idx.push(a,a+1,b,a+1,b+1,b);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(nrm,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(idx);return g;
  }
  class Builder{
    constructor(extra=[]){this.p=[];this.i=[];this.n=[];this.u=[];this.c=[];this.extra=extra;this.x=Object.fromEntries(extra.map(k=>[k,[]]))}
    /* rect = atlas [u0,v0,u1,v1]; values = extra floats for every vertex. */
    add(geo,{m=null,rect=[0,0,1,1],color=[1,1,1],values={}}={}){
      const g=geo,base=this.p.length/3;
      if(m)g.applyMatrix4(m);
      const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;
      for(let i=0;i<p.count;i++){
        this.p.push(p.getX(i),p.getY(i),p.getZ(i));
        if(n)this.n.push(n.getX(i),n.getY(i),n.getZ(i));else this.n.push(0,1,0);
        const s=u?u.getX(i):0,t=u?u.getY(i):0;
        this.u.push(rect[0]+s*(rect[2]-rect[0]),rect[1]+t*(rect[3]-rect[1]));
        this.c.push(color[0],color[1],color[2]);
        for(const k of this.extra)this.x[k].push(values[k]||0);
      }
      for(let i=0;i<(g.index||p).count;i++)this.i.push(base+(g.index?g.index.getX(i):i));
      g.dispose();return this;
    }
    /* A double-sided foliage or cloth card. Normals bend toward `bend` (a
     * point the crown is lit around) so a cluster shades like a volume. */
    card(c,U,V,{rect=[0,0,1,1],color=[1,1,1],bend=null,amount=.7,values={}}={}){
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]],face=U.clone().cross(V).normalize();
      if(bend&&face.dot(c.clone().sub(bend))<0)face.negate();
      const verts=corners.map(([a,b])=>c.clone().addScaledVector(U,a).addScaledVector(V,b));
      const nrm=verts.map(v=>bend?face.clone().lerp(v.clone().sub(bend).normalize(),amount).normalize():face);
      const uvs=corners.map(([a,b])=>[rect[0]+(a+1)/2*(rect[2]-rect[0]),rect[1]+(b+1)/2*(rect[3]-rect[1])]);
      const base=this.p.length/3;this.i.push(base,base+1,base+2,base,base+2,base+3);
      for(let i=0;i<4;i++){
        const v=verts[i],n=nrm[i];
        this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.u.push(uvs[i][0],uvs[i][1]);this.c.push(color[0],color[1],color[2]);
        for(const k of this.extra)this.x[k].push(values[k]||0);
      }
      return this;
    }
    get empty(){return !this.p.length}
    build(){
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));
      g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
      for(const k of this.extra)g.setAttribute(k,new T.Float32BufferAttribute(this.x[k],1));
      g.setIndex(this.i);g.computeBoundingSphere();return g;
    }
  }
  function rng(seed){let s=(seed>>>0)||1;return ()=>((s=Math.imul(s,1664525)+1013904223)>>>0)/4294967296}
  return {v3,xf,seg,lathe,tube,Builder,rng};
}
if(typeof module!=='undefined')module.exports={battleMesh};
