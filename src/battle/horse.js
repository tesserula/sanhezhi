// SPDX-License-Identifier: MPL-2.0
/* A single skinned coat per distance tier. The bridle and the saddle stay
 * in the existing troop batch, driven by the same cavalry pose palette. */
function battleHorseMesh(T,buffer){
  const fail=()=>{throw Error('战马网格数据不完整')};
  if(buffer.byteLength<4)fail();
  const length=new DataView(buffer).getUint32(0,true);
  let offset=4+length;
  if(offset>buffer.byteLength||offset%4)fail();
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
  if(meta.version!==1||meta.parts?.length!==3)fail();
  function read(Type,n){
    if(offset+n*Type.BYTES_PER_ELEMENT>buffer.byteLength)fail();
    const data=new Type(buffer,offset,n);offset+=data.byteLength;return data;
  }
  const levels={};
  for(const {lod,count,indices} of meta.parts){
    if(!['close','mid','far'].includes(lod)||levels[lod]||!Number.isInteger(count)||count<1||
      !Number.isInteger(indices)||indices<3||indices%3)fail();
    const g=levels[lod]=new T.BufferGeometry();
    const index=read(count>65535?Uint32Array:Uint16Array,indices);
    if(index.some(i=>i>=count))fail();
    g.setIndex(new T.BufferAttribute(index,1));
    const p=read(Int16Array,count*3);
    g.setAttribute('position',new T.BufferAttribute(Float32Array.from(p,x=>x/16000),3));
    if(lod==='far')g.setAttribute('coatColor',new T.BufferAttribute(read(Uint8Array,count*4),4,true));
    else g.setAttribute('uv',new T.BufferAttribute(read(Uint16Array,count*2),2,true));
    g.setAttribute('normal',new T.BufferAttribute(read(Int8Array,count*3),3,true));
    g.setAttribute('horseSkin',new T.BufferAttribute(read(Uint8Array,count*3),3));
    if(offset%4)offset+=2;
  }
  if(offset!==buffer.byteLength)fail();
  return levels;
}

async function loadBattleHorse(T,troops){
  const loader=new T.TextureLoader();
  const [buffer,...textures]=await Promise.all([battleMeshBytes('battle_horse_mesh'),
    ...['','_n','_mr'].map(s=>{
      const key='battle_horse'+s;
      return loader.loadAsync(window.HanAssets?.[key]||'assets/'+key+'.webp');
    })]);
  const levels=battleHorseMesh(T,buffer);
  await Promise.all(textures.map(t=>t.image.decode?.()));
  for(const t of textures){t.flipY=false;t.anisotropy=4}
  textures[0].colorSpace=T.SRGBColorSpace;
  return battleHorse(T,troops,levels,textures);
}

function battleHorse(T,troops,levels,textures){
  const [map,normalMap,mr]=textures;
  const coat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.85,.85),
    roughnessMap:mr,metalnessMap:mr,metalness:1,roughness:1,envMapIntensity:.56});
  const distant=new T.MeshStandardMaterial({roughness:.78,envMapIntensity:.56});
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
  const pose=troops.rigGLSL('horse')+`
    attribute vec3 horseSkin;
    void horsePose(out vec3 p,out vec3 n){
      p=position;n=normal;
      pose(p,n,int(horseSkin.x+.5));
      if(horseSkin.z>.5){
        vec3 q=position,m=normal;
        pose(q,m,int(horseSkin.y+.5));
        p=mix(p,q,horseSkin.z/255.);
        n=normalize(mix(n,m,horseSkin.z/255.));
      }
    }`;
  function install(sh){
    sh.uniforms.uTime=troops.clock;
    sh.uniforms.bfBones={value:troops.rig.texture};
    sh.uniforms.bfRest={value:troops.rig.rest};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+pose);
  }
  depth.onBeforeCompile=sh=>{
    install(sh);
    sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>',
      'vec3 transformed,horseN;horsePose(transformed,horseN);');
  };
  depth.customProgramCacheKey=()=>'field-horse-depth';
  for(const mat of [coat,distant]){
    const far=mat===distant;
    const vary='varying float mountFade;'+(far?'varying vec3 coatRGB;':'');
    mat.customProgramCacheKey=()=>far?'field-horse-far':'field-horse';
    mat.onBeforeCompile=sh=>{
      install(sh);
      sh.uniforms.bfWet=troops.wetness;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+vary+
        'attribute float bfFade;'+(far?'attribute vec4 coatColor;':''))
        .replace('#include <beginnormal_vertex>','vec3 objectNormal,horseP;horsePose(horseP,objectNormal);')
        .replace('#include <begin_vertex>','vec3 transformed=horseP;mountFade=bfFade;'+
          (far?'coatRGB=pow(coatColor.rgb,vec3(2.2));':''));
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+vary+'uniform float bfWet;')
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(mountFade>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<mountFade)discard;`)
        .replace('#include <color_fragment>',`
          // Keep the source markings on the muzzle, socks, mane and tail.
          vec3 base=${far?'coatRGB':'diffuseColor.rgb'};
          float hair=smoothstep(.012,.13,base.r-base.b);
          float luma=dot(base,vec3(.31,.56,.13));
          vec3 chestnut=base*vec3(.99,.91,.84);
          vec3 bay=base*vec3(.56,.53,.5);
          vec3 black=mix(vec3(luma*.27),base*.35,.22);
          vec3 grey=vec3(1.,.974,.924)*min(.96,luma*1.68+.08);
          vec3 tone=mix(black,bay,smoothstep(.07,.32,vColor.r));
          tone=mix(tone,chestnut,smoothstep(.29,.44,vColor.r));
          tone=mix(tone,grey,smoothstep(.55,.98,vColor.g));
          diffuseColor.rgb=mix(base,tone,hair)*(1.-.16*bfWet);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor-.21*bfWet,.31,.91);`);
    };
  }
  return {textures,
    attach(tack,lod){
      const base=levels[lod],g=new T.BufferGeometry();
      for(const k in base.attributes)g.setAttribute(k,base.attributes[k]);
      g.setIndex(base.index);
      for(const k of ['anim','action','bfFade'])g.setAttribute(k,tack.geometry.attributes[k]);
      const m=new T.InstancedMesh(g,lod==='far'?distant:coat,tack.instanceMatrix.count);
      m.name='Meshy horse / '+lod;
      m.instanceColor=tack.instanceColor;m.instanceMatrix=tack.instanceMatrix;
      m.boundingSphere=tack.boundingSphere;m.frustumCulled=tack.frustumCulled;
      m.customDepthMaterial=depth;m.castShadow=tack.castShadow;m.receiveShadow=true;
      m.visible=tack.visible;m.count=tack.count;
      const first=tack.geometry.userData.tackStart;
      tack.geometry.setDrawRange(first,tack.geometry.index.count-first);
      return m;
    },
    dispose(){
      for(const g of Object.values(levels))g.dispose();
      for(const mat of [coat,distant,depth,...textures])mat.dispose();
    }
  };
}
if(typeof module!=='undefined')module.exports={battleHorseMesh,battleHorse};
