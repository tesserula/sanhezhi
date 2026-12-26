// SPDX-License-Identifier: MPL-2.0
// Offline rebuild: run after import-infantry.mjs. Input is the unrigged
// Armored Sentinel texture.glb. FBX weights and poses come from the local kit.
// Append --archer to rig the separate unarmed Ancient Warrior model.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import * as T from 'three';
import sharp from 'sharp';
import {MeshBVH} from 'three-mesh-bvh';
import {MeshoptSimplifier as simplify} from 'meshoptimizer';

const require=createRequire(import.meta.url);
const {infantryMesh,infantryData}=require('../src/battle/infantry.js');
function read(path){
  const b=fs.readFileSync(path);
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const archer=process.argv.includes('--archer');
const source=read(process.argv[2]),header=new DataView(source);
if(header.getUint32(0,true)!==0x46546c67||header.getUint32(4,true)!==2)throw Error('Expected a GLB');
const size=header.getUint32(12,true),json=JSON.parse(new TextDecoder().decode(new Uint8Array(source,20,size)));
const base=28+size,prim=json.meshes[0].primitives[0];
if(json.skins||json.nodes.length!==1||json.meshes[0].primitives.length!==1||prim.mode!==4)throw Error('Expected the static single-mesh export');
function attr(idx){
  const a=json.accessors[idx],view=json.bufferViews[a.bufferView];
  const Type={5125:Uint32Array,5126:Float32Array}[a.componentType];
  if(!Type||view.byteStride)throw Error('Unexpected vertex format');
  return new Type(source,base+(view.byteOffset||0)+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3}[a.type]));
}
const pos=attr(prim.attributes.POSITION),norm=attr(prim.attributes.NORMAL),uv=attr(prim.attributes.TEXCOORD_0),idx=attr(prim.indices);
const count=pos.length/3;
const v=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit={},bar=new T.Vector3();
const ids=new Uint8Array(count*4),weights=new Uint8Array(count*4);
const at=(i,p)=>p.set(-pos[i*3],pos[i*3+1],-pos[i*3+2]);
let bones;
if(archer){
  const {bindArcher}=await import('./archer-rig.mjs');
  bones=bindArcher(pos,ids,weights);
}else{
  const {g,bones:original}=infantryMesh(T,read('assets/battle_infantry_mesh.bin'));
  bones=original;
  const bvh=new MeshBVH(g),ref=g.attributes;
  const scores=new Float32Array(bones.length),top=[],corners=[0,0,0];
  const error=new Float32Array(count);
  // Similarity registration, measured against the FBX bind surface. Preserve
  // every fine surface detail, including the original UV seams and shading.
  for(let i=0;i<count;i++){
    pos[i*3]=pos[i*3]*.95-.0024;
    pos[i*3+1]=pos[i*3+1]*.95+.95174;
    pos[i*3+2]=pos[i*3+2]*.95+.00379;
    at(i,v);
    bvh.closestPointToPoint(v,hit);
    error[i]=hit.distance;
    for(let j=0;j<3;j++)corners[j]=g.index.getX(hit.faceIndex*3+j);
    T.Triangle.getBarycoord(hit.point,a.fromBufferAttribute(ref.position,corners[0]),
      b.fromBufferAttribute(ref.position,corners[1]),c.fromBufferAttribute(ref.position,corners[2]),bar);
    top.length=0;
    for(let j=0;j<3;j++){
      const part=Math.max(0,bar.getComponent(j));
      for(let k=0;k<4;k++){
        const slot=corners[j]*4+k,id=ref.joints.array[slot],s=part*ref.weights.array[slot];
        if(s>0){if(scores[id]===0)top.push(id);scores[id]+=s}
      }
    }
    top.sort((x,y)=>scores[y]-scores[x]||x-y);
    let total=0;
    for(let j=0;j<Math.min(top.length,4);j++)total+=scores[top[j]];
    if(!total)throw Error('Unweighted vertex '+i);
    let rest=255;
    for(let j=0;j<Math.min(top.length,4);j++){
      const id=top[j],w=j===Math.min(3,top.length-1)?rest:Math.min(rest,Math.round(255*scores[id]/total));
      if(w){weights[4*i+j]=w;ids[4*i+j]=id;rest-=w}
    }
    for(const id of top)scores[id]=0;
  }
  error.sort();
  console.log('Projection (m) median, p95, max',error[Math.floor(count/2)],error[Math.floor(.95*count)],error[count-1]);
  if(error[Math.floor(.95*count)]>.012)throw Error('Incompatible bind poses');
}

