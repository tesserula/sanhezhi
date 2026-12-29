// SPDX-License-Identifier: MPL-2.0
// Mesh builder for the bamboo, textile and leather accessories. All
// dimensions are metres in the local frame of the supporting joint.
function hanBaskets(T){
  'use strict';
  const {sin,cos,PI}=Math,TAU=2*PI;
  const cloth=1,straw=4,leather=8;
  function paint(type,hex=0xffffff,dye=-1){
    return {type,color:new T.Color(hex),dye};
  }
  const fabric={
    paint,straw,coat:paint(cloth,0xffffff,0),skirt:paint(cloth,0xffffff,1),
    belt:paint(cloth,0xffffff,3),lining:paint(cloth,0xe0d2af),
    wood:paint(0,0x795030),string:paint(straw,0xa78256),hide:paint(leather,0x734529)
  };
  const cache=new Map();
  function color(c){
    if(typeof c==='object')return c;
    if(!cache.has(c))cache.set(c,paint(0,c));
    return cache.get(c);
  }
  const vec=p=>new T.Vector3(...p);

  class Accessory {
    constructor(level){
      this.hi=level===0;this.mid=level===1;this.level=level;
      this.pos=[];this.uv=[];this.rgb=[];this.joints=[];this.weave=[];this.indices=[];this.seams=[];
    }
    cuts(a,b,c,d=4){return [a,b,c,d][this.level]}
    vertex(point,joint,fabric,u,v,shade=1){
      const p=color(fabric),c=p.color;
      this.pos.push(point[0],point[1],point[2]);
      this.uv.push(u,v);
      this.rgb.push(c.r*shade,c.g*shade,c.b*shade);
      this.weave.push(p.type,p.dye);
      this.joints.push(joint);
    }
    grid(n,rings,point,wrap=true,reverse=false){
      const start=this.pos.length/3;
      for(let j=0;j<rings;j++){
        let base=start+j*(n+1);
        for(let i=0;i<=n;i++){
          point(i/n,j,i);
          if(!j||!i)continue;
          const d=base+i,c=d-1,b=d-n-1,a=b-1;
          if(reverse)this.indices.push(a,c,b,b,c,d);
          else this.indices.push(a,b,c,b,d,c);
        }
        if(wrap)this.seams.push(base,base+n);
      }
    }
    // Profiles run bottom to top: height, two radii, centre z and x, local
    // occlusion, optional skin weights. Warp can introduce gathering or hems.
    lathe(profile,n,joint,c,warp,span=1,reverse=false){
      this.grid(n,profile.length,(u,j)=>{
        const [y,w,d=w,z=0,x=0,shade=1,binding=joint]=profile[j];
        const t=u*TAU,s=sin(t),f=cos(t);
        const p=[x+w*s,y,z+d*f];
        const m=warp?.(p,j,u,t,s,f);
        this.vertex(p,m?.joint??binding,m?.c??c,u*span,m?.v??y,shade*(m?.shade??1));
      },true,reverse);
    }
    oval(center,radii,joint,c,n=this.cuts(12,7,4),r=this.cuts(8,4,3),tilt=0){
      const [x,y,z]=center,[w,h,d]=radii;
      this.grid(n,r+1,(u,j)=>{
        const t=u*TAU,l=PI*(j/r-.5),v=sin(l)*h,a=cos(t)*cos(l)*d;
        this.vertex([x+sin(t)*cos(l)*w,y+v*cos(tilt)-a*sin(tilt),z+a*cos(tilt)+v*sin(tilt)],
          joint,c,u*TAU*w,j/r*PI*h,.87+.13*sin(l));
      });
    }
    // A parallel-transport frame avoids kinks as a curved strap or bamboo
    // handle turns from vertical to horizontal. Radius may vary per joint.
    cord(path,r,joint,c,n=this.cuts(7,4,3)){
      let up,across,last,length=0;
      const points=path.map(vec);
      this.grid(n,path.length,(u,j,i)=>{
        const p=points[j];
        if(i===0){
          const t=points[Math.min(j+1,points.length-1)].clone().sub(points[Math.max(0,j-1)]).normalize();
          const axis=up||(Math.abs(t.x)>.98?new T.Vector3(0,1,0):new T.Vector3(1,0,0));
          across=new T.Vector3().crossVectors(axis,t).normalize();
          up=new T.Vector3().crossVectors(t,across).normalize();
          if(last)length+=p.distanceTo(last);
          last=p;
        }
        const a=u*TAU,w=Array.isArray(r)?r[j]:r,b=p.clone().addScaledVector(across,w*cos(a)).addScaledVector(up,w*sin(a));
        this.vertex(b.toArray(),joint,c,u*TAU*w,length);
      });
    }
    // A broad band with softly rounded edges. Each entry is a centre line,
    // the half-width vector across it, and optional thickness direction.
    band(path,joint,c,width=.052){
      const n=this.cuts(4,2,1);
      let v=0;
      this.grid(n,path.length,(u,j,i)=>{
        const [p,d,b]=path[j],f=u*2-1,t=1-f*f;
        if(!i&&j)v+=vec(p).distanceTo(vec(path[j-1][0]));
        this.vertex(p.map((a,k)=>a+d[k]*f+(b?b[k]*t:0)),joint,
          c,width*u,v,.73+.27*t);
      },false);
    }
    finish(){
      const g=new T.BufferGeometry();
      for(const [name,data,w] of [['position',this.pos,3],['uv',this.uv,2],['color',this.rgb,3],
        ['tailor',this.weave,2],['joint',this.joints,1]])
        g.setAttribute(name,new T.Float32BufferAttribute(data,w));
      g.setIndex(this.indices);g.computeVertexNormals();
      const normals=g.attributes.normal,a=new T.Vector3(),b=new T.Vector3();
      // Average normals at UV seams to keep highlights continuous.
      for(let k=0;k<this.seams.length;k+=2){
        const i=this.seams[k],j=this.seams[k+1];
        a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,j)).normalize();
        normals.setXYZ(i,a.x,a.y,a.z);normals.setXYZ(j,a.x,a.y,a.z);
      }
      g.computeBoundingSphere();
      return g;
    }
  }
  return {Accessory,fabric};
}
if(typeof module!=='undefined')module.exports=hanBaskets;
