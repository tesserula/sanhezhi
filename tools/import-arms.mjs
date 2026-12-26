// SPDX-License-Identifier: MPL-2.0
// Meshy Ancient Shield, Saber and Spearhead exports. Run from the repository
// root with the three original GLBs in that order. All outputs are local.
import fs from 'node:fs';
import sharp from 'sharp';
import {MeshoptSimplifier as simplify,MeshoptEncoder} from 'meshoptimizer';

const sources=process.argv.slice(2);
if(sources.length!==3)throw Error('Expected Shield.glb Saber.glb Spearhead.glb');
await Promise.all([simplify.ready,MeshoptEncoder.ready]);
const specs=[
  ['shield',32000,596,[0,0,2],.604],
  ['saber',11500,430,[2,0,1],.059],
  ['spearhead',6400,272,[2,1,1],.127]
];
const tiles=[],parts=[],data=[];
let shieldProjection;
for(const [i,[name,high,mid,area,width]] of specs.entries()){
  const file=fs.readFileSync(sources[i]),size=file.readUInt32LE(12),base=28+size;
  const doc=JSON.parse(file.toString('utf8',20,20+size));
  const p=doc.meshes[0].primitives[0],mat=doc.materials[p.material],pbr=mat.pbrMetallicRoughness;
  if(doc.nodes.length!==1||p.mode!==4||Math.abs(doc.accessors[p.attributes.POSITION].max[0]-width)>.002)
    throw Error('Unexpected model or orientation for '+name);
  const bytes=id=>{
    const view=doc.bufferViews[id],start=base+(view.byteOffset||0);
    return file.subarray(start,start+view.byteLength);
  };
  function attr(id){
    const a=doc.accessors[id],arr=bytes(a.bufferView),stride={VEC2:2,VEC3:3,SCALAR:1}[a.type];
    const Type={5125:Uint32Array,5126:Float32Array}[a.componentType];
    if(!Type||!stride||doc.bufferViews[a.bufferView].byteStride)throw Error('Unexpected accessor '+id);
    return new Type(arr.buffer,arr.byteOffset+(a.byteOffset||0),a.count*stride);
  }
  const [x,y,w]=area;
  const maps=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture];
  tiles.push({x,y,w,images:maps.map(m=>bytes(doc.images[doc.textures[m.index].source].bufferView))});
  const pos=attr(p.attributes.POSITION),normal=attr(p.attributes.NORMAL),uv=attr(p.attributes.TEXCOORD_0);
  const idx=attr(p.indices),n=pos.length/3,attributes=new Float32Array(n*5);
  if(name==='shield')shieldProjection=await shieldViews(pos,uv,idx,tiles[0].images[0]);
  for(let k=0;k<n;k++){
    for(let j=0;j<3;j++)attributes[5*k+j]=normal[3*k+j];
    attributes[5*k+3]=uv[k*2];attributes[5*k+4]=uv[k*2+1];
  }
  for(const budget of [high,mid]){
    const project=name==='shield'&&budget===mid;
    const out=project?shieldSurface(pos,idx,budget):
      simplify.simplifyWithAttributes(idx,pos,3,attributes,5,[.002,.002,.002,.048,.048],null,budget*3,.025)[0];
    const [remap,count]=MeshoptEncoder.reorderMesh(out,true,false);
    if(count>65535)throw Error('Index overflow');
    const pp=new Int16Array(count*3),tt=new Uint16Array(count*2),nn=new Int8Array(count*3);
    // A four-pixel replicated gutter at each 1024px tile boundary.
    for(let id=0;id<remap.length;id++){
      const a=remap[id],k=id%n;if(a>=count)continue;
      for(let j=0;j<3;j++){
        pp[3*a+j]=Math.round(pos[3*k+j]*32767);
        nn[3*a+j]=Math.round(normal[3*k+j]*127);
      }
      if(project){
        const clamp=t=>Math.max(.003,Math.min(.997,t));
        tt[a*2]=Math.round(65535*((id>=n?1:0)+clamp(.5-pos[3*k]/1.208))/3);
        tt[a*2+1]=Math.round(65535*clamp(.5-pos[3*k+1]/1.904));
      }else{
        tt[a*2]=Math.round(65535*(x+(4+uv[2*k]*(1024*w-8))/1024)/3);
        tt[a*2+1]=Math.round(65535*(y+(4+uv[2*k+1]*(1024*w-8))/1024)/2);
      }
    }
    for(const arr of [pp,tt,Uint16Array.from(out),nn])data.push(Buffer.from(arr.buffer));
    if(count%2)data.push(Buffer.alloc(1));
    parts.push({name,detail:budget===high,count,indices:out.length});
    console.log(name,count,out.length/3);
  }
}
for(const [i,[suffix,size,quality]] of [['',1024,89],['_n',512,91],['_mr',512,89]].entries()){
  const pad=size/256,inputs=[];
  for(const {x,y,w,images} of tiles){
    const input=await sharp(images[i]).resize(size*w-2*pad,size*w-2*pad)
      .extend({top:pad,left:pad,right:pad,bottom:pad,extendWith:'copy'}).png().toBuffer();
    inputs.push({input,left:x*size,top:y*size});
  }
  await sharp({create:{width:3*size,height:2*size,channels:3,background:'#808080'}})
    .composite(inputs).webp({quality,smartSubsample:true}).toFile('assets/battle_arms'+suffix+'.webp');
}
// One colour lookup for midrange weapons and the two distant shield faces.
const low=[{input:shieldProjection,left:0,top:0}];
for(const {y,images} of tiles.slice(1)){
  const input=await sharp(images[0]).resize(254,254).extend({top:1,left:1,bottom:1,right:1,extendWith:'copy'}).png().toBuffer();
  low.push({input,left:512,top:y*256});
}
await sharp({create:{width:768,height:512,channels:4,background:'#67412a00'}})
  .composite(low).webp({quality:91,smartSubsample:true}).toFile('assets/battle_arms_far.webp');