const images=json.images.map(img=>{
  const view=json.bufferViews[img.bufferView];
  return Buffer.from(source,base+(view.byteOffset||0),view.byteLength);
});
const prefix=archer?'battle_archer':'battle_sentinel';
const pbr=json.materials[0].pbrMetallicRoughness;
const mapIndex=t=>json.textures[t.index].source;
for(const [suffix,texture] of [['',pbr.baseColorTexture],['_n',json.materials[0].normalTexture],['_mr',pbr.metallicRoughnessTexture]]){
  const png=images[mapIndex(texture)];
  const image=sharp(png);
  if(archer&&suffix==='_n')image.resize(2048);
  await image.webp({quality:archer?91:96,smartSubsample:true}).toFile('assets/'+prefix+suffix+'.webp');
}
// Include texture coordinates in the simplifier error metric. Compact only
// after decimation so disconnected UV islands never get welded together.
await simplify.ready;
const attrs=new Float32Array(count*5);
for(let i=0;i<count;i++){
  for(let j=0;j<3;j++)attrs[5*i+j]=norm[3*i+j];
  attrs[i*5+3]=uv[2*i];attrs[i*5+4]=uv[2*i+1];
}
function padded(x){
  return Buffer.from(x+' '.repeat((4-Buffer.byteLength(x)%4)%4));
}
const raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
// Distant ranks use the same bind pose and skin. Weld UV seams for the
// silhouette pass and sample the original colour before discarding UVs.
function silhouette(){
  const seen=new Map(),first=new Uint32Array(count);
  for(let i=0;i<count;i++){
    const key=pos[3*i]+','+pos[3*i+1]+','+pos[3*i+2];
    if(!seen.has(key))seen.set(key,i);
    first[i]=seen.get(key);
  }
  return idx.map(i=>first[i]);
}
function pack(name,budget,tolerance,rgb){
  const [out,maxError]=rgb?simplify.simplify(silhouette(),pos,3,budget*3,tolerance,['Sparse','Prune']):
    simplify.simplifyWithAttributes(idx,pos,3,attrs,5,[.001,.001,.001,.04,.04],null,budget*3,tolerance);
  const [remap,n]=simplify.compactMesh(out);
  const pp=new Float32Array(n*3),tt=new Uint16Array(n*2),nn=new Int8Array(n*3),jj=new Uint8Array(n*4),ww=new Uint8Array(n*4);
  const colors=new Uint8Array(tt.buffer);
  for(let i=0;i<remap.length;i++){
    const k=remap[i];if(k>=n)continue;
    at(i,v).toArray(pp,k*3);
    if(rgb){
      const pixel=3*(Math.round(1023*uv[2*i])+1024*Math.round(1023*uv[2*i+1]));
      colors.set([rgb[pixel],rgb[pixel+1],rgb[pixel+2],255],4*k);
    }else{
      tt[2*k]=Math.round(65535*uv[2*i]);tt[2*k+1]=Math.round(65535*uv[2*i+1]);
    }
    for(let j=0;j<3;j++)nn[3*k+j]=Math.round(norm[3*i+j]*127*(j===1?1:-1));
    for(let j=0;j<4;j++){jj[4*k+j]=ids[4*i+j];ww[4*k+j]=weights[4*i+j]}
  }
  const desc=padded(JSON.stringify({version:2,vertices:n,indices:out.length,bones,colors:rgb?true:undefined}));
  const intro=Buffer.alloc(4);intro.writeUInt32LE(desc.length);
  fs.writeFileSync('assets/'+name+'_mesh.bin',Buffer.concat([intro,desc,...[out,pp,tt,nn,jj,ww].map(raw)]));
  console.log(name,n,out.length/3,maxError);
}
pack(prefix,132000,.005);
pack(prefix+'_mid',19500,.035);
const rgb=await sharp(images[mapIndex(pbr.baseColorTexture)]).resize(1024,1024).removeAlpha().raw().toBuffer();
pack(prefix+'_far',1550,.032,rgb);

// Full-resolution, portable GLB for local inspection. Retain the input
// triangles, source images and UVs. No motion data is bundled into the game.
const glb={asset:{version:'2.0',generator:'Shanhe Zhi / infantry retarget'},scenes:[{nodes:[0]}],scene:0,nodes:[{mesh:0,skin:0,name:archer?'Ancient Warrior / Archer':'Armored Sentinel'}],
  meshes:[{primitives:[{attributes:{},mode:4,material:0}]}],skins:[],animations:[],buffers:[],bufferViews:[],accessors:[],
  materials:json.materials,textures:json.textures,samplers:json.samplers};
