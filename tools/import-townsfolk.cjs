// SPDX-License-Identifier: MPL-2.0
// Rebuild with node tools/import-townsfolk.cjs /path/to/exports
// Sharp, meshoptimizer, three and three-mesh-bvh are art workstation tools.
'use strict';
const fs=require('node:fs'),path=require('node:path'),v8=require('node:v8');
const sharp=require('sharp'),{MeshoptSimplifier:S}=require('meshoptimizer');
const T=require('three'),{MeshBVH}=require('three-mesh-bvh');
const {cast,key}=require('../src/world/people/models.js');
const sourceNames=['Young_Man_Grey_Robe','Woman_Green_Brown','Strong_Man','Man_Red_Robe',
  'Middle_Aged_Woman','Elderly_Man','Elderly_Woman','Woman_Purple_Green'];
const dir=path.resolve(__dirname,'..'),assets=path.join(dir,'assets');
const cache=path.join(dir,'raw','town');
const budgets=[35600,8900,2350,580,164];
const bytesOf=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const byte=n=>Math.max(0,Math.min(255,Math.round(n)));
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function source(folder,i){
  const role=cast[i].key,tag='Meshy_AI_Ancient_Chinese_'+sourceNames[i]+'_20261229_image-to-3d-texture.glb';
  const name=[String(i+1).padStart(2,'0')+'-'+role+'.glb',tag].map(n=>path.join(folder,n)).find(n=>fs.existsSync(n));
  if(!name)throw Error('Missing '+tag);
  return name;
}
function read(name){
  const b=fs.readFileSync(name);
  if(b.readUInt32LE(0)!==0x46546c67||b.readUInt32LE(4)!==2||b.readUInt32LE(8)!==b.length)throw Error('Not a GLB 2.0 export');
  const length=b.readUInt32LE(12),doc=JSON.parse(b.toString('utf8',20,20+length));
  const data=length+28,prim=doc.meshes[0].primitives[0];
  if(doc.skins||doc.nodes.length!==1||doc.meshes.length!==1||doc.meshes[0].primitives.length!==1||
    prim.mode!==4||!equal(doc.nodes[0].matrix,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]))throw Error('Expected the static single-mesh export in A-pose');
  function attr(id){
    const a=doc.accessors[id],view=doc.bufferViews[a.bufferView];
    const Type={5125:Uint32Array,5126:Float32Array}[a.componentType];
    if(!Type||view.byteStride||view.buffer!==0)throw Error('Unexpected vertex format');
    return new Type(b.buffer,b.byteOffset+data+(view.byteOffset||0)+(a.byteOffset||0),a.count*({VEC3:3,VEC2:2,SCALAR:1}[a.type]));
  }
  const pos=attr(prim.attributes.POSITION),norm=attr(prim.attributes.NORMAL),uv=attr(prim.attributes.TEXCOORD_0),idx=attr(prim.indices);
  const {min,max}=doc.accessors[prim.attributes.POSITION];
  if(Math.abs(max[1]-min[1]-1.902)>.01||Math.abs(max[0]-.532)>.05)throw Error('Check model scale before applying the measurements');
  for(let j=1;j<pos.length;j+=3)pos[j]-=min[1];
  function image(t){
    const view=doc.bufferViews[doc.images[doc.textures[t.index].source].bufferView],n=data+view.byteOffset;
    return b.subarray(n,n+view.byteLength);
  }
  const material=doc.materials[prim.material],pbr=material.pbrMetallicRoughness;
  return {pos,uv,norm,idx,color:image(pbr.baseColorTexture),rough:image(pbr.metallicRoughnessTexture),normal:image(material.normalTexture)};
}
async function surfaces(role,model){
  const output=path.join(assets,'town_'+role);
  await sharp(model.color).resize(2048).webp({quality:89,smartSubsample:true}).toFile(output+'.webp');
  // Tangent-space normal X/Y and linear roughness share one texture. The
  // exports contain no metallic surfaces in the clothes or skin.
  const width=1024;
  const data=await sharp(model.normal).removeAlpha().resize(width).raw().toBuffer();
  const rough=await sharp(model.rough).resize(width).extractChannel(1).raw().toBuffer();
  for(let k=0;k<rough.length;k++)data[3*k+2]=rough[k];
  await sharp(data,{raw:{width,height:width,channels:3}}).webp({quality:90,smartSubsample:true}).toFile(output+'_surface.webp');
}
// Merge only exact copies at chart boundaries for the vertex-coloured LODs.
// A numeric hash indexes a chain. A match always compares all 3 coordinates.
function weld(idx,pos){
  const n=pos.length/3,first=new Uint32Array(n),next=new Int32Array(n),table=new Int32Array(1<<20);
  for(let i=0;i<n;i++){
    const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2];
    const h=(Math.imul(x*1e6,73856093)^Math.imul(y*1e6,19349663)^Math.imul(z*1e6,83492791))&0xfffff;
    let m=table[h]-1;
    while(m>=0&&(x!==pos[3*m]||y!==pos[3*m+1]||z!==pos[3*m+2]))m=next[m]-1;
    if(m===-1){next[i]=table[h];table[h]=i+1;m=i}
    first[i]=m;
  }
  return idx.map(i=>first[i]);
}
async function simplify(model){
  const {pos,uv,norm,idx}=model,count=pos.length/3;
  const details=new Float32Array(8*count),outputs=[];
  for(let i=0;i<count;i++){
    const j=i*3,x=Math.abs(pos[j]),y=pos[j+1],n=i*8;
    const important=y>1.585||x>.37&&y<1.025&&y>.73||y<.12;
    for(let k=0;k<3;k++){
      details[n+k]=norm[j+k];details[n+5+k]=important?norm[j+k]:0;
    }
    details[n+3]=uv[i*2];details[n+4]=uv[i*2+1];
  }
  const pixels=await sharp(model.color).removeAlpha().resize(1024).raw().toBuffer();
  const edges=weld(idx,pos);
  for(const [level,budget] of budgets.entries()){
    const far=level>=2;
    // Welding leaves the old UV copies in the position buffer. Sparse
    // skips those unreferenced vertices when classifying border edges.
    const [index,error]=far?S.simplify(edges,pos,3,budget*3,[0,0,.032,.065,.123][level],['Sparse','Prune']):
      S.simplifyWithAttributes(idx,pos,3,details,8,[.002,.002,.002,.048,.048,.0038,.0038,.0038],
        null,budget*3,level?.028:.006,['Prune']);
    if(index.length>budget*3+12)throw Error('Check decimation at level '+level);
    const [remap,n]=S.compactMesh(index);
    const p=new Float32Array(n*3),no=new Float32Array(n*3),st=new Float32Array(n*2),rgb=new Uint8Array(n*3);
    for(let i=0;i<count;i++){
      const k=remap[i];if(k>=n)continue;
      const src=3*(Math.round(1023*uv[2*i])+1024*Math.round(1023*uv[2*i+1]));
      for(let j=0;j<3;j++){
        p[3*k+j]=pos[3*i+j];no[3*k+j]=norm[3*i+j];rgb[3*k+j]=pixels[src+j];
      }
      st[2*k]=uv[2*i];st[2*k+1]=uv[2*i+1];
    }
    outputs.push({pos:p,uv:st,norm:no,idx:index,rgb,error});
  }
  return outputs;
}
// Bake short-range ambient occlusion on the open-arm export. The armpit
// and belt can shade themselves, but hands never leave a permanent shadow
// where they happen to rest on the hips in the registered pose.
function shade(levels){
  const g=new T.BufferGeometry(),high=levels[0];
  g.setAttribute('position',new T.BufferAttribute(high.pos,3));
  g.setIndex(new T.BufferAttribute(high.idx.slice(),1));
  const tree=new MeshBVH(g);
  const ray=new T.Ray(),n=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
  const count=28,directions=[];
  for(let i=0;i<count;i++){
    const u=(i+.5)/count,t=i*2.39996323;
    directions.push([Math.sqrt(u)*Math.sin(t),Math.sqrt(u)*Math.cos(t),Math.sqrt(1-u)]);
  }
  for(const level of levels){
    const ambient=level.ambient=new Uint8Array(level.pos.length/3);
    for(let j=0;j<ambient.length;j++){
      n.fromArray(level.norm,j*3).normalize();
      ray.origin.fromArray(level.pos,j*3).addScaledVector(n,.0011);
      if(Math.abs(n.y)<.96)a.set(n.z,0,-n.x).normalize();
      else a.set(0,-n.z,n.y).normalize();
      b.crossVectors(n,a);
      let shade=0;
      for(const [x,y,z] of directions){
        ray.direction.copy(n).multiplyScalar(z).addScaledVector(a,x).addScaledVector(b,y);
        const hit=tree.raycastFirst(ray,T.FrontSide,.0003,.21);
        if(hit)shade+=(1-hit.distance/.21)**2;
      }
      ambient[j]=byte(255*(1-.69*shade/count));
    }
  }
}
async function main(){
  const folder=process.argv[2];
  if(!folder||folder.startsWith('--'))throw Error('Supply the directory with the eight GLB exports.');
  fs.mkdirSync(cache,{recursive:true});
  sharp.cache(false);
  await S.ready;
  // Check for all eight sources before overwriting any runtime texture.
  const inputs=cast.map((_,id)=>source(folder,id)),archive=[];
  for(const [id,member] of cast.entries()){
    const role=member.key,file=path.join(cache,role+'.cache');
    const input=inputs[id],prefix=path.join(assets,'town_'+role);
    const modified=Math.max(fs.statSync(input).mtimeMs,fs.statSync(__filename).mtimeMs);
    let levels;
    if(process.argv.includes('--reuse')&&fs.existsSync(file)&&fs.statSync(file).mtimeMs>modified&&
       fs.existsSync(prefix+'.webp')&&fs.existsSync(prefix+'_surface.webp'))
      levels=v8.deserialize(fs.readFileSync(file));
    else{
      const model=read(input);
      await surfaces(role,model);
      levels=await simplify(model);
    }
    if(!levels[0].ambient){
      shade(levels);
      fs.writeFileSync(file,v8.serialize(levels));
    }
    console.log(role,levels.map(m=>m.idx.length/3).join(' / '));
    archive.push(levels);
  }
  if(!process.argv.includes('--prepare'))pack(archive);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={read,source};

function pack(archive){
  const {rig}=require('./town-rig.cjs'),chunks=[],actors=[];
  let cursor=0;
  for(const [id,levels] of archive.entries()){
    const actor={key:cast[id].key,levels:[]};
    actors.push(actor);
    for(const [level,source] of levels.entries()){
      const {pos,norm,idx,uv,rgb,pair,occlusion,contact}=rig(source,id);
      const n=pos.length/3,colored=level>1;
      if(!level)actor.contact=contact;
      if(n>65535)throw Error('Too many vertices on '+actor.key);
      const xyz=new Int16Array(3*n),normals=new Int8Array(4*n),paint=new Uint16Array(2*n);
      const colors=new Uint8Array(paint.buffer);
      for(let i=0;i<n;i++){
        for(let k=0;k<3;k++){
          const j=3*i+k;
          const coord=roundCoord(pos[j]);
          xyz[j]=coord;normals[i*4+k]=Math.round(127*norm[j]);
          if(colored)colors[i*4+k]=byte(rgb[j]);
        }
        normals[4*i+3]=Math.round(occlusion[i]*127/255);
        if(!colored)for(let k=0;k<2;k++)paint[i*2+k]=Math.round(65535*uv[i*2+k]);
      }
      // At the inside seam the ends of two very short edges can quantise
      // to the same point. Remove collapsed faces before tangent recovery.
      const clean=[];
      for(let k=0;k<idx.length;k+=3){
        const a=idx[k]*3,b=idx[k+1]*3,c=idx[k+2]*3;
        const x=xyz[b]-xyz[a],y=xyz[b+1]-xyz[a+1],z=xyz[b+2]-xyz[a+2];
        const u=xyz[c]-xyz[a],v=xyz[c+1]-xyz[a+1],w=xyz[c+2]-xyz[a+2];
        if(x*v!==y*u||x*w!==z*u||y*w!==z*v)clean.push(idx[k],idx[k+1],idx[k+2]);
      }
      const index=Uint16Array.from(clean);
      actor.levels.push({offset:cursor,vertices:n,indices:index.length,colored});
      for(const array of [xyz,normals,pair,paint,index]){
        chunks.push(bytesOf(array));cursor+=array.byteLength;
      }
    }
    console.log(actor.key,actor.levels.map(level=>level.indices/3).join(' '));
  }
  const meta=Buffer.from(JSON.stringify({version:1,actors}),'utf8');
  const header=Buffer.alloc(4+meta.length+(meta.length%2),32);
  header.writeUInt32LE(header.length-4);meta.copy(header,4);
  const data=Buffer.concat([header,...chunks]);
  fs.writeFileSync(path.join(assets,key+'.bin'),data);
  console.log(key,data.length);
}
function roundCoord(x){
  if(!Number.isFinite(x)||Math.abs(x)>=2)throw Error('Out-of-range vertex '+x);
  return Math.round(x*16384);
}
