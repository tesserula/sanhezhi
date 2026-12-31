// SPDX-License-Identifier: MPL-2.0
/* Landscape for the field battle: layered ground, blade grass that follows
 * the camera, procedural pines, broadleaf trees and shrubs, chiselled
 * boulders, ridged mountains and the river. World metres, y up. A baked
 * mask (height, soil, rock, wet bank) lets every shader agree on where
 * grass grows; a trample canvas records where the armies have walked. */

// Close-up detail for just the twelve metres around the two horses.
// Pack pressure, contact shade and the direction of the crushed grass
// into one small field. Reconstructing it from the current stance and
// last footprint makes a seek independent of the previous camera frame.
function duelFooting(T){
  'use strict';
  const width=144,height=72,scale=12;
  const pixels=new Uint8Array(width*height*4);
  const map=new T.DataTexture(pixels,width,height,T.RGBAFormat);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.generateMipmaps=false;map.needsUpdate=true;
  const origin=new T.Vector3();
  function press(x,z,fx,fz,along,across,crush,shade){
    const cx=(x-origin.x)*scale+width*.5-.5,cz=(z-origin.y)*scale+height*.5-.5;
    const radius=Math.ceil(scale*Math.max(along,across));
    const first=Math.max(0,Math.floor(cx-radius)),last=Math.min(width-1,Math.ceil(cx+radius));
    const top=Math.max(0,Math.floor(cz-radius)),base=Math.min(height-1,Math.ceil(cz+radius));
    for(let j=top;j<=base;j++)for(let i=first;i<=last;i++){
      const dx=(i-cx)/scale,dz=(j-cz)/scale;
      const k=1-((fx*dx+fz*dz)/along)**2-((fx*dz-fz*dx)/across)**2;
      if(k<=0)continue;
      const n=4*(i+j*width),weight=k*k*(3-2*k);
      pixels[n+1]=Math.max(pixels[n+1],Math.round(255*shade*k*k));
      const force=Math.round(255*weight*crush);
      if(force>pixels[n]){
        pixels[n]=force;
        pixels[n+2]=Math.round(128+fx*103);
        pixels[n+3]=Math.round(128+fz*103);
      }
    }
  }
  function pose(at,riders){
    if(!at){origin.z=0;return}
    origin.set(at.x,at.z,1);
    pixels.fill(0);
    for(const side of ['a','d']){
      const {x,z,fx,fz,scale,rig,duel}=riders[side];
      press(x,z,fx,fz,1.59,.72,.23,.54);
      for(let i=0;i<4;i++){
        const foot=rig.feet[i],step=duel.feet?.[i];
        const px=x-(foot.x*fz+foot.z*fx)*scale,pz=z+(foot.x*fx-foot.z*fz)*scale;
        const lift=(step?.y||0)+(i<2?.345*duel.rear:0);
        const load=1-Math.min(1,lift/.116);
        if(step?.trail>0)press(at.x+step.from.x,at.z+step.from.z,fx,fz,.319,.226,.78*step.trail,.114*step.trail);
        if(load)press(px,pz,fx,fz,.353,.277,load,.97*load);
      }
    }
    map.needsUpdate=true;
  }
  return {pose,origin,map};
}
function battleNature(T,ctx){
  'use strict';
  const {scene,asset,heightAt,riverX,riverLevel}=ctx,K=ctx.mesh;
  const {v3,seg,tube,Builder,rng}=K;
  const FULL=[0,0,1,1];
  const MASK={x:-490,z:-410,w:980,d:820,nx:393,nz:329};
  const TR={min:-320,size:640,px:1024};
  const footing=duelFooting(T);
  const U={
    uFooting:{value:footing.map},uRing:{value:footing.origin},
    uTime:{value:0},uWet:{value:0},uRoad:{value:1},uDeploy:{value:0},
    uMask:{value:null},uTrample:{value:null},uMeadow:{value:asset('meadow')},
    uPatch:{value:asset('grass_path_2')},uSoil:{value:asset('aerial_ground_rock')},
    uRock:{value:asset('cliff')},uRock2:{value:asset('rock_06')},
    uMaskMin:{value:new T.Vector2(MASK.x,MASK.z)},uMaskSize:{value:new T.Vector2(MASK.w,MASK.d)},
    uMaskRes:{value:new T.Vector2(MASK.nx,MASK.nz)},
    uSunView:{value:v3(0,1,0)},uSunColor:{value:new T.Color(1,.88,.7)}
  };
  const groups={camps:new T.Group(),trees:new T.Group(),rocks:new T.Group(),grass:new T.Group(),hills:new T.Group()};
  for(const g of Object.values(groups))scene.add(g);
  let kind='plain',terrain,water,mapTrees=[],maskData=null,trampleDirty=false,trampleAt=0;

  const COMMON=`
    uniform float uTime,uWet,uRoad,uDeploy;
    uniform sampler2D uMask,uTrample,uMeadow,uFooting;
    uniform vec3 uRing;
    uniform vec2 uMaskMin,uMaskSize,uMaskRes;
    uniform vec3 uSunView,uSunColor;
    float bfH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float bfN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(bfH(i),bfH(i+vec2(1.,0.)),f.x),mix(bfH(i+vec2(0.,1.)),bfH(i+vec2(1.,1.)),f.x),f.y);}
    float bfF(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*bfN(p);p=mat2(1.6,1.2,-1.2,1.6)*p+vec2(3.1,1.7);a*=.5;}return s*1.0667;}
    vec4 bfMask(vec2 w){return texture2D(uMask,((w-uMaskMin)/uMaskSize*(uMaskRes-1.)+.5)/uMaskRes);}
    vec4 bfTrack(vec2 w){
      vec3 track=texture2D(uTrample,(w+320.)/640.).rgb*step(max(abs(w.x),abs(w.y)),319.);
      vec2 local=(w-uRing.xy)/vec2(12.,6.);
      if(uRing.z>.5&&max(abs(local.x),abs(local.y))<.5){
        vec4 foot=texture2D(uFooting,local+.5);
        return vec4(max(track.r,foot.r),mix(track.gb,foot.ba,foot.r),foot.g);
      }
      return vec4(track,0.);
    }
    vec3 bfTint(vec2 w){
      float m=bfF(w*.0031),d=bfF(w*.0094+7.3),p=bfF(w*.027+2.8);
      vec3 t=mix(vec3(.7,.82,.5),vec3(1.04,.96,.62),smoothstep(.2,.8,m));
      t=mix(t,vec3(1.1,.97,.56),smoothstep(.46,.84,d)*.5);
      t=mix(t,vec3(.62,.7,.46),smoothstep(.58,.9,bfF(w*.0061+4.4))*.34);
      return mix(t,vec3(.86,.8,.6),smoothstep(.62,.92,p)*.26);
    }
    float bfRoadZ(float x){return 7.*sin(x*.011+.6)+3.*sin(x*.031+1.7);}
    float bfRoad(vec2 w){return uRoad*smoothstep(5.2,1.6,abs(w.y-bfRoadZ(w.x))+(bfF(w*.07)-.5)*2.6+(bfN(w*.28)-.5)*1.4)*(1.-smoothstep(351.,383.,abs(w.x)));}
    float bfDry(vec2 w,vec4 mk){return smoothstep(.62,.94,bfF(w*.029)+.1*(bfN(w*.17)-.5)+.12*mk.g);}
    vec3 bfGrass(vec3 g,vec2 w){float l=dot(g,vec3(.3,.59,.11));vec3 meadow=mix(vec3(l),g,.66)*bfTint(w)*(.86+.22*bfF(w*.009+3.1));
      return meadow*mix(vec3(.74,.86,1.12),vec3(1.24,1.03,.89),smoothstep(.26,.81,bfF(w*.018+2.1)));}
  `;
  const WORLD_V=`
    #ifdef USE_INSTANCING
      mat4 bfM=modelMatrix*instanceMatrix;
    #else
      mat4 bfM=modelMatrix;
    #endif
    bfW=(bfM*vec4(transformed,1.)).xyz;bfWN=normalize(mat3(bfM)*objectNormal);`;
  /* Derivative bump (three.js perturbNormalArb) from a height in metres. */
  const BUMP=`
    #include <normal_fragment_maps>
    {
      vec3 dpx=dFdx(-vViewPosition),dpy=dFdy(-vViewPosition);
      float hx=dFdx(bfHt),hy=dFdy(bfHt);
      vec3 r1=cross(dpy,normal),r2=cross(normal,dpx);
      float det=dot(dpx,r1);
      normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2));
    }`;
  const HEIGHT_MIX=`
    vec3 bfMix(vec3 a,float ha,vec3 b,float hb,float t,inout float h){
      float sa=ha+1.-t,sb=hb+t,m=max(sa,sb)-.2;
      float wa=max(sa-m,0.),wb=max(sb-m,0.),s=wa+wb+1e-5;
      h=(ha*wa+hb*wb)/s;return (a*wa+b*wb)/s;
    }`;
  /* Foliage keeps its bent normals on both faces. */
  const KEEP_NORMAL='#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;';
  function patch(m,key,fn){
    m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U);fn(sh)};
    m.customProgramCacheKey=()=>key;return m;
  }

  /* ---------- Textures ---------- */
  function heightToNormal(H,k){
    const w=H.width,h=H.height,src=H.getContext('2d').getImageData(0,0,w,h).data;
    const N=document.createElement('canvas');N.width=w;N.height=h;
    const g=N.getContext('2d'),img=g.createImageData(w,h),d=img.data;
    const at=(x,y)=>src[(((y+h)%h)*w+((x+w)%w))*4]/255;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const nx=(at(x-1,y)-at(x+1,y))*k,ny=(at(x,y-1)-at(x,y+1))*k,l=Math.hypot(nx,ny,1),i=(y*w+x)*4;
      d[i]=(nx/l*.5+.5)*255;d[i+1]=(ny/l*.5+.5)*255;d[i+2]=(1/l*.5+.5)*255;d[i+3]=255;
    }
    g.putImageData(img,0,0);return N;
  }
  function canvasTexture(c,srgb){
    const t=new T.CanvasTexture(c);t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;
    if(srgb&&T.SRGBColorSpace)t.colorSpace=T.SRGBColorSpace;return t;
  }
  function barkTextures(){
    const w=256,h=512,r=rng(4411),A=document.createElement('canvas'),H=document.createElement('canvas');
    A.width=H.width=w;A.height=H.height=h;
    const a=A.getContext('2d'),g=H.getContext('2d');
    a.fillStyle='#5e4d40';a.fillRect(0,0,w,h);g.fillStyle='#9a9a9a';g.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){
      const x=r()*w,y=r()*h,pw=8+r()*22,ph=14+r()*40,t=r();
      a.fillStyle=`rgba(${120+t*50|0},${98+t*40|0},${80+t*30|0},.35)`;a.fillRect(x,y,pw,ph);
      g.fillStyle=`rgba(${200+t*55|0},${200+t*55|0},${200+t*55|0},.35)`;g.fillRect(x,y,pw,ph);
    }
    for(let i=0;i<70;i++){
      let x=r()*w;const lw=1.5+r()*4;
      for(const [c,col] of [[a,'rgba(30,22,17,.85)'],[g,'rgba(10,10,10,.9)']]){
        c.strokeStyle=col;c.lineWidth=lw;c.beginPath();let xx=x;c.moveTo(xx,-10);
        for(let y=0;y<=h+10;y+=16){xx+=(r()-.5)*7;c.lineTo(xx,y)}c.stroke();
      }
      for(let y=0;y<h;y+=10+r()*30){a.fillStyle='rgba(25,18,14,.6)';a.fillRect(x-6+r()*4,y,10+r()*10,1.5)}
    }
    for(let i=0;i<260;i++){a.fillStyle=r()<.5?'rgba(150,160,130,.28)':'rgba(190,190,170,.22)';a.beginPath();a.arc(r()*w,r()*h,1+r()*4,0,7);a.fill()}
    return {map:canvasTexture(A,true),normal:canvasTexture(heightToNormal(H,4),false)};
  }
  const bark=barkTextures();
  /* Bleed foliage colour into neighbouring transparent texels so mipmaps
   * do not average thin needles into black holes. Alpha stays low enough
   * that the full-resolution card still keeps gaps between needles. */
  function dilateFoliage(c,passes){
    const g=c.getContext('2d'),w=c.width,h=c.height,img=g.getImageData(0,0,w,h),d=img.data;
    for(let p=0;p<passes;p++){
      const src=new Uint8ClampedArray(d);
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
        const i=(y*w+x)*4;if(src[i+3]>=220)continue;
        let r=0,gg=0,b=0,n=0,best=0;
        for(let oy=-1;oy<=1;oy++)for(let ox=-1;ox<=1;ox++){
          if(!ox&&!oy)continue;
          const j=((y+oy)*w+x+ox)*4;
          if(src[j+3]>best)best=src[j+3];
          if(src[j+3]>20){r+=src[j];gg+=src[j+1];b+=src[j+2];n++}
        }
        if(!n)continue;
        if(src[i+3]<12){d[i]=r/n;d[i+1]=gg/n;d[i+2]=b/n;d[i+3]=Math.max(src[i+3],Math.min(42,best*.18))}
      }
    }
    g.putImageData(img,0,0);
  }
  function paintLeaf(g,x,y,len,wid,rot,tone,alpha){
    g.save();g.translate(x,y);g.rotate(rot);
    g.beginPath();
    g.moveTo(-len*.48,0);
    g.quadraticCurveTo(-len*.08,-wid,len*.42,-wid*.22);
    g.quadraticCurveTo(len*.56,0,len*.42,wid*.18);
    g.quadraticCurveTo(-len*.06,wid*.92,-len*.48,0);
    g.closePath();
    g.fillStyle=`rgba(${38+tone*46|0},${78+tone*62|0},${28+tone*26|0},${alpha})`;
    g.fill();
    g.fillStyle=`rgba(${86+tone*36|0},${128+tone*40|0},${46+tone*18|0},${alpha*.34})`;
    g.beginPath();g.ellipse(-len*.06,-wid*.16,len*.22,wid*.28,-.2,0,Math.PI*2);g.fill();
    g.strokeStyle=`rgba(24,40,16,${alpha*.45})`;g.lineWidth=1.15;
    g.beginPath();g.moveTo(-len*.4,0);g.quadraticCurveTo(0,-wid*.08,len*.4,0);g.stroke();
    g.restore();
  }
  function sprayAtlas(kind){
    const cell=512,c=document.createElement('canvas');c.width=c.height=cell*2;
    const g=c.getContext('2d'),r=rng(kind==='pine'?771:883);
    g.clearRect(0,0,c.width,c.height);
    for(let i=0;i<4;i++){
      const ox=(i%2)*cell,oy=(i>>1)*cell;
      g.save();g.beginPath();g.rect(ox+4,oy+4,cell-8,cell-8);g.clip();
      g.lineCap='round';
      if(kind==='pine'){
        // Several forked sprays share one card. The higher-order twigs and
        // their tips define the silhouette, including holes between forks.
        const y0=oy+262,tilt=(r()-.5)*58;
        const line=(x,y,u,v,col,w)=>{
          g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
        };
        line(ox+19,y0,ox+449,y0+tilt,'#685338',6);
        function shoot(x,y,angle,len,light){
          const dx=Math.cos(angle),dy=Math.sin(angle),size=.78+.32*r();
          line(x,y,x+dx*len,y+dy*len,'#465034',3.1);
          for(let j=0;j<54;j++){
            const t=r(),bx=x+dx*len*t,by=y+dy*len*t;
            const a=angle+(j%2?1:-1)*(.25+r()*1.12)*(1-.42*t),l=(13+r()*32)*size;
            const tone=(.26+.56*t+.18*r())*light;
            const col='rgb('+(43+tone*59|0)+','+(62+tone*70|0)+','+(42+tone*27|0)+')';
            line(bx,by,bx+Math.cos(a)*l,by+Math.sin(a)*l,col,1.4+r()*2.7);
          }
        }
        for(let k=0;k<13;k++){
          const t=.04+k/14,bx=ox+24+t*407,by=y0+t*tilt;
          const ang=(k%2?1:-1)*(.65+r()*.69)*(1-t*.44);
          const len=(126+r()*77)*(1-.58*t),dx=Math.cos(ang)*len,dy=Math.sin(ang)*len;
          line(bx,by,bx+dx,by+dy,'#544b31',3.6);
          for(let j=0;j<5;j++){
            const u=.16+j*.177,sign=j%2?1:-1;
            shoot(bx+dx*u,by+dy*u,ang+sign*(.38+r()*.7),35+r()*31,.51+.28*u+.26*r());
          }
          shoot(bx+dx*.75,by+dy*.75,ang,54,.9+r()*.22);
        }
        for(let j=0;j<9;j++)shoot(ox+76+j*43,y0+tilt*j/9,(r()-.5)*1.8,46+r()*20,.84+r()*.21);
      }else{
        const y0=oy+292,rise=28+r()*24;
        for(let m=0;m<6;m++){
          const t=m/5,x=ox+70+t*360,y=y0-t*rise+(r()-.5)*18;
          const grd=g.createRadialGradient(x,y,8,x,y,58+r()*22);
          grd.addColorStop(0,`rgba(${28+r()*16|0},${62+r()*22|0},${22+r()*10|0},.42)`);
          grd.addColorStop(1,'rgba(30,58,22,0)');
          g.fillStyle=grd;g.beginPath();g.ellipse(x,y,52+r()*16,36+r()*12,(r()-.5)*.5,0,Math.PI*2);g.fill();
        }
        g.strokeStyle='#53402c';g.lineWidth=3.4;
        g.beginPath();g.moveTo(ox+32,y0+12);g.quadraticCurveTo(ox+250,y0-rise*.45,ox+478,y0-rise);g.stroke();
        for(let tw=0;tw<9;tw++){
          const t=.06+tw/9*.88,x=ox+36+t*430,y=y0-t*rise+(r()-.5)*14;
          const side=tw%2?1:-1,len=52+r()*62,ang=side*(.65+r()*.55)-.12;
          g.strokeStyle='rgba(72,52,34,.72)';g.lineWidth=1.6;
          g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(ang)*len*.5,y+Math.sin(ang)*len*.5+(r()-.5)*8,x+Math.cos(ang)*len,y+Math.sin(ang)*len);g.stroke();
          const leaves=12+(r()*6|0);
          for(let n=0;n<leaves;n++){
            const u=.08+n/leaves*.88,lx=x+Math.cos(ang)*len*u+(r()-.5)*14,ly=y+Math.sin(ang)*len*u+(r()-.5)*14;
            paintLeaf(g,lx,ly,18+r()*20,8+r()*9,ang+(r()-.5)*1.4,r(),.88+r()*.1);
          }
        }
        for(let n=0;n<70;n++){
          const t=r(),x=ox+42+t*420,y=y0-t*rise+(r()-.5)*42;
          paintLeaf(g,x,y,16+r()*18,7+r()*8,(r()-.5)*2.6,r(),.84+r()*.14);
        }
      }
      g.restore();
    }
    dilateFoliage(c,kind==='pine'?1:2);
    g.globalCompositeOperation='destination-over';
    g.fillStyle=kind==='pine'?'rgba(62,85,53,.025)':'rgba(87,111,54,.025)';
    g.fillRect(0,0,c.width,c.height);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true;
    return t;
  }
  const pineSpray=sprayAtlas('pine'),leafSpray=sprayAtlas('broad');
  const sprayRect=i=>{const u=(i%2)*.5,v=(i>>1)*.5;return [u+.012,v+.012,u+.488,v+.488]};

  /* ---------- Terrain ---------- */
  function terrainMaterial(){
    const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0,envMapIntensity:.55});
    return patch(m,'bf-terrain',sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+WORLD_V);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;uniform sampler2D uPatch,uSoil,uRock;\n'+COMMON+HEIGHT_MIX)
        .replace('#include <map_fragment>',`
          vec2 w=bfW.xz;
          vec4 mk=bfMask(w);
          vec4 track=bfTrack(w);
          float tr=track.r;
          float nA=bfF(w*.043),nB=bfN(w*.21);
          vec2 warp=vec2(bfF(w*.011),bfF(w*.011+5.3))*1.35+vec2(bfN(w*.047),bfN(w*.041+2.2))*.38;
          vec3 gA=texture2D(uMeadow,w*.073+warp).rgb,gB=texture2D(uMeadow,mat2(.62,-.78,.78,.62)*w*.029+warp*.55+.41).rgb;
          vec3 gC=texture2D(uMeadow,mat2(.3,.95,-.95,.3)*w*.16+warp*1.1+2.4).rgb;
          vec3 grass=mix(mix(gA,gB,smoothstep(.22,.78,bfF(w*.017))),gC,.22);
          float bfHt=dot(grass,vec3(.3,.59,.11));
          grass=bfGrass(grass,w);
          grass*=.88+.22*smoothstep(.22,.78,bfHt);
          grass*=.82+.3*bfF(w*.0018+2.4);
          grass=mix(grass,grass*vec3(1.1,1.02,.74),smoothstep(.48,.86,bfF(w*.0064+5.))*.42);
          grass=mix(grass,grass*vec3(.74,.84,.58),smoothstep(.52,.88,bfF(w*.0041+9.1))*.34);
          grass*=.93+.14*bfN(w*.055+1.6);
          float clump=bfF(w*.021+4.6),blade=bfN(vec2(w.x*3.2+w.y*.7,w.y*1.7-w.x*.3));
          float streak=bfN(vec2(w.x*2.8+w.y*.45,w.y*2.35-w.x*.4));
          grass*=.84+.16*clump+.07*blade+.12*streak;
          float cover=1.-smoothstep(16.,64.,length(vViewPosition));
          float turf=bfN(vec2(w.x*8.4+w.y*1.1,w.y*7.1-w.x*.7));
          float turfFine=bfN(vec2(w.x*14.2+w.y*2.4,w.y*11.6-w.x*1.8));
          grass=mix(grass,grass*vec3(.7,.84,.52),cover*smoothstep(.32,.72,turf)*.42);
          grass=mix(grass,grass*vec3(.78,.9,.58),cover*smoothstep(.4,.78,turfFine)*.28);
          grass=mix(grass,grass*vec3(1.1,1.02,.7),smoothstep(.52,.88,bfF(w*.016+1.4))*.3);
          grass=mix(grass,grass*vec3(.7,.8,.55),smoothstep(.58,.9,bfF(w*.027+8.8))*.26);
          grass=mix(grass,vec3(.28,.26,.16),smoothstep(.78,.95,bfF(w*.011+6.2))*.12);
          vec3 soil=mix(texture2D(uSoil,w*.063).rgb,texture2D(uSoil,w*.019+.5).rgb,.4);
          soil=mix(vec3(dot(soil,vec3(.33))),soil,.52)*vec3(.94,.82,.62);
          vec3 dry=mix(grass*vec3(1.14,1.04,.72),texture2D(uPatch,w*.1).rgb*vec3(1.04,.96,.8),.42);
          vec3 forest=mix(grass*vec3(.58,.56,.44),soil*vec3(.62,.52,.4),.42+.32*nB);
          vec3 bw=pow(abs(normalize(bfWN)),vec3(4.));bw/=bw.x+bw.y+bw.z;
          vec3 rock=(texture2D(uRock,bfW.zy*.055).rgb*bw.x+texture2D(uRock,w*.055).rgb*bw.y+texture2D(uRock,bfW.xy*.055).rgb*bw.z)*vec3(.95,.93,.9);
          float road=bfRoad(w),zr=abs(w.y-bfRoadZ(w.x));
          float dryW=smoothstep(.4,.78,bfF(w*.011)+.14*(bfN(w*.08)-.5)+.1*mk.g)*(1.-mk.b);
          float litW=smoothstep(.12,.48,mk.g+(nA-.5)*.38+(nB-.5)*.22);
          float soilW=smoothstep(.62,.94,mk.g+(nA-.5)*.42);
          soilW*=.62+.55*bfN(w*.11+2.4);
          soilW=max(soilW,road*(.82-.28*smoothstep(.9,0.,zr)*nB));
          float scuff=tr*smoothstep(.26,.92,tr+(nB-.5)*.39+(turf-.5)*.38);
          soilW=max(soilW,.52*scuff);
          float bare=smoothstep(.74,.95,bfF(w*.03+4.2)+.16*(nB-.5))*(1.-road)*(1.-mk.b);
          soilW=max(soilW,bare*.2);
          float rockW=smoothstep(.28,.7,mk.b+(nA-.5)*.4);
          vec3 col=mix(grass,dry,dryW*.9);
          col=mix(col,forest,litW*.82);
          col=mix(col,soil*vec3(.91,.91,.82),tr*(.28+.36*turfFine));
          col=bfMix(col,bfHt,soil,dot(soil,vec3(.33)),soilW,bfHt);
          vec3 grit=mix(texture2D(uPatch,w*.16).rgb,soil,.38)*vec3(1.02,.94,.78);
          col=mix(col,grit,road*(.62+.22*nB));
          col=bfMix(col,bfHt,rock,dot(rock,vec3(.33)),rockW,bfHt);
          float rut=road*smoothstep(.4,.08,abs(zr-1.1))*(1.-smoothstep(45.,130.,length(vViewPosition)));
          col*=1.-.21*rut-.16*tr;bfHt-=.3*rut+.17*tr;
          float cloud=bfF(w*.0052+vec2(uTime*.007,0.));
          col*=mix(vec3(.68,.76,.85),vec3(1.09,1.06,1.),smoothstep(.26,.63,cloud));
          float damp=clamp(uWet*(.3+.7*max(soilW,tr))+mk.a*.85,0.,1.);
          col*=mix(1.,.56,damp*(1.-rockW*.5));
          col*=(.9+.16*bfHt)*(1.-.63*track.a);
          float bfRough=mix(mix(.96,.88,soilW),.82,rockW);
          bfRough=mix(bfRough,.36,damp*.85);
          bfHt*=mix(.16,.24,rockW)*(1.-smoothstep(28.,160.,length(vViewPosition)));
          if(uDeploy!=0.){
            vec2 zone=abs(vec2(abs(w.x)-148.8,w.y))-vec2(111.6,235.6);
            float d=max(zone.x,zone.y);
            vec3 dye=uDeploy*w.x<0.?vec3(.14,.46,.32):vec3(.5,.16,.087);
            float edge=1.-smoothstep(.32,1.12,abs(d));
            col=mix(col,dye,.073*(1.-smoothstep(-1.,1.,d))+.67*edge);
          }
          diffuseColor.rgb*=col;`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=bfRough;')
        .replace('#include <normal_fragment_maps>',BUMP);
    });
  }
  function bakeMask(){
    const {nx,nz,x:x0,z:z0,w,d}=MASK,dx=w/(nx-1),dz=d/(nz-1),H=new Float32Array(nx*nz);
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++)H[j*nx+i]=heightAt(x0+i*dx,z0+j*dz);
    const M=new Float32Array(nx*nz*4);
    for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
      const k=j*nx+i,x=x0+i*dx,z=z0+j*dz;
      const gx=(H[j*nx+Math.min(nx-1,i+1)]-H[j*nx+Math.max(0,i-1)])/(2*dx);
      const gz=(H[Math.min(nz-1,j+1)*nx+i]-H[Math.max(0,j-1)*nx+i])/(2*dz);
      const slope=Math.hypot(gx,gz);
      let soil=Math.exp(-(x*x)/42000)*Math.exp(-(z*z)/26000)*.14;
      if(kind==='woodland')soil=Math.max(soil,.14);
      let rock=Math.min(1,Math.max(0,(slope-.3)/.34));
      if(kind==='pass')rock=Math.min(1,rock*1.35+Math.max(0,slope-.2)*.6);
      let wet=0;
      if(kind==='riverbank'){
        const dr=Math.abs(x-riverX(z));
        wet=Math.max(0,Math.min(1,(28-dr)/12));
        if(dr<22)soil=Math.max(soil,(22-dr)/12);
      }
      M[k*4]=H[k];M[k*4+1]=Math.min(1,soil);M[k*4+2]=rock;M[k*4+3]=wet;
    }
    return {H,M,dx,dz};
  }
  function litter(spots){
    const {nx,nz,x:x0,z:z0}=MASK,{M,dx,dz}=maskData;
    for(const s of spots){
      const rad=s.r,ri=Math.ceil(rad/dx),rj=Math.ceil(rad/dz),ci=Math.round((s.x-x0)/dx),cj=Math.round((s.z-z0)/dz);
      for(let j=cj-rj;j<=cj+rj;j++)for(let i=ci-ri;i<=ci+ri;i++){
        if(i<0||j<0||i>=nx||j>=nz)continue;
        const ddx=x0+i*dx-s.x,ddz=z0+j*dz-s.z,f=Math.exp(-(ddx*ddx+ddz*ddz)/(rad*rad*.45))*s.a,k=(j*nx+i)*4+1;
        M[k]=Math.min(1,M[k]+f);
      }
    }
  }
  function uploadMask(){
    const {M}=maskData,half=new Uint16Array(M.length);
    for(let i=0;i<M.length;i++)half[i]=T.DataUtils.toHalfFloat(M[i]);
    U.uMask.value?.dispose();
    const t=new T.DataTexture(half,MASK.nx,MASK.nz,T.RGBAFormat,T.HalfFloatType);
    t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.needsUpdate=true;
    U.uMask.value=t;
  }
  function buildTerrain(){
    if(!terrain){
      const geo=new T.PlaneGeometry(MASK.w,MASK.d,MASK.nx-1,MASK.nz-1);geo.rotateX(-Math.PI/2);
      terrain=new T.Mesh(geo,terrainMaterial());terrain.receiveShadow=true;scene.add(terrain);
    }
    const pos=terrain.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setY(i,heightAt(pos.getX(i),pos.getZ(i)));
    pos.needsUpdate=true;terrain.geometry.computeVertexNormals();terrain.geometry.computeBoundingSphere();
  }

  /* ---------- Trample ---------- */
  const trampleCanvas=document.createElement('canvas');trampleCanvas.width=trampleCanvas.height=TR.px;
  const tg=trampleCanvas.getContext('2d');
  const trampleTex=new T.CanvasTexture(trampleCanvas);
  trampleTex.flipY=false;trampleTex.generateMipmaps=false;trampleTex.minFilter=trampleTex.magFilter=T.LinearFilter;
  U.uTrample.value=trampleTex;
  // Red stores compression. The two other channels hold the weighted
  // direction of travel. Separate prints preserve gaps in open formations.
  let recoveredAt=0;
  function clearTrample(){
    tg.globalAlpha=1;tg.fillStyle='#008080';tg.fillRect(0,0,TR.px,TR.px);
    trampleTex.needsUpdate=true;trampleDirty=false;trampleAt=recoveredAt=0;
  }
  clearTrample();
  function stamp(x,z,heading,spots,mounted,melee){
    const k=TR.px/TR.size,fx=Math.cos(heading),fz=Math.sin(heading);
    const w=(mounted?3.4:1.92)*k,h=(mounted?1.46:1.2)*k;
    tg.save();tg.translate((x-TR.min)*k,(z-TR.min)*k);tg.rotate(heading);
    tg.fillStyle='rgb(255,'+Math.round(128+127*fx)+','+Math.round(128+127*fz)+')';
    for(let j=0;j<spots.length;j++){
      const [lx,lz,row]=spots[j];
      tg.globalAlpha=(mounted?.25:.106)*(melee?(row<2?1.44:.28):1);
      tg.fillRect(-lz*k-w/2,lx*k-h/2,w,h);
    }
    tg.restore();trampleDirty=true;
  }
  function recoverGrass(time){
    if(time-recoveredAt>=1){
      tg.save();tg.fillStyle='rgba(0,128,128,.064)';tg.fillRect(0,0,TR.px,TR.px);tg.restore();
      recoveredAt=time;trampleDirty=true;
    }
    if(trampleDirty&&time-trampleAt>.16){trampleTex.needsUpdate=true;trampleDirty=false;trampleAt=time}
  }

  /* ---------- Grass ---------- */
  function tuftGeometry(blades,segs,seed,cells){
    const r=rng(seed),pos=[],nrm=[],bt=[],idx=[];
    for(let b=0;b<blades;b++){
      const a=r()*Math.PI*2,rad=.02+r()*.34,rx=Math.cos(a)*rad,rz=Math.sin(a)*rad;
      const lean=.14+r()*.81,h=.16+r()*(b%6===0?.49:b%3===0?.34:.23),w=.012+r()*.024,lx=-Math.sin(a),lz=Math.cos(a),fx=Math.cos(a),fz=Math.sin(a);
      const start=pos.length/3;
      for(let s=0;s<=segs;s++){
        const t=s/segs,y=t*h,off=lean*t*t*h,cx=rx+fx*off,cz=rz+fz*off;
        if(s<segs){
          const ww=w*(1-t*.8);
          pos.push(cx-lx*ww,y,cz-lz*ww,cx+lx*ww,y,cz+lz*ww);bt.push(t,t);nrm.push(fx,.35,fz,fx,.35,fz);
        }else{pos.push(cx,y,cz);bt.push(1);nrm.push(fx,.35,fz)}
      }
      for(let s=0;s<segs-1;s++){const o=start+s*2;idx.push(o,o+1,o+2,o+1,o+3,o+2)}
      const o=start+(segs-1)*2;idx.push(o,o+1,o+2);
    }
    const g=new T.InstancedBufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(nrm,3));
    g.setAttribute('bt',new T.Float32BufferAttribute(bt,1));
    g.setIndex(idx);
    const cell=new Float32Array(cells*cells*2);
    for(let j=0,k=0;j<cells;j++)for(let i=0;i<cells;i++,k+=2){cell[k]=i-cells/2;cell[k+1]=j-cells/2}
    g.setAttribute('cell',new T.InstancedBufferAttribute(cell,2));
    g.instanceCount=cells*cells;
    return g;
  }
  function grassLayer(cells,size,far,blades,segs,seed){
    const center={value:new T.Vector2()},cellSize={value:size},farU={value:far};
    const m=new T.MeshStandardMaterial({color:0xffffff,roughness:.84,metalness:0,side:T.DoubleSide,envMapIntensity:.5});
    patch(m,'bf-grass',sh=>{
      sh.uniforms.uCenter=center;sh.uniforms.uCell=cellSize;sh.uniforms.uFar=farU;
      sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
          attribute vec2 cell;attribute float bt;uniform vec2 uCenter;uniform float uCell,uFar;
          varying vec3 bfCol;varying float bfT;\n`+COMMON)
        .replace('#include <beginnormal_vertex>',`
          vec2 cw=floor(uCenter/uCell)+cell;
          vec2 warp=(vec2(bfN(cw*.17+1.4),bfN(cw*.15+8.6))-.5)*3.4;
          vec2 base=(cw+vec2(bfH(cw+1.7),bfH(cw+19.19))+warp)*uCell;
          vec4 mk=bfMask(base);
          vec4 track=bfTrack(base);
          float tr=track.r,dry=bfDry(base,mk);
          float dens=(1.-smoothstep(.28,.72,mk.g))*(1.-smoothstep(.12,.4,mk.b))*(1.-smoothstep(.08,.32,mk.a))*(1.-bfRoad(base))*(1.-.32*dry);
          dens*=.7+.3*smoothstep(.06,.62,bfF(base*.016+11.))*(.82+.18*bfN(base*.05+3.));
          float keep=step(bfH(cw+7.7),dens);
          float fade=1.-smoothstep(uFar*.58,uFar,distance(vec3(base.x,mk.r,base.y),cameraPosition));
          float clump=.78+.48*bfN(base*.117+6.4);
          float hgt=(.54+.61*bfH(cw+3.1))*(.64+.53*bfN(base*.034))*clump*keep*fade*(1.-.14*dry);
          float yaw=bfH(cw+11.3)*6.2832,cy=cos(yaw),sy=sin(yaw);
          mat2 rot=mat2(cy,sy,-sy,cy);
          vec3 gp=position*hgt;gp.xz=rot*gp.xz*(.91+.32*bfH(cw+8.4));
          vec3 objectNormal=normal;objectNormal.xz=rot*objectNormal.xz;
          float ph=uTime*1.7+base.x*.11+base.y*.07;
          float gust=bfN(base*.018+vec2(uTime*.11,uTime*.04));
          vec2 wind=vec2(.8,.45)*(.25+.85*gust)*(.55+.45*sin(ph));
          vec2 travel=(track.gb-vec2(.502))*2.;
          vec2 bend=wind*.56*(1.-.81*tr)+travel*(.64+.33*bfH(cw+14.));
          gp.xz+=bend*bt*gp.y;
          gp.y*=1.-(.38+.17*bt)*tr-.12*length(wind)*bt-.26*track.a;
          // Anchor each root to the sampled slope, even on a muddy bank.
          float root=bfMask(base+gp.xz).r;
          vec3 bfPos=vec3(base.x,root-.014,base.y)+gp;
          objectNormal=normalize(mix(objectNormal,vec3(wind.x*.4,1.,wind.y*.4),.55));
          vec3 g=bfGrass(textureLod(uMeadow,base*.11,2.8).rgb,base);
          g=mix(g,g*vec3(1.16,1.05,.68)+vec3(.03,.018,0.),dry*.52+bfH(cw+2.2)*.18);
          g=mix(g,g*vec3(.78,.88,.64),bfH(cw+4.8)*.2);
          g=mix(g,g*vec3(1.08,.98,.62),smoothstep(.55,.86,bfF(base*.015+2.2))*.32);
          g=mix(g,vec3(.18,.142,.077),tr*.43);
          vec3 col=g*mix(.39,1.27,bt)*(.78+.38*bfH(cw+5.5));
          col=mix(col,col*vec3(1.14,1.04,.7),smoothstep(.62,1.,bt)*bfH(cw+6.1)*.35);
          float fl=bfH(cw+31.7);
          if(fl<.024&&bt>.84&&position.y>.45)col=vec3(.53,.38,.14);
          bfCol=col*(1.-.61*track.a);bfT=bt;`)
        .replace('#include <begin_vertex>','vec3 transformed=bfPos;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bfCol;varying float bfT;uniform vec3 uSunView,uSunColor;')
        .replace('#include <color_fragment>','diffuseColor.rgb*=bfCol;')
        .replace('#include <normal_fragment_begin>',KEEP_NORMAL)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=bfCol*uSunColor*.4*bfT*pow(max(0.,dot(-normalize(vViewPosition),uSunView)),3.);');
    });
    const mesh=new T.Mesh(tuftGeometry(blades,segs,seed,cells),m);
    mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.userData.center=center;
    return mesh;
  }
  const grassNear=grassLayer(148,.36,31,17,3,71),grassFar=grassLayer(154,.98,86,11,2,93);
  groups.grass.add(grassNear,grassFar);

  /* ---------- Trees ---------- */
  const WIND=`
    attribute float flut;
    void bfWind(inout vec3 p,vec3 n){
      #ifdef USE_INSTANCING
        vec3 ip=vec3(instanceMatrix[3]);
        vec3 wd=normalize(transpose(mat3(instanceMatrix))*vec3(.8,0.,.6));
      #else
        vec3 ip=vec3(0.);vec3 wd=vec3(.8,0.,.6);
      #endif
      float ph=uTime*1.05+ip.x*.043+ip.z*.051;
      float gust=.55+.45*sin(uTime*.31+ip.x*.009+ip.z*.006);
      float s=max(0.,p.y)/12.;s*=s;
      p.xz+=wd.xz*s*gust*(.3+.2*sin(ph)+.08*sin(ph*2.7));
      p+=n*flut*.07*gust*sin(uTime*4.3+p.x*2.1+p.y*1.7+p.z*1.3);
    }`;
  function windMaterial(m,key,leaf){
    patch(m,key,sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;\n'+WIND)
        .replace('#include <begin_vertex>','vec3 transformed=position;bfWind(transformed,objectNormal);');
      if(leaf)sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 uSunView,uSunColor;')
        .replace('#include <alphatest_fragment>','float bfCut=mix(.31,.17,smoothstep(18.,150.,length(vViewPosition)));if(diffuseColor.a<bfCut)discard;diffuseColor.a=smoothstep(bfCut-.06,bfCut+.23,diffuseColor.a);diffuseColor.rgb=diffuseColor.rgb*vec3(1.22,1.06,1.25)+vec3(.012,.018,.011);')
        .replace('#include <normal_fragment_begin>',KEEP_NORMAL)
        .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*(vec3(.14,.14,.17)+uSunColor*.72*pow(max(0.,dot(-normalize(vViewPosition),uSunView)),2.2));');
    });
    const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.map||null,alphaTest:leaf?.22:0,side:m.side});
    patch(d,key+'-depth',sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;\n'+WIND)
        .replace('#include <begin_vertex>','vec3 transformed=position;bfWind(transformed,normal);');
      sh.fragmentShader=sh.fragmentShader.replace('#include <alphatest_fragment>','if(diffuseColor.a<.22)discard;');
    });
    return {m,d};
  }
  const barkMat=windMaterial(new T.MeshStandardMaterial({map:bark.map,normalMap:bark.normal,roughness:.94,metalness:0,vertexColors:true,envMapIntensity:.6}),'bf-bark',false);
  const leafMats={
    pine:windMaterial(new T.MeshStandardMaterial({map:pineSpray,side:T.DoubleSide,roughness:.8,metalness:0,vertexColors:true,envMapIntensity:.55,alphaTest:.27,alphaToCoverage:true}),'bf-pine',true),
    broad:windMaterial(new T.MeshStandardMaterial({map:leafSpray,side:T.DoubleSide,roughness:.78,metalness:0,vertexColors:true,envMapIntensity:.55,alphaTest:.27,alphaToCoverage:true}),'bf-broad',true)
  };

  function randomDir(r){const u=r()*2-1,a=r()*Math.PI*2,s=Math.sqrt(1-u*u);return v3(Math.cos(a)*s,u,Math.sin(a)*s)}
  function pineTree(seed){
    const r=rng(seed),B=new Builder(['flut']),L=new Builder(['flut']);
    const H=11+5*r(),ph=6.28*r(),lean=H*(.018+.055*r());
    const axis=t=>v3(Math.cos(ph)*lean*t*t+.13*Math.sin(t*6)*t,H*t,Math.sin(ph)*lean*t*t);
    const pts=[v3(0,-.5,0)],radii=[.51],wood={color:[.84,.71,.59]};
    for(let j=0;j<=12;j++){
      const t=j/12;pts.push(axis(t));radii.push(.014+.31*Math.pow(1-t,.87)+(j===0?.13:0));
    }
    B.add(tube(pts,radii,8,.39),wood);
    for(let j=0;j<5;j++){
      const a=1.256*j+r();
      B.add(seg([0,.54,0],[Math.cos(a)*1.28,-.18,Math.sin(a)*1.28],.16,.04,5),wood);
    }
    const skirt=.16+r()*.16,width=.26+.11*r(),count=72+Math.floor(r()*16);
    // Irregular spiral of branches. Each bough first droops, then rises
    // towards a fan of outer shoots. Upper branches increasingly point up.
    for(let i=0;i<count;i++){
      const u=i/count,t=skirt+(.99-skirt)*u,a=ph+2.4*i+(r()-.5)*.84;
      const len=(.43+width*H*Math.pow(1-u,.76))*(.64+r()*.43);
      const base=axis(t),dir=v3(Math.cos(a),0,Math.sin(a)),side=v3(-dir.z,0,dir.x);
      const tip=base.clone().addScaledVector(dir,len);
      tip.y+=len*(-.24+.53*u+(r()-.5)*.32)+.23*u;
      const knee=base.clone().lerp(tip,.56);knee.y-=len*.105;
      if(i<count*.79)B.add(tube([base,knee,tip],[.022+.012*len,.031,.006],4,.5),wood);
      const bend=base.clone().lerp(knee,.68);bend.y-=.55;
      const light=.58+.36*u+r()*.28;
      const fan=(root,vector,radius,roll,k)=>{
        const center=root.clone().addScaledVector(vector,.46);
        const cross=side.clone().multiplyScalar(Math.cos(roll)).addScaledVector(v3(0,1,0),Math.sin(roll));
        const v=light*k;
        L.card(center,vector.clone().multiplyScalar(.64),cross.multiplyScalar(radius),{
          rect:sprayRect(r()*4|0),color:[v*.91,v,v*.92],bend,amount:.78,values:{flut:.68}});
      };
      const scale=Math.min(1.52,.47+len*.33);
      for(let j=0;j<3;j++){
        const f=.12+j*.27,rise=.03+u*.27+r()*.19;
        const root=base.clone().lerp(tip,f);root.y-=Math.sin(f*Math.PI)*len*.105;
        const reach=scale*(1.14-.12*j);
        for(const sign of [-1,1]){
          const v=dir.clone().multiplyScalar(reach*.88).addScaledVector(side,sign*reach*(.38+r()*.52));
          v.y=(tip.y-base.y)*.36+rise*scale+(r()-.5)*.48;
          fan(root,v,reach*(.68+r()*.31),sign*(.22+r()*.7),.74+.1*j);
        }
        const shoot=dir.clone().multiplyScalar(reach);shoot.y=(tip.y-base.y)*.38+rise+.28;
        fan(root,shoot,reach*.86,1.13+r()*.84,.95+.12*r());
      }
    }
    for(let i=0;i<8;i++){
      const a=i*2.4,t=.87+i*.015,p=axis(t),d=v3(Math.cos(a),0,Math.sin(a));
      const U=d.clone().multiplyScalar(.27).add(v3(0,.62,0));
      L.card(p.clone().addScaledVector(U,.46),U,d.multiplyScalar(.54),{rect:sprayRect(i%4),bend:p,values:{flut:.86}});
    }
    return {bark:B.build(),leaf:L.build(),leafKind:'pine'};
  }
  function broadTree(seed,willow){
    const r=rng(seed),B=new Builder(['flut']),L=new Builder(['flut']);
    const h0=2.3+r()*1.4,H=willow?8+r()*2:8.5+r()*4,ph=r()*6;
    const pts=[v3(0,-.5,0)],rad=[.7];
    for(let i=0;i<=6;i++){const t=i/6;pts.push(v3(Math.sin(t*2.2+ph)*.34*t,t*h0,Math.cos(t*2.8+ph)*.3*t));rad.push(.5-.12*t+(t<.16?.22*(1-t/.16):0))}
    B.add(tube(pts,rad,9,.42),{rect:FULL,color:[.72,.68,.64]});
    for(let k=0;k<5;k++){const a=k*1.26+r();B.add(seg([0,.55,0],[Math.cos(a)*1.45,-.2,Math.sin(a)*1.45],.2,.055,5),{rect:FULL,color:[.6,.56,.52]})}
    const top=pts[pts.length-1],tips=[],limbs=5+Math.floor(r()*2);
    for(let i=0;i<limbs;i++){
      const a=i/limbs*Math.PI*2+r()*.9,e=.28+r()*.48,dir=v3(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e));
      const len=(H-h0)*(.68+r()*.46);
      const p1=top.clone().addScaledVector(dir,len*.32).add(v3((r()-.5)*.5,0,(r()-.5)*.5));
      const p2=top.clone().addScaledVector(dir,len*.68).add(v3((r()-.5)*.35,.22+r()*.2,(r()-.5)*.35));
      const p3=top.clone().addScaledVector(dir,len).add(v3((r()-.5)*.4,willow?-.35:.28+r()*.4,(r()-.5)*.4));
      B.add(tube([top,p1,p2,p3],[.2,.14,.09,.045],5,.42),{rect:FULL,color:[.7,.66,.62]});
      tips.push(p3);if(r()<.7)tips.push(p2);
      for(let s=0;s<3;s++){
        const from=s===2?p2:s?p2:p1,a2=a+(s-1)*(.55+r()*.35)+(r()-.5)*.3,e2=e*.62+.16+r()*.18;
        const d2=v3(Math.cos(a2)*Math.cos(e2),Math.sin(e2),Math.sin(a2)*Math.cos(e2)),l2=len*(.28+r()*.24);
        const end=from.clone().addScaledVector(d2,l2);
        B.add(tube([from,from.clone().addScaledVector(d2,l2*.5),end],[.07,.045,.02],4,.42),{rect:FULL,color:[.7,.66,.62]});
        tips.push(end);
      }
    }
    const crown=tips.reduce((s,p)=>s.add(p),v3(0,0,0)).multiplyScalar(1/tips.length);
    const lobes=[];
    for(const tip of tips){
      lobes.push(tip);
      if(!willow&&r()<.7)lobes.push(tip.clone().add(v3((r()-.5)*1.9,(r()-.4)*1.3,(r()-.5)*1.9)));
    }
    for(const tip of lobes){
      const rc=willow?1.15+r()*.7:1.15+r()*.62,cards=willow?10:14+Math.floor(r()*5);
      for(let k=0;k<cards;k++){
        const dir=randomDir(r),reach=rc*(.22+.86*r());
        const c=tip.clone().add(v3(dir.x*reach*(willow?.8:1.16),dir.y*reach*(willow?.48:.82)+(r()-.5)*rc*.46,dir.z*reach*(willow?.8:1.16)));
        let Uv,Vv;const s=willow?.58+r()*.36:.68+r()*.36;
        if(willow){
          const a=r()*Math.PI*2;Uv=v3(Math.cos(a),0,Math.sin(a)).multiplyScalar(s*.85);Vv=v3((r()-.5)*.25,1,(r()-.5)*.25).normalize().multiplyScalar(s*1.6);c.y-=.95;
        }else{
          const a=r()*Math.PI*2,tilt=(r()-.5)*.85;
          Uv=v3(Math.cos(a),tilt,Math.sin(a)).normalize().multiplyScalar(s*(.92+r()*.3));
          Vv=v3(-Math.sin(a)*(.22+r()*.4),1,Math.cos(a)*(.22+r()*.4)).normalize().multiplyScalar(s*(.7+r()*.28));
        }
        const out=Math.min(1,c.distanceTo(crown)/5.6),lift=Math.max(0,Math.min(1,(c.y-crown.y+3.6)/7.2));
        const shade=(.68+.16*out+.2*lift)*(.9+r()*.12);
        const tint=willow?[shade*1.04,shade*1.02,shade*.72]:[shade*1.44,shade*1.08,shade*.94];
        L.card(c,Uv,Vv,{rect:sprayRect(Math.floor(r()*4)),color:tint,bend:crown,amount:.76,values:{flut:1}});
      }
    }
    if(!willow)for(let k=0;k<10;k++){
      const a=r()*Math.PI*2,rad=1.1+r()*2.2,c=crown.clone().add(v3(Math.cos(a)*rad,(r()-.35)*1.4,Math.sin(a)*rad));
      const s=.85+r()*.4,Uv=v3(Math.cos(a+1.2), (r()-.5)*.3, Math.sin(a+1.2)).normalize().multiplyScalar(s);
      const Vv=v3(-Math.sin(a)*.2,1,Math.cos(a)*.2).normalize().multiplyScalar(s*.9);
      const shade=.7+.16*r();
      L.card(c,Uv,Vv,{rect:sprayRect(Math.floor(r()*4)),color:[shade*.86,shade*1.04,shade*.68],bend:crown,amount:.48,values:{flut:1}});
    }
    return {bark:B.build(),leaf:L.build(),leafKind:'broad'};
  }
  function shrub(seed){
    const r=rng(seed),B=new Builder(['flut']),L=new Builder(['flut']),center=v3(0,.35,0);
    for(let k=0;k<3;k++){const a=r()*Math.PI*2;B.add(seg([0,-.1,0],[Math.cos(a)*.5,.9,Math.sin(a)*.5],.04,.015,4),{rect:FULL,color:[.6,.55,.5]})}
    const clumps=3+Math.floor(r()*3);
    for(let i=0;i<clumps;i++){
      const a=r()*Math.PI*2,cc=v3(Math.cos(a)*r()*.9,.45+r()*.6,Math.sin(a)*r()*.9),rc=.55+r()*.45;
      for(let k=0;k<7;k++){
        const c=cc.clone().addScaledVector(randomDir(r),rc*.5),s=.68+r()*.34;
        const Uv=randomDir(r).multiplyScalar(s),n=randomDir(r),un=Uv.clone().normalize();
        const Vv=n.sub(un.multiplyScalar(n.dot(un))).normalize().multiplyScalar(s);
        const shade=(.58+.42*Math.min(1,c.y/1.4))*(.88+r()*.16);
        L.card(c,Uv,Vv,{rect:sprayRect(Math.floor(r()*4)),color:[shade*.88,shade*.98,shade*.72],bend:center,amount:.66,values:{flut:.6}});
      }
    }
    return {bark:B.build(),leaf:L.build(),leafKind:'broad'};
  }
  const species={
    pine:[1,2,3,4].map(i=>pineTree(i*131)),
    broad:[1,2,3,4].map(i=>broadTree(i*173,false)),
    willow:[1,2].map(i=>broadTree(i*211,true)),
    shrub:[1,2,3].map(i=>shrub(i*97))
  };

  function placeTrees(){
    groups.trees.traverse(o=>{if(o.isInstancedMesh)o.dispose()});groups.trees.clear();
    const r=rng(kind.length*7919+kind.charCodeAt(0)),spots=[];
    const cfg={plain:{groves:14,per:14,singles:70,pine:.4},woodland:{groves:28,per:20,singles:140,pine:.5},
      pass:{groves:12,per:10,singles:70,pine:.8},riverbank:{groves:16,per:13,singles:80,pine:.25}}[kind]||{groves:14,per:14,singles:70,pine:.4};
    const blocked=(x,z)=>{
      if(Math.abs(x)>470||Math.abs(z)>395)return true;
      if(kind==='woodland'){if(Math.abs(z)<48&&Math.abs(x)<160)return true}
      else if(Math.abs(z)<108&&Math.abs(x)<235)return true;
      if(kind==='riverbank'&&Math.abs(x-riverX(z))<24)return true;
      return false;
    };
    const add=(x,z,type)=>{if(!blocked(x,z))spots.push({x,z,type,s:.62+r()*.72,rot:r()*Math.PI*2,v:r()})};
    const pick=()=>r()<cfg.pine?'pine':'broad';
    for(let g=0;g<cfg.groves;g++){
      const cx=(r()*2-1)*440,cz=(r()*2-1)*370,spread=14+r()*30,type=r()<cfg.pine?'pine':'broad';
      for(let i=0;i<cfg.per;i++){
        const a=r()*Math.PI*2,d=spread*Math.sqrt(-2*Math.log(Math.max(1e-4,r())))*.5;
        add(cx+Math.cos(a)*d,cz+Math.sin(a)*d,r()<.8?type:pick());
      }
      for(let i=0;i<cfg.per*.18;i++){
        const a=r()*Math.PI*2,d=spread*Math.sqrt(r())*.7;
        if(!blocked(cx+Math.cos(a)*d,cz+Math.sin(a)*d))spots.push({x:cx+Math.cos(a)*d,z:cz+Math.sin(a)*d,type:r()<.55?'pine':'broad',s:.48+r()*.28,rot:r()*Math.PI*2,v:r()});
      }
      for(let i=0;i<cfg.per*.8;i++){const a=r()*Math.PI*2,d=spread*(.8+r()*.6);add(cx+Math.cos(a)*d,cz+Math.sin(a)*d,'shrub')}
    }
    for(let i=0;i<cfg.singles;i++)add((r()*2-1)*450,(r()*2-1)*380,pick());
    for(let i=0;i<cfg.singles*1.5;i++)add((r()*2-1)*450,(r()*2-1)*380,'shrub');
    if(kind==='riverbank')for(let i=0;i<46;i++){
      const z=(r()*2-1)*390,x=riverX(z)+(r()<.5?-1:1)*(26+r()*14);if(!blocked(x,z))spots.push({x,z,type:'willow',s:.85+r()*.3,rot:r()*Math.PI*2,v:r()});
    }
    if(kind==='woodland')for(let i=0;i<90;i++){
      const x=(r()*2-1)*230,z=(r()*2-1)*105;
      if(Math.abs(z)>48||Math.abs(x)>160)spots.push({x,z,type:r()<.5?'pine':'broad',s:.8+r()*.4,rot:r()*Math.PI*2,v:r()});
    }
    for(let i=spots.length-1;i>=0;i--){
      const {x,z}=spots[i];
      if(Math.abs(Math.abs(x)-349)<37&&Math.abs(z-roadZ(x))<77)spots.splice(i,1);
    }
    mapTrees=spots.filter(s=>s.type!=='shrub');
    litter(mapTrees.map(s=>({x:s.x,z:s.z,r:9.5*s.s,a:.2})));
    const dummy=new T.Object3D(),color=new T.Color();
    for(const [type,variants] of Object.entries(species)){
      variants.forEach((sp,vi)=>{
        const list=spots.filter(s=>s.type===type&&Math.floor(s.v*variants.length)===vi);
        if(!list.length)return;
        const trunk=new T.InstancedMesh(sp.bark,barkMat.m,list.length);
        const leaf=new T.InstancedMesh(sp.leaf,leafMats[sp.leafKind].m,list.length);
        list.forEach((s,i)=>{
          dummy.position.set(s.x,heightAt(s.x,s.z)-.05,s.z);dummy.rotation.set(0,s.rot,0);dummy.scale.setScalar(s.s);dummy.updateMatrix();
          trunk.setMatrixAt(i,dummy.matrix);
          const h=(s.v*7.3)%1;
          const light=.78+.42*((s.v*13.1)%1);
          color.setRGB(light*(.86+h*.58),light,light*(1.2-h*.46));
          leaf.setColorAt(i,color);
        });
        leaf.instanceMatrix=trunk.instanceMatrix;
        trunk.castShadow=leaf.castShadow=true;trunk.receiveShadow=true;leaf.receiveShadow=false;
        trunk.customDepthMaterial=barkMat.d;leaf.customDepthMaterial=leafMats[sp.leafKind].d;
        groups.trees.add(trunk,leaf);
      });
    }
  }

  /* ---------- Rocks ---------- */
  function weld(geo){
    const g=geo.index?geo.toNonIndexed():geo,p=g.attributes.position,map=new Map(),pos=[],idx=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),key=Math.round(x*1e4)+','+Math.round(y*1e4)+','+Math.round(z*1e4);
      let k=map.get(key);if(k===undefined){k=pos.length/3;pos.push(x,y,z);map.set(key,k)}idx.push(k);
    }
    const out=new T.BufferGeometry();out.setAttribute('position',new T.Float32BufferAttribute(pos,3));out.setIndex(idx);
    geo.dispose();return out;
  }
  /* A boulder: a sphere cut by random fracture planes, then roughened. */
  function boulder(seed,detail){
    const r=rng(seed),g=weld(new T.IcosahedronGeometry(1,detail)),p=g.attributes.position,v=v3(0,0,0);
    const cuts=[];for(let i=0;i<7+Math.floor(r()*4);i++)cuts.push({n:randomDir(r),d:.55+r()*.35});
    cuts.push({n:v3(0,-1,0),d:.35+r()*.2});
    const sx=.8+r()*.6,sy=.55+r()*.35,sz=.7+r()*.5;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i);
      const n=Math.sin(v.x*5.1+seed)*Math.sin(v.y*4.3)*Math.sin(v.z*4.7+seed*.3);
      v.multiplyScalar(1+.08*n+.04*Math.sin(v.x*13+v.z*11));
      for(const c of cuts){const k=v.dot(c.n)-c.d;if(k>0)v.addScaledVector(c.n,-k*.92)}
      v.y+=Math.round(v.y*5)/5*.04;
      p.setXYZ(i,v.x*sx,v.y*sy,v.z*sz);
    }
    g.computeVertexNormals();g.computeBoundingSphere();return g;
  }
  const rockMat=(()=>{
    const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0,envMapIntensity:.6});
    return patch(m,'bf-rock',sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+WORLD_V);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;uniform sampler2D uRock,uRock2;\n'+COMMON)
        .replace('#include <map_fragment>',`
          vec3 n=normalize(bfWN);
          vec3 bw=pow(abs(n),vec3(4.));bw/=bw.x+bw.y+bw.z;
          vec3 r1=texture2D(uRock,bfW.zy*.21).rgb*bw.x+texture2D(uRock,bfW.xz*.21).rgb*bw.y+texture2D(uRock,bfW.xy*.21).rgb*bw.z;
          vec3 r2=texture2D(uRock2,bfW.zy*.08).rgb*bw.x+texture2D(uRock2,bfW.xz*.08).rgb*bw.y+texture2D(uRock2,bfW.xy*.08).rgb*bw.z;
          vec3 rock=r1*mix(1.,dot(r2,vec3(.33))*1.7,.4)*vec3(.92,.9,.86);
          float bfHt=dot(rock,vec3(.33));
          vec4 mk=bfMask(bfW.xz);
          float moss=smoothstep(.5,.85,n.y+(bfN(bfW.xz*1.7)-.5)*.5)*.85;
          vec3 col=mix(rock,bfGrass(texture2D(uMeadow,bfW.xz*.4).rgb,bfW.xz)*.6,moss);
          col=mix(col,col*.5+vec3(.05,.04,.03),smoothstep(.7,0.,bfW.y-mk.r));
          col*=mix(1.,.6,uWet*.6);
          float bfRough=mix(mix(.86,.95,moss),.34,uWet*.7*(1.-moss));
          bfHt*=.06*(1.-smoothstep(20.,100.,length(vViewPosition)));
          diffuseColor.rgb*=col;`)
        .replace('#include <roughnessmap_fragment>','float roughnessFactor=bfRough;')
        .replace('#include <normal_fragment_maps>',BUMP);
    });
  })();
  const boulders=[1,2,3,4,5,6].map(i=>boulder(i*977,7)),pebbleGeo=boulder(4242,1);
  function placeRocks(){
    groups.rocks.traverse(o=>{if(o.isInstancedMesh)o.dispose()});groups.rocks.clear();
    const r=rng(kind.length*104729+3),list=[];
    const clusters=kind==='pass'?34:kind==='riverbank'?16:12;
    for(let c=0;c<clusters;c++){
      const cx=(r()*2-1)*420,cz=(r()*2-1)*360;
      if(Math.abs(cz)<95&&Math.abs(cx)<220&&r()<.8)continue;
      if(kind==='riverbank'&&Math.abs(cx-riverX(cz))<20)continue;
      const n=2+Math.floor(r()*5),big=1.4+r()*(kind==='pass'?3.6:2.4);
      for(let i=0;i<n;i++){
        const a=r()*Math.PI*2,d=i?big*(1+r()*2):0;
        list.push({x:cx+Math.cos(a)*d,z:cz+Math.sin(a)*d,s:i?big*(.25+r()*.45):big});
      }
    }
    for(let i=0;i<40;i++){const x=(r()*2-1)*300,z=(r()*2-1)*260;list.push({x,z,s:.3+r()*.7})}
    if(kind==='riverbank')for(let i=0;i<90;i++){
      const z=(r()*2-1)*390,x=riverX(z)+(r()<.5?-1:1)*(14+r()*9);list.push({x,z,s:.25+r()*.9});
    }
    const dummy=new T.Object3D();
    boulders.forEach((geo,vi)=>{
      const mine=list.filter((_,i)=>i%boulders.length===vi);
      if(!mine.length)return;
      const mesh=new T.InstancedMesh(geo,rockMat,mine.length);
      mine.forEach((s,i)=>{
        dummy.position.set(s.x,heightAt(s.x,s.z)+s.s*.12,s.z);
        dummy.rotation.set((r()-.5)*.3,r()*Math.PI*2,(r()-.5)*.3);dummy.scale.setScalar(s.s);dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix);
      });
      mesh.castShadow=mesh.receiveShadow=true;groups.rocks.add(mesh);
    });
    const pebbles=new T.InstancedMesh(pebbleGeo,rockMat,2600);
    for(let i=0;i<pebbles.count;i++){
      let x,z;
      if(i<1200){const a=r()*Math.PI*2,d=r()*280;x=Math.cos(a)*d*1.1;z=Math.sin(a)*d*.9}
      else if(i<2000){x=(r()*2-1)*320;const zc=7*Math.sin(x*.011+.6)+3*Math.sin(x*.031+1.7);z=zc+(r()-.5)*11}
      else{const s=list[Math.floor(r()*list.length)];const a=r()*Math.PI*2,d=s.s*(1+r()*2.5);x=s.x+Math.cos(a)*d;z=s.z+Math.sin(a)*d}
      const s=.06+Math.pow(r(),3)*.32;
      dummy.position.set(x,heightAt(x,z)+s*.15,z);dummy.rotation.set(r()*3,r()*6,r()*3);dummy.scale.set(s,s*.7,s*.9);dummy.updateMatrix();
      pebbles.setMatrixAt(i,dummy.matrix);
    }
    pebbles.receiveShadow=true;groups.rocks.add(pebbles);
  }

  // The camps sit outside the playable rectangle. The gate, sentry
  // platforms and stockade follow the same road as the ground shader.
  const roadZ=x=>7*Math.sin(x*.011+.6)+3*Math.sin(x*.031+1.7);
  const campMaterials=[
    new T.MeshStandardMaterial({map:asset('rough_wood'),vertexColors:true,roughness:.89}),
    new T.MeshStandardMaterial({map:asset('roof'),vertexColors:true,roughness:.79,side:T.DoubleSide}),
    new T.MeshStandardMaterial({vertexColors:true,roughness:1,side:T.DoubleSide})
  ];
  function buildCamps(){
    groups.camps.children.forEach(o=>o.geometry.dispose());groups.camps.clear();
    const r=rng(731),marks=[];
    for(const side of [-1,1]){
      const x=side*322,z=roadZ(x),base=heightAt(x,z);
      const wood=new Builder(),tile=new Builder(),cloth=new Builder();
      const plank=(x,y,z,w,h,d,color=[.78,.62,.48])=>wood.add(new T.BoxGeometry(w,h,d),{m:K.xf(x,y,z),color});
      const beam=(a,b,w)=>wood.add(seg(a,b,w,w,6),{color:[.79,.59,.43]});
      function roof(x,y,z,w,d,lift){
        // Four curved tile slopes meet on a short central ridge. Raise
        // their corners together so diagonal seams stay closed.
        for(let i=0;i<4;i++){
          const g=new T.PlaneGeometry(1,1,14,5),p=g.attributes.position,uv=g.attributes.uv;
          for(let j=0;j<p.count;j++){
            const t=uv.getY(j),s=uv.getX(j)*2-1;
            const a=i%2?w:d,b=i%2?d:w;
            const h=lift*(t*.46+t*t*.54)+.41*(1-t)**2*s**4;
            p.setXYZ(j,s*(a-t*w),h,b-t*w);
            uv.setXY(j,uv.getX(j)*a*.52,t);
          }
          g.computeVertexNormals();
          tile.add(g,{m:K.xf(x,y,z,0,i*Math.PI/2),color:[.69,.75,.78]});
        }
        beam([x,y+lift,z-d+w-.52],[x,y+lift,z+d-w+.52],.15);
        for(const sign of [-1,1])beam([x,y+lift,z+sign*(d-w+.37)],[x,y+lift+.64,z+sign*(d-w+.79)],.12);
      }
      function watch(cx,cz){
        const y=heightAt(cx,cz);
        for(const sign of [-1,1]){
          for(const t of [-1,1]){
            const a=cx+sign*1.86,b=cz+t*1.86;
            beam([a,heightAt(a,b)-.4,b],[a,y+10.7,b],.22);
            beam([a,y+.4,b],[a,y+6.9,2*cz-b],.127);
            beam([a,y+.4,b],[2*cx-a,y+6.9,b],.127);
          }
          for(const h of [3.45,6.95,8.53,10.4]){
            plank(cx+sign*2.07,y+h,cz,.21,.22,4.83);
            plank(cx,y+h,cz+sign*2.07,4.83,.22,.21);
          }
        }
        plank(cx,y+7.26,cz,5.56,.35,5.56);
        plank(cx,y+7.84,cz,4.77,.96,4.77);
        plank(cx,y+10.66,cz,5.47,.37,5.47);
        roof(cx,y+10.86,cz,3.82,4.21,2.31);
      }
      for(const sign of [-1,1]){
        watch(x,z+sign*10.6);
        watch(x+side*3,z+sign*66);
        for(const t of [-1,1])beam([x+t*1.38,base-1,z+sign*4.4],[x+t*1.38,base+6.32,z+sign*4.4],.31);
        for(let k=0;k<=96;k++){
          const cz=z+sign*(4.75+k*.64),cx=x+side*3*k/96,y=heightAt(cx,cz),h=2.45+r()*.61;
          const tint=.75+.41*r();
          wood.add(seg([cx,y-.57,cz],[cx,y+h,cz],.38,.315,6),{color:[tint,tint*.87,tint*.7]});
          wood.add(seg([cx,y+h,cz],[cx,y+h+.55,cz],.316,.01,6),{color:[1.28,1.07,.91]});
          if(k%6===0)marks.push({x:cx,z:cz,r:5,a:.51});
        }
        for(let j=0;j<4;j++)for(let i=0;i<6;i++){
          const a=x+side*(14+j*11)+r(),b=z+sign*(11+i*9)+r(),y=heightAt(a,b);
          const tint=.7+.3*r(),fabric=[tint*.57,tint*.465,tint*.306];
          cloth.add(new T.BoxGeometry(6,2.7,5.6),{m:K.xf(a,y+.23,b),color:fabric});
          const canopy=new T.CylinderGeometry(.46,4.96,2.8,4).rotateY(Math.PI/4);
          cloth.add(canopy,{m:K.xf(a,y+2.91,b),color:fabric});
          cloth.add(new T.BoxGeometry(.19,1.98,1.58),{m:K.xf(a-side*3,y+.56,b),color:[.049,.033,.02]});
          beam([a,y+4.28,b],[a,y+4.89,b],.095);
          marks.push({x:a,z:b,r:7.4,a:.68});
        }
      }
      plank(x,base+5.7,z,3.64,1.03,11.54);roof(x,base+6.14,z,2.64,6.24,1.68);
      [wood,tile,cloth].forEach((builder,i)=>{
        const mesh=new T.Mesh(builder.build(),campMaterials[i]);
        mesh.castShadow=mesh.receiveShadow=true;
        groups.camps.add(mesh);
      });
    }
    litter(marks);
  }

  /* ---------- Mountains ---------- */
  function vnoise(x,y){
    const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
    const h=(i,j)=>{const n=Math.sin(i*127.1+j*311.7)*43758.5453;return n-Math.floor(n)};
    const u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
    return (h(xi,yi)*(1-u)+h(xi+1,yi)*u)*(1-v)+(h(xi,yi+1)*(1-u)+h(xi+1,yi+1)*u)*v;
  }
  function ridged(x,y){
    let s=0,a=.5,f=1,w=1;
    for(let i=0;i<6;i++){let n=1-Math.abs(vnoise(x*f,y*f)*2-1);n*=n*w;w=Math.min(1,n*2.2);s+=n*a;f*=2.05;a*=.5}
    return s;
  }
  const hillMat=(()=>{
    const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:0,envMapIntensity:.5});
    return patch(m,'bf-hill',sh=>{
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\n'+WORLD_V);
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec3 bfWN;uniform sampler2D uRock;\n'+COMMON)
        .replace('#include <map_fragment>',`
          vec2 w=bfW.xz;vec3 n=normalize(bfWN);float slope=1.-n.y;
          vec3 bw=pow(abs(n),vec3(4.));bw/=bw.x+bw.y+bw.z;
          vec3 rock=(texture2D(uRock,bfW.zy*.012).rgb*bw.x+texture2D(uRock,w*.012).rgb*bw.y+texture2D(uRock,bfW.xy*.012).rgb*bw.z);
          rock*=.75+.5*(texture2D(uRock,bfW.zy*.05).r*bw.x+texture2D(uRock,w*.05).r*bw.y+texture2D(uRock,bfW.xy*.05).r*bw.z);
          vec3 grass=bfGrass(texture2D(uMeadow,w*.02).rgb,w)*.86;
          float forest=smoothstep(.48,.68,bfF(w*.011)+.22*(1.-slope))*(1.-smoothstep(.26,.7,slope));
          vec3 trees=vec3(.051,.089,.061)*(.73+.49*bfN(w*.53))+vec3(.027,.039,.014)*bfF(w*.09);
          vec3 col=mix(grass,trees,forest*.92);
          col=mix(col,rock*vec3(.9,.86,.8),smoothstep(.12,.4,slope+(bfN(w*.04)-.5)*.34));
          col*=.56+.58*clamp(n.y*.72+n.x*.3-n.z*.2,0.,1.);
          col=mix(col,col*vec3(.78,.84,.8),.12);
          float bfHt=dot(col,vec3(.33))*.8*(1.-smoothstep(500.,800.,length(vViewPosition)));
          float mist=(1.-smoothstep(8.,95.,bfW.y+bfF(w*.008)*24.));
          col=mix(col,vec3(.23,.287,.313),.16+mist*.36);
          diffuseColor.rgb*=col;`)
        .replace('#include <normal_fragment_maps>',BUMP);
    });
  })();
  function hillRing(r0,r1,segs,rings,peak,freq,base){
    const pos=[],idx=[];
    for(let j=0;j<=rings;j++){
      const t=j/rings,rad=r0+(r1-r0)*t;
      for(let s=0;s<=segs;s++){
        const a=s/segs*Math.PI*2,x=Math.cos(a)*rad,z=Math.sin(a)*rad*.86;
        const rise=t<.5?t/.5:1,shape=rise*rise*(3-2*rise);
        const ridge=ridged(x*freq+17,z*freq+3),soft=vnoise(x*freq*.45,z*freq*.45);
        const h=base+shape*(peak*(.78*ridge+.16*soft)+peak*.18*vnoise(x*freq*.5,z*freq*.5))+(1-shape)*heightAt(x*.98,z*.98);
        pos.push(x,h,z);
      }
    }
    for(let j=0;j<rings;j++)for(let s=0;s<segs;s++){const a=j*(segs+1)+s,b=a+segs+1;idx.push(a,a+1,b,a+1,b+1,b)}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);
    g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,hillMat);mesh.receiveShadow=false;return mesh;
  }
  function buildHills(){
    groups.hills.children.forEach(c=>c.geometry.dispose());groups.hills.clear();
    const tall=kind==='pass'?1.65:kind==='plain'?.77:1;
    groups.hills.add(hillRing(403,790,528,48,83*tall,.0042,-6),hillRing(650,1130,768,42,184*tall,.0033,-5));
  }

  /* ---------- River ---------- */
  // Localised disturbances are recorded at the planted hoof or foot.
  // Use battle time instead of wall time, including when the game pauses.
  const rings=Array.from({length:20},()=>new T.Vector4(0,0,-20,0));
  const ringCount={value:0};
  let ringIndex=0;
  function ford(x,z,time,power){
    rings[ringIndex].set(x,z,time,power);
    ringIndex=(ringIndex+1)%rings.length;
  }
  const waterMat=(()=>{
    const m=new T.MeshStandardMaterial({color:0x1c3c40,roughness:.265,metalness:0,transparent:true,opacity:.9,envMapIntensity:.67});
    return patch(m,'bf-water',sh=>{
      sh.uniforms.bfRings={value:rings};
      sh.uniforms.bfRingCount=ringCount;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec2 bfU;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nbfW=(modelMatrix*vec4(transformed,1.)).xyz;bfU=uv;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 bfW;varying vec2 bfU;\nuniform vec4 bfRings[20];uniform int bfRingCount;\n'+COMMON)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          {
            vec2 w=bfW.xz;float t=uTime;
            vec2 g=vec2(cos(w.x*1.3+w.y*.4-t*.9),cos(w.y*.9+t*1.7))*.028
              +vec2(cos(w.x*3.1-w.y*2.3+t*2.1),cos(w.y*3.7+w.x*1.1+t*2.9))*.014
              +vec2(cos(w.x*7.3+w.y*5.1+t*3.3),cos(w.y*8.1-w.x*4.2+t*4.1))*.007;
            vec2 p=vec2(w.x*2.46,w.y*1.12+t*1.38);
            g+=vec2(bfN(p)-.5,bfN(p+6.75)-.5)*.125;
            g+=vec2(bfN(p*3.5)-.5,bfN(p*3.7+1.25)-.5)*(.064+.07*uWet);
            g+=bfWave;
            normal=normalize(normal+(viewMatrix*vec4(-g.x,0.,-g.y,0.)).xyz);
          }`)
        .replace('#include <color_fragment>',`#include <color_fragment>
          float depth=max(0.,bfW.y-bfMask(bfW.xz).r);
          vec2 flow=bfW.xz*vec2(1.42,.74)+vec2(0.,uTime*.82);
          float foam=bfF(flow*2.73);
          vec2 bfWave=vec2(.0);
          float spray=0.;
          if(bfRingCount>0){
            float aa=clamp(length(fwidth(bfW.xz)),.013,.19);
            for(int i=0;i<20;i++){
              vec4 hit=bfRings[i];
              float age=uTime-hit.z;
              if(age<0.||age>=1.38)continue;
              vec2 away=bfW.xz-hit.xy-vec2(.013,-.37)*age;
              float r=length(away);
              float delta=r-.075-1.42*age;
              float crest=exp(-abs(delta)/(.069+aa));
              float fade=(1.-smoothstep(.09,1.38,age))*hit.w;
              float trailing=exp(-abs(delta+.186)/(.061+aa));
              bfWave+=(crest-trailing*.55)*away/max(r,.01)*.21*fade;
              spray+=(crest+.54*trailing+.94*exp(-6.*r))*fade;
            }
          }
          float rim=(1.-smoothstep(.06,.39,depth))*smoothstep(.44,.66,foam);
          vec3 shallow=vec3(.138,.178,.126),deep=vec3(.026,.082,.085);
          diffuseColor.rgb=mix(shallow,deep,smoothstep(.03,.76,depth))*(.72+.51*bfF(flow));
          diffuseColor.rgb+=vec3(.23,.26,.25)*rim*smoothstep(.24,.57,bfF(flow*.18));
          diffuseColor.rgb+=vec3(.53,.67,.65)*min(1.,spray)*smoothstep(.16,.78,foam);
          diffuseColor.a=min(.995,.36+.52*smoothstep(.02,.5,depth)+.11*rim+.4*spray);`);
    });
  })();
  function buildWater(){
    if(water){scene.remove(water);water.geometry.dispose();water=null}
    if(kind!=='riverbank')return;
    const geo=new T.PlaneGeometry(38,MASK.d,8,200);geo.rotateX(-Math.PI/2);
    const p=geo.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),c=riverX(z);
      const level=riverLevel(z);
      p.setXYZ(i,x+c,level,z);
    }
    geo.computeVertexNormals();
    water=new T.Mesh(geo,waterMat);water.receiveShadow=true;water.renderOrder=1;scene.add(water);
  }

  function rebuild(next){
    kind=next||'plain';
    U.uRoad.value=kind==='riverbank'?0:1;
    maskData=bakeMask();
    buildTerrain();
    placeTrees();
    buildCamps();
    uploadMask();
    placeRocks();
    buildHills();
    buildWater();
  }

  const tmp=v3(0,0,0);
  return {
    groups,
    // Expose uniform references so a new battlefield mask, rain and
    // compressed grass are visible to the light pass in the same frame.
    air:{uMask:U.uMask,uMaskMin:U.uMaskMin,uMaskSize:U.uMaskSize,uMaskRes:U.uMaskRes,
      uTrample:U.uTrample,uWet:U.uWet,uSunView:U.uSunView},
    get terrain(){return terrain},
    footing:footing.pose,
    get trees(){return mapTrees},
    deployment(side){U.uDeploy.value=side},
    rebuild,
    stamp,
    ford,
    reset(){
      clearTrample();
      for(const hit of rings)hit.z=-20;
      ringIndex=ringCount.value=0;
    },
    frame(time,camera,focus,sunDir,wet){
      ringCount.value=water&&rings.some(hit=>time-hit.z<1.38)?1:0;
      // Weather is fixed at deployment. A frame-based fade keeps changing paused scenes.
      U.uTime.value=time;U.uWet.value=wet;
      U.uSunView.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      const cx=camera.position.x,cz=camera.position.z;
      tmp.set(focus.x-cx,0,focus.z-cz);const len=tmp.length()||1;
      const altitude= camera.position.y-heightAt(cx,cz);
      grassNear.visible=altitude<34;grassFar.visible=altitude<93;
      grassNear.userData.center.value.set(cx+tmp.x/len*Math.min(len*.5,9),cz+tmp.z/len*Math.min(len*.5,9));
      grassFar.userData.center.value.set(cx+tmp.x/len*Math.min(len*.6,44),cz+tmp.z/len*Math.min(len*.6,44));
      recoverGrass(time);
    }
  };
}
if(typeof module!=='undefined')module.exports={battleNature,duelFooting};
