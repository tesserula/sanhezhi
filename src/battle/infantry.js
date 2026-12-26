// SPDX-License-Identifier: MPL-2.0
/* Meshy infantry, in field coordinates. Share the indexed mesh and material
 * maps with the motion viewer, but keep its animation library out of battles. */
function infantryData(buffer){
  const offset=new DataView(buffer).getUint32(0,true);
  const meta=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,offset)));
  return {meta,start:4+offset};
}
function infantryMesh(T,buffer){
  const {meta,start}=infantryData(buffer),{vertices:n,indices,bones}=meta;
  const detail=meta.version===2;
  if((!detail&&meta.version!==1)||!n||!bones?.length||indices%3||buffer.byteLength!==start+27*n+(detail?4:2)*indices)
    throw Error('步卒网格数据不完整');
  const g=new T.BufferGeometry();
  let pos=start;
  function read(A,count){
    const data=new A(buffer,pos,count);
    pos+=data.byteLength;return data;
  }
  // The close LOD has over 65k vertices. Read its 32-bit indices first.
  if(detail)g.setIndex(new T.BufferAttribute(read(Uint32Array,indices),1));
  g.setAttribute('position',new T.BufferAttribute(read(Float32Array,n*3),3));
  if(meta.colors)g.setAttribute('bfAlbedo',new T.BufferAttribute(read(Uint8Array,n*4),4,true));
  else g.setAttribute('uv',new T.BufferAttribute(read(Uint16Array,n*2),2,true));
  if(!detail)g.setIndex(new T.BufferAttribute(read(Uint16Array,indices),1));
  g.setAttribute('normal',new T.BufferAttribute(read(Int8Array,n*3),3,true));
  g.setAttribute('joints',new T.BufferAttribute(read(Uint8Array,n*4),4));
  g.setAttribute('weights',new T.BufferAttribute(read(Uint8Array,n*4),4,true));
  return {g,bones};
}
// Only the single-file build deflates the embedded meshes. Hosted .bin
// files remain directly readable, including in the standalone motion viewer.
async function battleMeshBytes(key,root=''){
  const url=window.HanAssets?.[key]||root+'assets/'+key+'.bin';
  const r=await fetch(url);
  if(!r.ok)throw Error(key+' '+r.status);
  if(!url.startsWith('data:application/deflate;'))return r.arrayBuffer();
  return new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}
async function loadInfantry(T,root='',detail=false,archer=false,ranks=archer){
  const prefix=archer?'battle_archer':detail?'battle_sentinel':'battle_infantry';
  const url=(key,ext)=>window.HanAssets?.[key]||root+'assets/'+key+'.'+ext;
  const loader=new T.TextureLoader();
  const read=async key=>infantryMesh(T,await battleMeshBytes(key,root));
  const [model,mid,far,map,normalMap,mr]=await Promise.all([
    read(prefix+'_mesh'),ranks?read(prefix+'_mid_mesh'):null,ranks?read(prefix+'_far_mesh'):null,
    ...['','_n','_mr'].map(suffix=>loader.loadAsync(url(prefix+suffix,'webp')))
  ]);
  await Promise.all([map,normalMap,mr].map(t=>t.image.decode?.()));
  map.colorSpace=T.SRGBColorSpace;
  for(const t of [map,normalMap,mr]){t.anisotropy=8;t.flipY=!detail}
  const maps={map,normalMap,roughnessMap:mr,metalnessMap:mr,roughness:1,metalness:1};
  return {...model,maps,archer,mid:mid&&{...mid,maps,archer,dispose(){}},
    far:far&&{...far,archer,distant:true,maps:{roughness:.77,metalness:.11},dispose(){}},
    dispose(){model.g.dispose();mid?.g.dispose();far?.g.dispose();map.dispose();normalMap.dispose();mr.dispose()}};
}

