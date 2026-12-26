// SPDX-License-Identifier: MPL-2.0
'use strict';
// Bind the untacked Meshy horse to the in-game cavalry rig. The calibration
// below is specific to Horse Model 20261226, including its staggered feet.
const fs=require('node:fs');
const {MeshoptSimplifier:simplifier,MeshoptEncoder:encoder}=require('meshoptimizer');
const sharp=require('sharp');

function readHorse(file){
  const b=fs.readFileSync(file),base=b.readUInt32LE(12)+28;
  const j=JSON.parse(b.subarray(20,base-8)),p=j.meshes[0].primitives[0];
  function get(i){
    const a=j.accessors[i],v=j.bufferViews[a.bufferView];
    const Type={5125:Uint32Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
    return new Type(b.buffer,b.byteOffset+base+(v.byteOffset||0)+(a.byteOffset||0),
      a.count*({SCALAR:1,VEC3:3,VEC2:2}[a.type]));
  }
  const pos=get(p.attributes.POSITION);
  if(pos.length!==651393*3||j.skins?.length)throw Error('需要 20261226 版 Meshy 未绑定马匹 GLB');
  return {pos,norm:get(p.attributes.NORMAL),uv:get(p.attributes.TEXCOORD_0),idx:get(p.indices),
    image(i){
      const v=j.bufferViews[j.images[i].bufferView];
      return b.subarray(base+v.byteOffset,base+v.byteOffset+v.byteLength);
    }};
}
function smooth(a,b,x){
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
}
const mix=(a,b,t)=>a+(b-a)*t;
function bind(X,Y,Z,skin,k){
  let x=-X*1.2,y=(Y+.68922)*1.349+.072*smooth(.32,.75,Z),z=-(Z+.096)*1.116;
  const side=X<0?1:-1,fore=Z>0,i=(fore?0:2)+(side>0?1:0);
  // The tail almost touches the hock on the source mesh. Split along
  // the gap in depth, not by height, and fade into the dock at the rump.
  const tail=smooth(.747,.781,-Z-1.45*Math.max(0,Math.abs(X)-.068))*(1-smooth(.105,.32,Y));
  const neck=smooth(.24,.57,Z+.42*(Y-.26))*smooth(1.015,1.195,y);
  // Even the lowest point on the belly (0.756 m) belongs to the
  // barrel. Fade out across the insides of the legs before that seam.
  const shoulder=smooth(.626,.747,y);
  const muscle=(fore?smooth(.16,.311,Z):smooth(.365,.53,-Z))*smooth(.009,.076,Math.abs(X));
  const leg=(1-tail)*(fore?1-smooth(.82,1.16,y):1-smooth(.86,1.23,y))*
    mix(1,muscle,shoulder);
  x+=side*leg*mix([0,0,-.022,-.033][i],[.029,.029,.008,.008][i],smooth(.09,.48,y));
  z+=leg*mix([-.035,.084,-.16,.036][i],[-.06,.006,-.105,.027][i],smooth(.1,.56,y));
  if(skin){
    // Each transition is between adjacent links of a single IK chain.
    const joint=fore?.56:.6;
    let a=0,b=i+1,w=leg;
    if(tail>leg&&tail>neck){b=6;w=tail}
    else if(neck>leg){b=5;w=neck}
    else if(y<.195){a=i+7;b=i+11;w=1-smooth(.105,.195,y)}
    else if(y<joint+.105){a=i+1;b=i+7;w=1-smooth(joint-.105,joint+.105,y)}
    const byte=Math.round(w*255);
    skin.set(byte===255?[b,b,0]:[a,b,byte],3*k);
  }
  return [x,y,z];
}
// Inverse transpose of the local bind deformation, including pastern shifts.
function normalAt(X,Y,Z,p,nx,ny,nz){
  const d=.00001,delta=q=>q.map((x,i)=>x-p[i]);
  const a=delta(bind(X+d,Y,Z)),b=delta(bind(X,Y+d,Z)),c=delta(bind(X,Y,Z+d));
  const n=[0,1,2].map(i=>{
    const j=(i+1)%3,k=(i+2)%3;
    return nx*(b[j]*c[k]-b[k]*c[j])+ny*(c[j]*a[k]-c[k]*a[j])+nz*(a[j]*b[k]-a[k]*b[j]);
  });
  const length=Math.hypot(...n)||1;
  return n.map(x=>Math.round(127*x/length));
}
async function main(file){
  const {pos,norm,uv,idx,image}=readHorse(file),n=pos.length/3;
  await Promise.all([simplifier.ready,encoder.ready]);
  const att=new Float32Array(n*5),chunks=[],parts=[];
  for(let i=0;i<n;i++){
    att.set(norm.subarray(3*i,3*i+3),5*i);
    att.set(uv.subarray(2*i,2*i+2),5*i+3);
  }
  // At distance use vertex colour so UV islands no longer limit reduction.
  const size=1024,rgb=await sharp(image(0)).resize(size).removeAlpha().raw().toBuffer();
  function distant(target){
    const keys=new Map(),weld=new Uint32Array(n);
    for(let i=0;i<n;i++){
      const key=pos[3*i]+','+pos[3*i+1]+','+pos[3*i+2];
      if(!keys.has(key))keys.set(key,i);
      weld[i]=keys.get(key);
    }
    return simplifier.simplify(idx.map(i=>weld[i]),pos,3,target*3,.025,['Sparse','Prune'])[0];
  }
  for(const [lod,target] of [['close',108000],['mid',18000],['far',2400]]){
    const far=lod==='far';
    const out=far?distant(target):simplifier.simplifyWithAttributes(idx,pos,3,att,5,
      [.002,.002,.002,.04,.04],null,target*3,.05,['Prune'])[0];
    const [remap,count]=encoder.reorderMesh(out,true,false);
    const indices=count>65535?out:new Uint16Array(out);
    const xyz=new Int16Array(count*3),tex=far?new Uint8Array(count*4):new Uint16Array(count*2);
    const ns=new Int8Array(count*3),skin=new Uint8Array(count*3);
    // reorderMesh stops at the last referenced source index, which may
    // be smaller than the GLB's vertex count after simplification.
    for(let i=0;i<remap.length;i++){
      const id=remap[i];if(id>=count)continue;
      const [x,y,z]=pos.subarray(3*i,3*i+3),p=bind(x,y,z,skin,id);
      xyz.set(p.map(v=>Math.round(v*16000)),id*3);
      ns.set(normalAt(x,y,z,p,...norm.subarray(3*i,3*i+3)),id*3);
      const u=uv[i*2],v=uv[i*2+1];
      if(far){
        const k=3*(Math.round(u*(size-1))+size*Math.round(v*(size-1)));
        tex.set([rgb[k],rgb[k+1],rgb[k+2],255],id*4);
      }else tex.set([Math.round(u*65535),Math.round(v*65535)],id*2);
    }
    parts.push({lod,count,indices:indices.length});
    for(const arr of [indices,xyz,tex,ns,skin])chunks.push(Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength));
    if(indices.byteLength%4)chunks.push(Buffer.alloc(2));
  }
  const json=JSON.stringify({version:1,parts}),header=Buffer.alloc(4+Math.ceil(json.length/4)*4,32);
  header.writeUInt32LE(header.length-4);header.write(json,4);
  fs.writeFileSync('assets/battle_horse_mesh.bin',Buffer.concat([header,...chunks]));
  console.log(parts);
  for(const [i,suffix,width,quality] of [[0,'',3072,88],[2,'_n',2048,88],[1,'_mr',1024,84]]){
    await sharp(image(i)).resize(width).webp({quality,smartSubsample:true}).toFile('assets/battle_horse'+suffix+'.webp');
  }
}
main(process.argv[2]).catch(err=>{console.error(err);process.exitCode=1});