const json=JSON.stringify({version:1,parts}),h=Buffer.from(json.padEnd((json.length+3)&~3));
const prefix=Buffer.alloc(4);prefix.writeUInt32LE(h.length);
fs.writeFileSync('assets/battle_arms_mesh.bin',Buffer.concat([prefix,h,...data]));

// Weld UV seams before simplification. Split the rim into just two UV
// islands after reduction so small worn patches do not stretch across it.
function shieldSurface(pos,idx,budget){
  const n=pos.length/3,unique=new Map(),weld=new Uint32Array(n);
  for(let i=0;i<n;i++){
    const key=pos[3*i]+','+pos[3*i+1]+','+pos[3*i+2];
    if(!unique.has(key))unique.set(key,i);
    weld[i]=unique.get(key);
  }
  const [out]=simplify.simplify(idx.map(i=>weld[i]),pos,3,budget*3,.025,['Sparse']);
  if(out.length>3*(budget+2))throw Error('Unexpected shield topology');
  for(let i=0;i<out.length;i+=3){
    const a=3*out[i],b=3*out[i+1],c=3*out[i+2];
    const z=(pos[b]-pos[a])*(pos[c+1]-pos[a+1])-(pos[b+1]-pos[a+1])*(pos[c]-pos[a]);
    if(z<0)for(let j=0;j<3;j++)out[i+j]+=n;
  }
  return out;
}

// Orthographic albedo for distant ranks. Render both faces from the original
// UVs without baking a light direction into the moving shield.
async function shieldViews(pos,uv,idx,image){
  const {data:rgb,info}=await sharp(image).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const w=512,h=800,depth=new Float32Array(w*h*2).fill(-Infinity);
  const pixels=Buffer.alloc(w*h*2*4);
  const at=i=>[(.5-pos[i*3]/1.208)*w-.5,(.5-pos[i*3+1]/1.904)*h-.5,pos[i*3+2],uv[i*2],uv[i*2+1]];
  for(let k=0;k<idx.length;k+=3){
    const a=at(idx[k]),b=at(idx[k+1]),c=at(idx[k+2]);
    const dx=b[0]-a[0],dy=b[1]-a[1],ex=c[0]-a[0],ey=c[1]-a[1],det=dx*ey-dy*ex;
    if(!det)continue;
    const x0=Math.ceil(Math.min(a[0],b[0],c[0])),x1=Math.max(a[0],b[0],c[0]);
    const y0=Math.ceil(Math.min(a[1],b[1],c[1])),y1=Math.max(a[1],b[1],c[1]);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const v=((x-a[0])*ey-(y-a[1])*ex)/det,t=(dx*(y-a[1])-dy*(x-a[0]))/det,s=1-v-t;
      if(v<0||t<0||s<0||x<0||x>=w||y<0||y>=h)continue;
      const i=y*2*w+x+(det>0?0:w),z=(s*a[2]+v*b[2]+t*c[2])*Math.sign(det);
      if(depth[i]>=z)continue;
      depth[i]=z;
      const u=Math.floor((s*a[3]+v*b[3]+t*c[3])*info.width);
      const row=Math.floor((s*a[4]+v*b[4]+t*c[4])*info.height);
      const from=3*(row*info.width+u);
      pixels[4*i]=rgb[from];pixels[4*i+1]=rgb[from+1];pixels[4*i+2]=rgb[from+2];pixels[4*i+3]=255;
    }
  }
  return sharp(pixels,{raw:{width:w*2,height:h,channels:4}}).resize(w,w,{fit:'fill'}).png().toBuffer();
}