// Fold the Mixamo weights into the field rig. Keep the original A pose as
// the common bind space. Each weapon has its own forearm and wrist alignment.
function infantryBind(T,model){
  const {g,bones}=model,{position,normal,joints,weights}=g.attributes;
  const anchors={},ids=[],V=(...p)=>new T.Vector3(...p),M=()=>new T.Matrix4();
  const hands=[],archer=model.archer;
  const release=archer?new T.BufferAttribute(new Float32Array(position.count*3),3):null;
  if(release)g.setAttribute('bfRelease',release);
  for(const bone of bones)anchors[bone.name]=V(...bone.at);
  for(const {name} of bones){
    const i=Number(name.startsWith('Right'));
    const limb=name.replace(/^(Left|Right)/,'');
    const id=limb.startsWith('Hand')?13+i:({
      Hips:12,Spine:0,Spine1:0,Spine2:0,Neck:11,Head:11,HeadTop_End:11,headfront:11,
      Shoulder:0,Arm:3+i,ForeArm:9+i,UpLeg:1+i,Leg:7+i,Foot:18+i,ToeBase:18+i,Toe_End:18+i
    })[limb];
    if(id==null)throw Error('未映射的步卒骨骼 '+name);
    ids.push(id);
  }
  const smooth=T.MathUtils.smoothstep;
  for(const [i,side] of ['Left','Right'].entries()){
    const sign=2*i-1,o=anchors[side+'Hand'];
    const u=(archer?V(.89*sign,.45,-.17):V(.82*sign,.57,-.07)).normalize();
    const forward=(archer?V(.45*sign,-.88,-.124):V(.55*sign,-.81,-.208)).normalize();
    const back=V().crossVectors(forward,u).normalize();
    u.crossVectors(back,forward);back.multiplyScalar(sign);
    hands.push({o,sign,u,forward,back});
  }
  const p=V(),n=V(),v=V();
  for(let k=0;k<position.count;k++){
    p.fromBufferAttribute(position,k);
    const influences=new Map();
    function add(j,w){if(w>0)influences.set(j,(influences.get(j)||0)+w)}
    for(let c=0;c<4;c++){
      const id=ids[joints.array[4*k+c]],w=weights.array[4*k+c]/255;
      // The joined skirt should flex less than the trouser legs.
      const skirt=!archer&&(id===1||id===2)?.50*smooth(p.y,.715,.87):0;
      add(id,w*(1-skirt));add(12,w*skirt);
    }
    // Curl the empty hands around the vertical shield bar and weapon haft.
    // Bend the normals with the fingers and leave the bracers untouched.
    const i=p.x>0?1:0,{o,sign,u,forward,back}=hands[i];
    if(Math.abs(p.x)>.40&&p.y<1.09){
      v.subVectors(p,o);
      const d=v.dot(forward),h=v.dot(u),r=v.dot(back);
      if(d>-.055){
        const blend=smooth(d,-.055,.018);
        influences.clear();add(13+i,blend);add(9+i,1-blend);
        if(d>.055){
          const thumb=smooth(h,.018,.052)*smooth(-r,archer?.006:.016,archer?.031:.044);
          const angle=Math.min(3.94,(d-.055)*(archer?34:30))*(1-.8*thumb);
          const radius=.034+r*.87;
          const palm=radius*Math.cos(angle)-.034,tip=.055+radius*Math.sin(angle);
          p.copy(o).addScaledVector(u,h*.95).addScaledVector(forward,tip+.024*thumb)
            .addScaledVector(back,palm-.016*thumb);
          if(release&&i===1){
            // Uncurl away from the string after loosing, keeping the
            // knuckles in the same wrist space as the gripping pose.
            v.fromBufferAttribute(position,k).sub(p);release.setXYZ(k,v.x,v.y,v.z);
          }
          position.setXYZ(k,p.x,p.y,p.z);
          n.fromBufferAttribute(normal,k).applyAxisAngle(u,sign*angle);
          normal.setXYZ(k,n.x,n.y,n.z);
        }
      }
    }
    const pairs=[...influences].sort((a,b)=>b[1]-a[1]).slice(0,4);
    const sum=pairs.reduce((s,x)=>s+x[1],0);
    let left=255;
    for(let c=0;c<4;c++){
      const j=4*k+c,w=c===pairs.length-1?left:Math.min(left,Math.round((pairs[c]?.[1]||0)/sum*255));
      joints.array[j]=pairs[c]?.[0]||0;weights.array[j]=w;left-=w;
    }
  }
  // Align each segment separately before applying the shared animated
  // matrices. Blending after alignment keeps the elbow and knee seams closed.
  function segment(a,b,A,B){
    const src=V().subVectors(b,a),dst=V().subVectors(B,A);
    const scale=dst.length()/src.length(),rot=new T.Quaternion().setFromUnitVectors(src.normalize(),dst.normalize());
    const stretch=M(),v=src.toArray();
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)stretch.elements[i*4+j]+=(scale-1)*v[i]*v[j];
    return M().makeTranslation(A.x,A.y,A.z).multiply(M().makeRotationFromQuaternion(rot))
      .multiply(stretch).multiply(M().makeTranslation(-a.x,-a.y,-a.z));
  }
  return function fit(P){
    const fit=Array.from({length:20},M);
    fit[0]=M().makeScale(.97,.934,.97).setPosition(0,.047,-.015);
    fit[12]=fit[0];fit[11]=fit[0];
    for(const [i,side] of ['Left','Right'].entries()){
      const {o,u,forward,back,sign}=hands[i],joint=s=>anchors[side+s],at=s=>V(...P[s+side[0]]);
      const hip=at('hip'),knee=at('knee'),ankle=V(sign*.105,.085,.01);
      fit[1+i]=segment(joint('UpLeg'),joint('Leg'),hip,knee);
      fit[7+i]=segment(joint('Leg'),joint('Foot'),knee,ankle);
      const foot=joint('Foot');
      fit[18+i]=M().makeScale(.98,.95,.98).setPosition(sign*.112-foot.x*.98,0,-.019);
      const sh=at('sh'),elbow=at('elbow'),hand=at('hand');
      fit[3+i]=segment(joint('Arm'),joint('ForeArm'),sh,elbow);
      const wrist=hand.clone().lerp(elbow,.215);wrist.x+=sign*.024;
      fit[9+i]=segment(joint('ForeArm'),o,elbow,wrist);
      fit[13+i]=M().makeBasis(back.clone().multiplyScalar(sign),u,forward.clone().negate()).transpose()
        .setPosition(hand.x+sign*.034,hand.y,hand.z+.055).multiply(M().makeTranslation(-o.x,-o.y,-o.z));
    }
    return fit;
  };
}

