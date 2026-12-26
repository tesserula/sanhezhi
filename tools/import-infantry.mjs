// SPDX-License-Identifier: MPL-2.0
// Offline import of Meshy's Armored Sentinel. Run from the game directory:
// node tools/import-infantry.mjs /path/to/unzipped-folder
// The importer alone needs three@0.160.1 and sharp@0.35.6.
import fs from 'node:fs';
import path from 'node:path';
import * as T from 'three';
import {FBXLoader} from 'three/examples/jsm/loaders/FBXLoader.js';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import sharp from 'sharp';

const dir=process.argv[2];
const names=fs.readdirSync(dir);
const source=names.find(s=>/_All_animation\.fbx$/i.test(s));
if(!source)throw new Error('Expected the animated Mixamo FBX and its four PNGs');
const file=path.join(dir,source),prefix=file.slice(0,-4);
const bytes=fs.readFileSync(file);
// Ignore FBX's embedded copies. Load the PBR channels explicitly below.
globalThis.window={URL,innerWidth:1,innerHeight:1};
T.TextureLoader.prototype.load=()=>new T.Texture();
const root=new FBXLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
root.updateMatrixWorld(true);
const meshes=[];
root.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)});
if(meshes.length!==1||!root.animations.length)throw new Error('Expected a single skinned character with animations');
const [mesh]=meshes,{skeleton}=mesh;
const geo=mergeVertices(mesh.geometry,1e-6);
const {position,normal,uv,skinIndex,skinWeight}=geo.attributes;
const vertices=position.count;
if(vertices>65535||skeleton.bones.length>255)throw new Error('Character exceeds packed index range');
// FBX in cm, facing +Z. Field units use metres, +Y up, -Z forward.
const basis=new T.Matrix4().makeScale(-.01,.01,-.01),inv=basis.clone().invert();
geo.applyMatrix4(basis.clone().multiply(mesh.bindMatrix));
const bones=skeleton.bones.map((b,i)=>({
  name:b.name.replace(/^mixamorig/,''),parent:skeleton.bones.indexOf(b.parent),
  at:new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()).applyMatrix4(basis).toArray()
}));
function pack(filename,meta,arrays){
  const json=Buffer.from(JSON.stringify(meta)),n=(json.length+3)&~3;
  const intro=Buffer.alloc(4+n,32);
  intro.writeUInt32LE(n);json.copy(intro,4);
  fs.writeFileSync(filename,Buffer.concat([intro,...arrays.map(a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength))]));
}
const weights=new Uint8Array(4*vertices),ids=new Uint8Array(4*vertices);
for(let i=0;i<vertices;i++){
  const parts=Array.from({length:4},(_,j)=>[skinIndex.array[4*i+j],skinWeight.array[4*i+j]]).sort((a,b)=>b[1]-a[1]);
  let left=255;
  for(let j=0;j<4;j++){
    ids[4*i+j]=parts[j][0];
    const w=j===3?left:Math.min(left,Math.round(255*parts[j][1]));
    weights[4*i+j]=w;left-=w;
  }
}
const normal8=Int8Array.from(normal.array,x=>Math.round(127*Math.max(-1,Math.min(1,x))));
if(uv.array.some(x=>x<-.0001||x>1.0001))throw new Error('Expected one texture atlas');
const tex=Uint16Array.from(uv.array,x=>Math.max(0,Math.min(65535,Math.round(x*65535))));
const index=Uint16Array.from(geo.index.array);
pack('assets/battle_infantry_mesh.bin',{version:1,vertices,indices:index.length,bones},
  [position.array,tex,index,normal8,ids,weights]);
console.log({vertices,triangles:index.length/3,bones:bones.length});
const image=channel=>sharp(prefix+channel+'.png');
await image('').webp({quality:94,smartSubsample:true}).toFile('assets/battle_infantry.webp');
await image('_normal').webp({quality:94,smartSubsample:true}).toFile('assets/battle_infantry_n.webp');
const rough=await image('_roughness').greyscale().raw().toBuffer({resolveWithObject:true});
const metal=await image('_metallic').greyscale().raw().toBuffer();
const mr=Buffer.alloc(rough.data.length*3);
for(let i=0;i<metal.length;i++){
  mr[i*3]=255;mr[i*3+1]=rough.data[i];mr[i*3+2]=metal[i];
}
await sharp(mr,{raw:{width:rough.info.width,height:rough.info.height,channels:3}})
 .resize(1024).webp({quality:93,smartSubsample:true}).toFile('assets/battle_infantry_mr.webp');

// Store the source clips for the reference viewer only. Sample the animated
// joint transforms including the armature, relative to the same bind space.
const mixer=new T.AnimationMixer(root),matrix=new T.Matrix4(),frames=[],clips=[];
const fps=60;
for(const clip of root.animations){
  mixer.stopAllAction();
  const action=mixer.clipAction(clip).setLoop(T.LoopOnce,1);
  action.clampWhenFinished=true;action.play();
  const count=Math.round(clip.duration*fps)+1;
  clips.push({name:clip.name,count});
  const block=new Int16Array(count*bones.length*12);
  let k=0;
  for(let j=0;j<count;j++){
    mixer.setTime(Math.min(j/fps,clip.duration));root.updateMatrixWorld(true);
    skeleton.bones.forEach((joint,i)=>{
      matrix.copy(basis).multiply(joint.matrixWorld).multiply(skeleton.boneInverses[i]).multiply(inv);
      for(const f of [0,4,8,12,1,5,9,13,2,6,10,14]){
        const x=matrix.elements[f]*8192;
        if(!Number.isFinite(x)||Math.abs(x)>32767)throw new Error('Out of range: '+clip.name+' '+x);
        block[k++]=Math.round(x);
      }
    });
  }
  frames.push(block);
}
fs.mkdirSync('docs/meshy-field-kit',{recursive:true});
pack('docs/meshy-field-kit/infantry-motions.bin',{fps,bones:bones.length,clips},frames);
console.log(clips);