const data=[];
let bytes=0;
function view(arr,target){
  const id=glb.bufferViews.push({buffer:0,byteLength:arr.byteLength,byteOffset:bytes,target})-1;
  const pad=(4-arr.byteLength%4)%4;
  data.push(raw(arr),Buffer.alloc(pad));bytes+=arr.byteLength+pad;return id;
}
function acc(arr,type,target,opts={}){
  const componentType=arr instanceof Float32Array?5126:arr instanceof Uint32Array?5125:5121;
  const count=arr.length/({VEC2:2,VEC3:3,VEC4:4,SCALAR:1,MAT4:16}[type]);
  return glb.accessors.push({bufferView:view(arr,target),componentType,count,type,...opts})-1;
}
const dest=glb.meshes[0].primitives[0],box=new T.Box3().setFromArray(pos);
// Write tangent frames once, instead of leaving each DCC to reconstruct them.
const surface=new T.BufferGeometry();
surface.setIndex(new T.BufferAttribute(idx,1));
surface.setAttribute('position',new T.BufferAttribute(pos,3));
surface.setAttribute('normal',new T.BufferAttribute(norm,3));
surface.setAttribute('uv',new T.BufferAttribute(uv,2));
surface.computeTangents();
const tangent=surface.attributes.tangent;
for(let i=0;i<count;i++){
  v.fromBufferAttribute(tangent,i);
  if(v.lengthSq()>.99)continue;
  a.fromBufferAttribute(surface.attributes.normal,i);
  v.set(Math.abs(a.x)<.9?1:0,Math.abs(a.x)<.9?0:1,0).cross(a).normalize();
  tangent.setXYZW(i,v.x,v.y,v.z,1);
}
dest.indices=acc(idx,'SCALAR',34963);
dest.attributes={
  POSITION:acc(pos,'VEC3',34962,{min:box.min.toArray(),max:box.max.toArray()}),
  TANGENT:acc(tangent.array,'VEC4',34962),
  NORMAL:acc(norm,'VEC3',34962),TEXCOORD_0:acc(uv,'VEC2',34962),
  JOINTS_0:acc(ids,'VEC4',34962),WEIGHTS_0:acc(weights,'VEC4',34962,{normalized:true})
};
glb.images=images.map((buf,i)=>({mimeType:json.images[i].mimeType,bufferView:view(buf)}));
const points=bones.map(({at:[x,y,z]})=>new T.Vector3(-x,y,-z));
const invBind=new Float32Array(bones.length*16),M=()=>new T.Matrix4();
bones.forEach(({name,parent},i)=>{
  const p=points[i],offset=p.clone();
  if(parent>=0)offset.sub(points[parent]);
  const children=bones.flatMap((bone,k)=>bone.parent===i?[k+1]:[]);
  glb.nodes.push({name:archer||name==='headfront'?name:'mixamorig'+name,translation:offset.toArray(),children:children.length?children:undefined});
  M().makeTranslation(-p.x,-p.y,-p.z).toArray(invBind,i*16);
  if(parent<0)glb.scenes[0].nodes.push(i+1);
});
glb.skins.push({name:archer?'Archer':'Mixamo',joints:bones.map((_,i)=>i+1),inverseBindMatrices:acc(invBind,'MAT4')});
if(!archer){
  const motions=read('docs/meshy-field-kit/infantry-motions.bin');
  const {meta,start}=infantryData(motions),frames=new Int16Array(motions,start);
  if(meta.bones!==bones.length)throw Error('Clip data has a different skeleton');
  const turn=M().makeScale(-1,1,-1),global=bones.map(M),local=M(),shift=M();
  const q=new T.Quaternion(),s=new T.Vector3(),last=bones.map(()=>new T.Quaternion());
  let cursor=0;
  for(const clip of meta.clips){
    const anim={name:clip.name,channels:[],samplers:[]};
    const times=Float32Array.from({length:clip.count},(_,i)=>i/meta.fps);
    const time=acc(times,'SCALAR',undefined,{min:[0],max:[times.at(-1)]});
    const streams=bones.map(()=>({translation:new Float32Array(clip.count*3),rotation:new Float32Array(clip.count*4)}));
    for(let j=0;j<clip.count;j++){
      for(const [i,bone] of bones.entries()){
        const f=frames.subarray(cursor,cursor+12);cursor+=12;
        global[i].set(f[0],f[1],f[2],f[3],f[4],f[5],f[6],f[7],f[8],f[9],f[10],f[11],0,0,0,8192)
          .multiplyScalar(1/8192).premultiply(turn).multiply(turn).multiply(shift.makeTranslation(...points[i].toArray()));
      }
      for(const [i,bone] of bones.entries()){
        const parent=bone.parent;
        if(parent===-1)local.copy(global[i]);else local.copy(global[parent]).invert().multiply(global[i]);
        local.decompose(v,q,s);q.normalize();
        if(j&&last[i].dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);
        last[i].copy(q);
        v.toArray(streams[i].translation,j*3);q.toArray(streams[i].rotation,j*4);
      }
    }
    streams.forEach((stream,i)=>{
      for(const [path,values] of Object.entries(stream)){
        const sampler=anim.samplers.length,output=acc(values,path==='rotation'?'VEC4':'VEC3');
        anim.samplers.push({input:time,output});
        anim.channels.push({sampler,target:{node:i+1,path}});
      }
    });
    glb.animations.push(anim);
  }
}else delete glb.animations;
glb.buffers.push({byteLength:bytes});
const doc=padded(JSON.stringify(glb)),length=28+doc.length+bytes;
const final=Buffer.concat([raw(new Uint32Array([0x46546c67,2,length,doc.length,0x4e4f534a])),doc,
  raw(new Uint32Array([bytes,0x004e4942])),...data]);
fs.mkdirSync('raw',{recursive:true});
fs.writeFileSync(archer?'raw/archer-hd.glb':'raw/infantry-hd.glb',final);
console.log('Full GLB',length,'bytes,',glb.animations?.length||0,'animations');