// A batch shares its transforms and pose rows with the corresponding
// sword/shield or spear/shield batch. Weapons keep their contact-tested IK.
function battleInfantry(T,troops,model,portraits){
  const fit=infantryBind(T,model),materials=new Map();
  const skin=`
    attribute vec4 joints,weights;
    #ifdef BF_ARCHER
      attribute vec3 bfRelease;
    #endif
    uniform mat4 bfBind[20];
    void infantrySkin(out vec3 p,out vec3 n){
      int row=int(action.x+.5);
      ivec2 origin=ivec2((row%4)*72,row/4);
      vec3 source=position;
      #ifdef BF_ARCHER
        float cycle=fract(action.z);
        float open=smoothstep(.685,.735,cycle)*(1.-smoothstep(.80,.97,cycle));
        source+=bfRelease*(.18+.72*open)*max(0.,anim.z);
      #endif
      float head=smoothstep(1.52,1.69,source.y);
      source.x*=1.+head*(fract(anim.w*17.4)-.5)*.139;
      source.y+=head*(fract(anim.w*7.65)-.5)*.026;
      float jaw=head*(1.-smoothstep(1.64,1.73,position.y))*smoothstep(.025,.08,-position.z);
      source.x*=1.+jaw*(fract(anim.w*22.9)-.5)*.22;
      source.y+=jaw*(fract(anim.w*9.7)-.5)*.013;
      p=vec3(0.);n=vec3(0.);
      for(int i=0;i<4;i++){
        if(weights[i]==0.)break;
        int j=int(joints[i]+.5);
        ivec2 uv=origin+ivec2(j*3,0);
        vec4 a=palette(uv);
        vec4 b=palette(uv+ivec2(1,0));
        vec4 c=palette(uv+ivec2(2,0));
        mat3 r=mat3(a.xyz,b.xyz,c.xyz);
        mat4 bind=bfBind[j];
        vec3 pt=r*(bind*vec4(source,1.)).xyz+vec3(a.w,b.w,c.w);
        vec3 dir=r*mat3(bind)*normal;
        if(anim.y<0.)bfFall(pt,dir,j>=18?j+8:j);
        p+=weights[i]*pt;
        n+=weights[i]*dir;
      }
      n=normalize(n);
    }`;
  function material(kind,hex){
    const key=kind+':'+hex;
    if(materials.has(key))return materials.get(key);
    const bind=fit(troops.pivots(kind));
    const m=new T.MeshStandardMaterial({...model.maps,envMapIntensity:.57,normalScale:new T.Vector2(.83,.83)});
    const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    if(model.archer)for(const mat of [m,d])mat.defines={...mat.defines,BF_ARCHER:1};
    if(model.distant)m.defines.BF_DISTANT=1;
    function install(shader){
      shader.uniforms.bfBones={value:troops.rig.texture};
      shader.uniforms.bfRest={value:troops.rig.rest};
      shader.uniforms.uTime=troops.clock;
      shader.uniforms.bfBind={value:bind};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+troops.rigGLSL(kind)+skin);
    }
    m.onBeforeCompile=sh=>{
      install(sh);
      sh.uniforms.bfWet=troops.wetness;
      sh.uniforms.bfClock=troops.clock;
      sh.uniforms.bfDye={value:new T.Color(hex)};
      sh.uniforms.bfFaces={value:portraits};
      sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
        attribute float bfFade;
        varying vec3 vSoldier,vBind;
        #ifdef BF_DISTANT
          attribute vec4 bfAlbedo;
          varying vec3 vAlbedo;
        #endif`)
        .replace('#include <beginnormal_vertex>','vec3 objectNormal,manPos;infantrySkin(manPos,objectNormal);')
        .replace('#include <begin_vertex>',`vec3 transformed=manPos;vSoldier=vec3(bfFade,anim.w,position.y);vBind=position;
          #ifdef BF_DISTANT
            vAlbedo=pow(bfAlbedo.rgb,vec3(2.2));
          #endif`);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 vSoldier,vBind;
        #ifdef BF_DISTANT
          varying vec3 vAlbedo;
        #endif
        uniform sampler2D bfFaces;
        uniform vec3 bfDye;
        uniform float bfWet,bfClock;`)
        .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
          if(vSoldier.x>0.&&fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))<vSoldier.x)discard;`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          #ifdef BF_DISTANT
            diffuseColor.rgb=vAlbedo;
          #endif
          vec3 base=diffuseColor.rgb;
          float cloth=smoothstep(.001,.016,base.b-base.r)*smoothstep(.6,.85,vSoldier.z);
          vec3 dye=bfDye/max(.04,dot(bfDye,vec3(.2126,.7152,.0722)));
          float seed=vSoldier.y;
          #ifdef BF_ARCHER
          // Neutral woven tunic. Keep the leather, collar and sash dark.
          float linen=smoothstep(.79,.83,vBind.y)*(1.-smoothstep(1.53,1.60,vBind.y));
          linen*=1.-smoothstep(.33,.388,abs(vBind.x));
          linen*=(1.-smoothstep(.013,.053,base.r-base.g))*smoothstep(.018,.066,base.g);
          diffuseColor.rgb*=mix(vec3(1.),clamp(dye,vec3(.52),vec3(2.15))*vec3(1.,1.13,1.52),linen*.78);
          float tone=.8+.28*fract(seed*4.3);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.94,.78,.69)*tone,smoothstep(.18,.52,base.r));
          #else
          diffuseColor.rgb*=mix(vec3(1.),clamp(dye,vec3(.44),vec3(2.12)),cloth*(.38+.42*fract(seed*39.)));
          float skinMask=smoothstep(.13,.32,base.r)*smoothstep(.038,.126,base.r-base.b);
          float shadow=1.-.21*smoothstep(1.50,1.58,vBind.y)*(1.-smoothstep(1.62,1.67,vBind.y));
          diffuseColor.rgb*=mix(vec3(1.),vec3(.87,.74,.63)*(.63+.33*fract(seed*4.3))*shadow,skinMask);
          // Keep one original face. Project the other infantry portraits
          // onto the cheeks and brows in bind space, clear of the helmet.
          int id=min(8,int(floor(seed*9.)));
          float x=vBind.x-.0028,y=vBind.y;
          if(id!=5&&y>1.605&&y<1.775&&vBind.z<-.03&&abs(x)<.08){
            const vec4 marks[9]=vec4[9](
              vec4(214,167,265,316),vec4(211,164,255,308),vec4(213,161,258,315),
              vec4(212,157,248,306),vec4(212,161,256,310),vec4(213,163,257,310),
              vec4(216,160,252,310),vec4(212,159,256,310),vec4(216,158,257,317));
            vec4 m=marks[id];
            float row=y<1.666?mix(401.,m.w,(y-1.613)/.053):
                      y<1.694?mix(m.w,m.z,(y-1.666)/.028):
                      y<1.737?mix(m.z,m.y,(y-1.694)/.043):m.y-(y-1.737)*2010.;
            float blink=1.-smoothstep(.0,.083,abs(mod(bfClock+seed*8.1,3.1+seed)-.12));
            float lid=(1.-smoothstep(.012,.023,abs(abs(x)-.034)))*(1.-smoothstep(3.,23.,abs(row-m.y)));
            row-=lid*blink*18.;
            vec2 texel=vec2(float(id%3),float(id/3))*418.+vec2(m.x-x*(1850.+abs(x)*2690.),row);
            vec3 face=texture2D(bfFaces,vec2(texel.x,1254.-texel.y)/1254.,-.4).rgb;
            float edge=smoothstep(.032,.066,-vBind.z)*(1.-smoothstep(.060,.079,abs(x)));
            edge*=smoothstep(1.606,1.62,y)*(1.-smoothstep(1.76,1.771,y));
            diffuseColor.rgb=mix(diffuseColor.rgb,face*(1.03+.25*fract(seed*4.3)),edge*.94);
          }
          #endif
          diffuseColor.rgb*=mix(.79,1.10,smoothstep(.0,1.1,vSoldier.z))*(1.-bfWet*.16);`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor-bfWet*.18,.28,1.);`);
    };
    d.onBeforeCompile=sh=>{
      install(sh);
      sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','vec3 transformed,dummyN;infantrySkin(transformed,dummyN);');
    };
    m.customProgramCacheKey=()=>'infantry';d.customProgramCacheKey=()=>'infantry-depth';
    const pair={m,d};materials.set(key,pair);return pair;
  }
  return {
    attach(man,kind,hex){
      const g=new T.BufferGeometry(),{m,d}=material(kind,hex);
      for(const key in model.g.attributes)g.setAttribute(key,model.g.attributes[key]);
      g.setIndex(model.g.index);
      for(const key of ['anim','action','bfFade'])g.setAttribute(key,man.geometry.attributes[key]);
      const body=new T.InstancedMesh(g,m,man.instanceMatrix.count);
      body.instanceMatrix=man.instanceMatrix;body.instanceColor=man.instanceColor;
      body.boundingSphere=man.boundingSphere;body.customDepthMaterial=d;
      body.frustumCulled=man.frustumCulled;body.castShadow=man.castShadow;body.receiveShadow=true;
      body.name='Meshy / '+kind;
      body.visible=man.visible;body.count=man.count;
      const first=man.geometry.userData.weaponStart;
      // Keep the grip and bow geometry in the companion batch.
      const {start,count}=man.geometry.drawRange;
      const end=Math.min(man.geometry.index.count,start+count);
      man.geometry.setDrawRange(first,end-first);
      return body;
    },
    dispose(){for(const {m,d} of materials.values()){m.dispose();d.dispose()}model.dispose()}
  };
}
if(typeof module!=='undefined')module.exports={infantryData,infantryMesh,infantryBind};
