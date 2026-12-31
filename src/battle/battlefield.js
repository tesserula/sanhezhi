// SPDX-License-Identifier: MPL-2.0
/* Total War field renderer. The Worker keeps the 0–100 battle; this view
 * turns that state into a metre-scale landscape, ranks and a free camera.
 * Heading 0 faces world +x. Soldier and horse meshes face local −z. */
function createBattlefield(canvas){
  'use strict';
  const T=typeof THREE!=='undefined'?THREE:null;
  if(!T||!T.WebGLRenderer||typeof battleMesh!=='function'||typeof battleTroops!=='function'||
    typeof battleMotion!=='function'||typeof battleRig!=='function'||typeof battleNature!=='function')return null;
  const UP=new T.Vector3(0,1,0),SUN=new T.Vector3(-56,61,-139).normalize();
  const shadowRight=new T.Vector3().crossVectors(UP,SUN).normalize();
  const shadowAxes=[shadowRight,new T.Vector3().crossVectors(SUN,shadowRight)];
  let renderer,scene,camera,context,sky,sun,hemi,bounce,nature,troops,kit,post;
  let rain,dust,arrows,marks,skyUniforms,glints,deploying=false;
  let motion,duelView,sparks;
  const duels=battleDuel();
  const units=new Map(),dead=new Map(),focus=new T.Vector3();
  const {SCALE,toWorld,hash,seedFor,capture,gather}=battleActors(units,
    (view,u,i)=>cam.tracking===u.id&&view.spots.length&&i===trackedSlot(view),
    (view,a)=>{
      const pose=troops.rig.capture(a),sign=a.seed<.5?1:-1;
      lay(view,a,a.kind,sign,pose);
      if(a.horse)lay(view,a,'horse',sign,pose);
    });
  const options=new URLSearchParams(location.search);
  const inspectArms=options.get('view')==='arms',inspectHorse=options.get('view')==='horse';
  const models={},resources=new Map();
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  let disposed=false;

  // The scene declares its textures during construction. Only prepare() can
  // start a transfer. A failed entry retains successful packs for the retry.
  function once(key,load){
    if(!resources.has(key)){
      const promise=load().catch(error=>{resources.delete(key);throw error});
      resources.set(key,promise);
    }
    return resources.get(key);
  }
  function upload(textures){
    for(const t of textures){
      if(disposed)throw Error('战场已关闭');
      renderer.initTexture(t);
    }
  }
  async function loadMap(name,texture){
    const url=window.HanAssets?.[name]||'assets/'+name+'.webp';
    const image=await new T.ImageLoader().loadAsync(url);
    await image.decode?.();
    texture.image=image;texture.needsUpdate=true;
    upload([texture]);
  }
  async function loadRanks(archer){
    const data=await loadInfantry(T,'',true,archer,true);
    const {map,normalMap,roughnessMap}=data.maps;
    upload([map,normalMap,roughnessMap]);
    await nextFrame();
    const bind=mesh=>battleInfantry(T,troops,mesh,maps.battle_faces);
    return {mid:bind(data.mid),far:bind(data.far),close:bind(data)};
  }
  async function prepare(battle,report=()=>{}){
    ready=false;
    const types=new Set(battle.groups.map(u=>u.type)),tasks=[];
    function add(key,label,weight,load){tasks.push({key,label,weight,load})}
    for(const [name,map] of Object.entries(maps))add(name,'山川与营地',1,()=>loadMap(name,map));
    if(options.get('infantry')!=='original'){
      if(types.has('sword')||types.has('spear'))add('infantry','步卒',9,async()=>{models.infantry=await loadRanks(false)});
      if(types.has('archer'))add('archers','弓兵',9,async()=>{models.archers=await loadRanks(true)});
    }
    if(types.has('cavalry')&&options.get('horse')!=='original')add('horse','战马',6,async()=>{
      const model=await loadBattleHorse(T,troops);
      upload(model.textures);models.horse=model;
    });
    if(options.get('arms')!=='original')add('arms','兵器',5,async()=>{
      const model=await loadArmory(T,troops);
      upload(model.textures);
      troops.sourcePaint.value=options.get('arms')==='source';
      troops.shieldViews.value=model.far;troops.haveViews.value=true;
      models.arms=model;
    });
    const total=tasks.reduce((n,t)=>n+t.weight,0),waiting=new Set(tasks);
    let done=0,failed=false;
    await Promise.all(tasks.map(async task=>{
      try{await once(task.key,task.load)}
      catch(error){failed=true;throw new Error(task.label+'加载失败',{cause:error})}
      if(failed)return;
      waiting.delete(task);done+=task.weight;
      const labels=[...new Set(Array.from(waiting,t=>t.label))];
      report(done/total,labels.length===1?'正在载入'+labels[0]:'正在集结两军');
    }));
    if(disposed)throw Error('战场已关闭');
    if(!scene.environment){
      // The sky's reflection probe must see the decoded cloud texture too.
      const pm=new T.PMREMGenerator(renderer),env=new T.Scene();
      const skybox=new T.Mesh(new T.SphereGeometry(50,32,16),skyMaterial(true,true));
      env.add(skybox);
      try{scene.environment=pm.fromScene(env,0,.1,200).texture}
      finally{skybox.geometry.dispose();skybox.material.dispose();pm.dispose()}
    }
    ready=true;
  }
  function dressUnit(view){
    const ranks=view.kind==='archer'?models.archers:models.infantry;
    for(const group of view.batches){
      const far=group===view.batches[1],lod=far?'far':group===view.batches[0]?'mid':'close';
      if(view.cav&&models.horse){
        group.mount=models.horse.attach(group.horse,lod);
        scene.add(group.mount);
      }else if(!view.cav&&ranks){
        group.body=ranks[lod].attach(group.man,view.kind,view.look.hex);
        group.body.name=(lod==='close'?'Meshy GLB / ':far?'Meshy far / ':'Meshy / ')+view.kind;
        scene.add(group.body);
      }
      // A commander's weapon is part of the regalia.
      if(models.arms&&!far&&(group===view.batches[0]||group===view.close||group===view.mountClose)){
        group.gear=models.arms.attach(group.man,view.kind,group===view.close,view.look.hex);
        scene.add(group.gear);
      }
    }
  }
  const dummy=new T.Object3D(),color=new T.Color(),right=new T.Vector3();
  let width=1,height=1,terrain='plain',weather='晴',ready=false,battleId=null,shadowHalf=0;
  let fieldTime=0,combatTime=0,cam;
  const sightLine=new T.Vector3();
  let subject=null;
  function stopTracking(){
    if(!cam.tracking)return;
    const before=cam.before;
    cam.cancel();cam.tracking=null;
    focus.copy(before.at);
    cam.yaw=before.yaw;cam.pitch=before.pitch;cam.dist=before.dist;cam.user=before.user;
    if(!cam.user)cam.overview();
    dressCamera();
  }
  function inspectUnit(u,leader=false){
    if(!u||u.count<=0)return;
    if(cam.tracking===u.id&&(!leader||cam.slot===0)){stopTracking();return}
    cam.cancel();
    if(!cam.tracking)cam.before={at:focus.clone(),yaw:cam.yaw,pitch:cam.pitch,dist:cam.dist,user:cam.user};
    cam.user=true;cam.tracking=u.id;cam.slot=0;cam.member=null;
    const view=units.get(u.id);
    cam.heading=view?.heading??u.heading;
    const mounted=u.type==='cavalry';
    // On entering an active melee look across an actual engagement,
    // not over an unoccupied stretch in the middle of a wide line.
    let fighting=false;
    if(!mounted&&!leader&&view?.spots?.front.length){
      let best=0;
      for(let j=0;j<view.spots.front.length;j++){
        const i=view.spots.front[j],a=view.actors[i];
        if(!a?.foe||a.melee<.16)continue;
        const score=a.melee+a.open*.35-.21*Math.abs(view.spots[i][0])/view.spots.span;
        if(score>best){best=score;cam.slot=j;fighting=true}
      }
    }
    cam.manual=false;cam.framing=fighting?1:0;
    cam.arms=inspectArms&&!mounted&&deploying?1:0;
    framePair(mounted,u.type);
  }
  function trackedSlot(view){
    const front=view.spots.front;
    if(cam.member?.live&&view.actors[cam.member.slot]===cam.member)return cam.member.slot;
    return front[(front.length+cam.slot%front.length)%front.length];
  }
  // Open up the portrait to show the other fighter as contact nears.
  // A manual orbit or zoom always keeps the player's chosen framing.
  function framePair(mounted,kind){
    const t=cam.framing,wide=Math.min(1.84,Math.max(1,1.12/camera.aspect));
    const bow=kind==='archer';
    const close=mounted?3.12:bow?1.92:1.59,reach=(mounted?5.58:kind==='spear'?4.38:3.09)*wide;
    cam.yaw=yawFromHeading(cam.heading)+(mounted?.71+.624*t:bow?-.87-.45*t:.18+1.14*t);
    cam.pitch=mounted?.075+.167*t:.035+.324*t;
    cam.dist=close+(reach-close)*t;
    if(inspectHorse&&mounted){
      // Keep all four feet in frame through the run-up. Ease toward
      // the regular two-fighter framing once the lines meet.
      cam.yaw+=.632*(1-t);
      cam.pitch+=.02*(1-t);
      cam.dist=(5.23+.35*t)*wide;
    }
    if(cam.arms){
      const spear=kind==='spear';
      cam.yaw+=cam.arms*(spear?-.76:bow?-.58:.146);
      cam.pitch+=cam.arms*(spear?.075:bow?.12:.024);
      cam.dist+=cam.arms*((spear?1.24:bow?2.57:2.47)*wide-cam.dist);
    }
  }
  function trackFront(dt){
    const view=units.get(cam.tracking);
    if(!view?.spots?.length){stopTracking();return}
    // In a wedge the first rank has only one soldier. Cycle along
    // the two exposed edges as well, starting with the point.
    const a=view.actors[trackedSlot(view)];
    if(!a?.rig)return;
    focus.set(a.x+.065*a.fx*a.scale,a.y+(view.cav?1.994:1.56)*a.scale,a.z+.065*a.fz*a.scale);
    // Ease the impact into the camera without reproducing every footfall.
    focus.lerp(a.rig.head,.16);
    cam.heading=view.heading;
    if(inspectArms&&!view.cav){
      // Keep the tip centred during an orbit. Ease back to the soldier
      // after deployment so thrusts cannot pull the camera through a foe.
      cam.arms=deploying?1:Math.max(0,cam.arms-dt*1.52);
    }
    if(!cam.manual){
      const limit=view.cav?22:10;
      let d2=limit*limit;
      if(!deploying&&a.u.state!=='rout')for(const b of motion.bodies){
        if(b.side===a.side||b.u.state==='rout')continue;
        const x=b.x-a.x,z=b.z-a.z;
        if(x*a.fx+z*a.fz>0)d2=Math.min(d2,x*x+z*z);
      }
      const d=Math.sqrt(d2);
      const goal=Math.min(1,(limit-d)/(limit*.5));
      // Choosing a new subject while paused should also frame the duel.
      const blend=cam.member?1-Math.exp(-dt*(goal>cam.framing?7.5:2.4)):1;
      cam.framing+=(goal-cam.framing)*blend;
      framePair(view.cav,view.kind);
    }
    if(view.kind==='archer'){
      const lead=(.105+.124*a.shoot)*(1.-cam.framing);
      focus.x+=a.fx*lead;focus.z+=a.fz*lead;focus.y-=.106;
    }
    if(cam.arms){
      if(view.kind==='spear')focus.lerp(a.rig.tip,.9*cam.arms);
      else{
        focus.y-=(view.kind==='archer'?.47:.37)*cam.arms;
        focus.x+=a.fx*.097*cam.arms;focus.z+=a.fz*.097*cam.arms;
      }
    }
    if(inspectHorse&&view.cav){
      const profile=1-cam.framing;
      focus.y-=1.018*profile;
      focus.x+=a.fx*.098*profile;focus.z+=a.fz*.098*profile;
    }
    const span=view.cav?1.54:view.kind==='spear'?1.33:.737;
    const ratio=cam.framing*Math.max(0,Math.min(1,(cam.dist-1)/(span+.62)));
    focus.x+=Math.cos(view.heading)*span*ratio;focus.z+=Math.sin(view.heading)*span*ratio;
    focus.y-=(view.cav?.559:.32)*ratio;
    dressCamera();
    subject=cam.member=a;
  }
  // Avoid placing the near plane inside a neighbour. Only the colour
  // pass fades. The physical body and its shadow stay in the field.
  function obstruction(a){
    if(cam.dist>=12||a===subject)return 0;
    const r=a.rig;
    const dx=r.head.x-focus.x,dz=r.head.z-focus.z;
    if(dx*dx+dz*dz>(cam.dist+2)**2)return 0;
    let value=0;
    const count=a.horse?4:a.kind==='archer'?3:2;
    for(let i=0;i<count;i++){
      const center=i===0?r.head:i===1?r.breast:i===2?(a.horse?r.neck:r.bow):r.muzzle;
      const x=center.x-focus.x,y=center.y-focus.y,z=center.z-focus.z;
      const t=x*sightLine.x+y*sightLine.y+z*sightLine.z;
      const near=(!subject||a===subject.foe) ? .58 : a.horse?1.54:1.24;
      if(t<=.36||t<cam.dist-near||t>cam.dist+.95)continue;
      const d=Math.sqrt(Math.max(0,x*x+y*y+z*z-t*t));
      const radius=(i===0?.215:i===1?.41:.34)*a.scale;
      const close=Math.max(0,Math.min(1,(t-cam.dist+near)*2.5));
      const limit=radius+.21*close+(a.fade>.9?.063:0);
      const mask=close>.08&&d<limit?1:0;
      value=Math.max(value,mask);
    }
    return value;
  }
  const maps={};
  try{
    context=canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
    if(!context){
      console.warn('此设备未启用 WebGL 2，使用二维战场');
      return null;
    }
    renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(1.75,window.devicePixelRatio||1));
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    if(T.SRGBColorSpace)renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
    scene=new T.Scene();
    camera=new T.PerspectiveCamera(52,1,.35,1500);
    cam=battleCamera(T,camera,focus,heightAt);
    hemi=new T.HemisphereLight(0xc8defd,0xa78f7a,1.38);
    // Broad cool bounce from the clear side of the sky, for the dark
    // side of helmets and shields. Only the sun casts a shadow map.
    bounce=new T.DirectionalLight(0xc6e2ff,.89);
    bounce.position.set(.98,.37,.46);scene.add(bounce);
    sun=new T.DirectionalLight(0xffdfae,3.12);sun.castShadow=true;
    sun.shadow.mapSize.set(4096,4096);sun.shadow.camera.near=20;sun.shadow.camera.far=760;
    sun.shadow.bias=-.00025;sun.shadow.normalBias=.04;sun.shadow.radius=1.35;
    scene.add(hemi,sun,sun.target);
    kit=battleMesh(T);troops=battleTroops(T,kit,asset('battle_faces'),asset('battle_gear'),models);
    post=typeof battlePost==='function'?battlePost(T,renderer,sun):null;
    buildWorld();
  }catch(error){
    try{renderer?.dispose()}catch(_){}
    try{console.error('实时战场 WebGL 初始化失败',error)}catch(_){}
    return null;
  }

  function asset(name){
    if(maps[name])return maps[name];
    const texture=new T.Texture();
    if(T.SRGBColorSpace)texture.colorSpace=T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=8;
    maps[name]=texture;return texture;
  }
  function fieldHeight(kind,x,y){
    const nx=(x-50)/50,ny=(y-50)/50;
    let h=1.35*Math.sin(nx*2.1)*Math.cos(ny*1.7)+.62*Math.sin(nx*4.4+ny*3.2);
    if(kind==='pass')h+=8.2*Math.exp(-(((x-28)/16)**2))+7.4*Math.exp(-(((x-74)/17)**2))-2.1*Math.exp(-(((y-50)/22)**2));
    if(kind==='woodland')h+=.85*Math.sin(nx*5.2-ny*3.6);
    return h;
  }
  function heightAt(x,z){
    const sx=x/SCALE+50,sy=z/SCALE+50;
    const roll=2.8*Math.sin(x*.009)*Math.cos(z*.011)+1.5*Math.sin((x+z)*.016)+.7*Math.sin(x*.027-z*.021);
    const bowl=Math.exp(-(x*x+z*z)/90000)*-1.4;
    const swell=.68*Math.sin(x*.083+z*.031)*Math.cos(z*.071-x*.02)+.3*Math.sin(x*.19-z*.15)+.16*Math.sin(x*.31+z*.27);
    const land=fieldHeight(terrain,sx,sy)*2.6+roll+bowl+swell;
    if(terrain!=='riverbank')return land;
    // A continuous ford. Even at the deepest point foot soldiers can
    // wade through without the surface rising above their waists.
    const dr=Math.abs(x-riverX(z)),t=Math.max(0,Math.min(1,(dr-19)/39));
    const bed=riverLevel(z)-.64+.15*swell+1.72*Math.pow(Math.min(dr/20,1),3);
    return bed+(land-bed)*t*t*(3-2*t);
  }
  function toSim(x,z){return {x:x/SCALE+50,y:z/SCALE+50}}
  function yawFromHeading(heading){
    /* heading 0 → world +x. Mesh front is −z, so yaw = atan2(−dx, −dz). */
    return Math.atan2(-Math.cos(heading),-Math.sin(heading));
  }
  function riverLevel(z){return -7.2-.004*z}
  function riverX(z){return (38+Math.sin((z/SCALE+50)*.11)*6-50)*SCALE}

  function skyMaterial(env,graded){
    return new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,fog:false,uniforms:skyUniforms,
      vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform vec3 top,mid,bot,ground,sunDir,fogC;uniform float time,wet;uniform sampler2D clouds;varying vec3 v;
        float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
        float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
        void main(){
          vec3 d=normalize(v);float h=d.y,s=max(0.,dot(d,sunDir));
          vec3 col=mix(bot,mid,smoothstep(-.02,.12,h));col=mix(col,top,smoothstep(.08,.62,h));
          col+=vec3(1.,.84,.6)*(pow(s,6.)*.16+pow(s,48.)*.3);
          if(h>0.){
            vec2 uv=d.xz/(h+.067)*1.18+vec2(time*.006,time*.002);
            float c=fb(uv),cov=smoothstep(.36,.67,c+wet*.24)*smoothstep(.01,.17,h);
            float lit=clamp((c-fb(uv+sunDir.xz*.09))*5.+.6,0.,1.);
            col=mix(col,mix(vec3(.31,.39,.48),vec3(1.05,1.,.92),lit)+vec3(1.,.85,.6)*pow(s,8.)*.22,cov*.92);
          }
          ${env?'col=mix(col,ground,smoothstep(0.,-.15,h));':'col+=vec3(1.,.95,.86)*smoothstep(.9993,.9997,s)*6.;'}
          col=mix(col,mix(vec3(.43,.49,.54),vec3(.12,.17,.22),smoothstep(.02,.6,h))*(.58+.6*dot(col,vec3(.333))),wet*.93);
          ${env?'':`float az=atan(d.x*sunDir.z-d.z*sunDir.x,dot(d.xz,sunDir.xz));
          vec2 at=vec2(.596+az*.159155+time*.00025,.512+asin(clamp(h,0.,.999))*.31831);
          vec3 cloud=texture2D(clouds,at).rgb;
          col=mix(col,cloud*vec3(1.17,1.11,1.03)+vec3(.05,.042,.028)+pow(s,19.)*vec3(.56,.36,.17),
            smoothstep(.02,.21,h)*(.86-.68*wet));`}
          gl_FragColor=vec4(col,1.);
          ${graded?'':'#include <tonemapping_fragment>\n          #include <colorspace_fragment>'}
          ${env?'':'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,(1.-smoothstep(-.02,.14,h))*.74);'}
        }`
    });
  }
  function dustTexture(){
    const c=document.createElement('canvas');c.width=c.height=64;
    const g=c.getContext('2d'),grad=g.createRadialGradient(32,32,2,32,32,31);
    grad.addColorStop(0,'rgba(255,255,255,.9)');grad.addColorStop(.45,'rgba(255,255,255,.4)');grad.addColorStop(1,'rgba(255,255,255,0)');
    g.fillStyle=grad;g.fillRect(0,0,64,64);
    return new T.CanvasTexture(c);
  }
  function arrowGeometry(){
    const B=new kit.Builder();
    B.add(kit.seg([0,0,0],[0,.884,0],.006,.005,5),{color:[.36,.202,.094]});
    B.add(new T.ConeGeometry(.015,.066,4),{m:kit.xf(0,.912,0),color:[.24,.25,.26]});
    const vane=new T.Shape();
    vane.moveTo(.003,.013);vane.lineTo(.022,.026);vane.lineTo(.017,.112);
    vane.lineTo(.005,.151);vane.lineTo(.003,.146);vane.closePath();
    const feather=new T.ShapeGeometry(vane);
    for(let k=0;k<3;k++)B.add(feather,{m:kit.xf(0,0,0,0,k*2.0944,0),color:k?[.63,.52,.346]:[.266,.089,.046]});
    for(const y of [.014,.148,.868])
      B.add(kit.seg([0,y,0],[0,y+.018,0],.007,.007,5),{color:[.19,.075,.027]});
    return B.build();
  }

  function buildWorld(){
    scene.fog=new T.Fog(0xa7b4ab,520,1480);
    scene.background=new T.Color(0xb7c4b8);
    skyUniforms={top:{value:new T.Color(0x365976)},mid:{value:new T.Color(0x7499ae)},bot:{value:new T.Color(0xe0c5a2)},
      clouds:{value:asset('cumulus')},ground:{value:new T.Color(0x4a4e3e)},sunDir:{value:SUN.clone()},fogC:{value:scene.fog.color},time:{value:0},wet:{value:0}};
    sky=new T.Mesh(new T.SphereGeometry(1100,32,18),skyMaterial(false,!!post));sky.renderOrder=10;scene.add(sky);

    nature=battleNature(T,{scene,asset,heightAt,riverX,riverLevel,mesh:kit});
    post?.useTerrain(nature.air);
    marks=new T.Group();scene.add(marks);

    const rainPos=[];
    for(let i=0;i<6200;i++){
      const x=hash(i)*106,y=hash(i+131)*64,z=hash(i+9503)*106;
      rainPos.push(x,y,z,x-.064,y+.51,z-.048);
    }
    rain=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(rainPos,3)),
      new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:skyUniforms.time},
        vertexShader:`uniform float t;varying float intensity;
          void main(){
            vec3 span=vec3(106.,64.,106.);
            float tail=mod(float(gl_VertexID),2.);
            vec3 delta=vec3(-.064,.51,-.048)*tail;
            vec3 p=mod(position-delta+vec3(3.,-22.,2.)*t-cameraPosition+span*.5,span)-span*.5+delta;
            intensity=(.16-.13*tail)*(1.-smoothstep(14.,42.,length(p)))*smoothstep(.8,3.,length(p));
            gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p,1.);
          }`,
        fragmentShader:'varying float intensity;void main(){gl_FragColor=vec4(.69,.77,.85,intensity);}'
      }));
    rain.visible=false;rain.frustumCulled=false;scene.add(rain);

    const N=900,dgeo=new T.BufferGeometry();
    dgeo.setAttribute('position',new T.BufferAttribute(new Float32Array(N*3),3).setUsage(T.DynamicDrawUsage));
    dgeo.setAttribute('alpha',new T.BufferAttribute(new Float32Array(N),1).setUsage(T.DynamicDrawUsage));
    dgeo.setAttribute('size',new T.BufferAttribute(new Float32Array(N),1).setUsage(T.DynamicDrawUsage));
    dgeo.setAttribute('spray',new T.BufferAttribute(new Float32Array(N),1).setUsage(T.DynamicDrawUsage));
    dust=new T.Points(dgeo,new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{map:{value:dustTexture()},tint:{value:new T.Color(0xc8a270)},scale:{value:400},sun:{value:SUN}},
      vertexShader:`attribute float alpha,size,spray;
        varying float opacity,id,materialKind,forward;
        uniform float scale;uniform vec3 sun;
        void main(){
          vec4 mv=modelViewMatrix*vec4(position,1.);
          opacity=alpha*smoothstep(.47,1.55,-mv.z);
          forward=max(0.,dot(mat3(viewMatrix)*sun,normalize(mv.xyz)));
          id=fract(float(gl_VertexID)*.61803);
          materialKind=spray;
          gl_PointSize=clamp(size*scale/max(.4,-mv.z),1.,229.);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`uniform sampler2D map;uniform vec3 tint;
        varying float opacity,id,materialKind,forward;
        void main(){
          vec2 p=gl_PointCoord-.5;
          float edge=texture2D(map,gl_PointCoord).a;
          float a=edge*opacity;
          if(a<.002)discard;
          float phase=pow(forward,4.);
          vec3 light=tint*(.64+.86*phase);
          if(materialKind>.5){
            // The inner bead catches the sun, its edge reflects the sky.
            light=mix(vec3(.25,.423,.51),vec3(1.4,1.49,1.54),edge)+.43*phase;
          }else{
            float arc=atan(p.y,p.x)+id*6.28;
            a*=clamp(.84+.23*sin(arc*3.+edge*7.)+.19*cos(arc*7.-edge*9.+id),.37,1.27);
          }
          gl_FragColor=vec4(light,a);
          ${post?'':'#include <colorspace_fragment>'}
        }`
    }));
    dust.renderOrder=2;dust.frustumCulled=false;scene.add(dust);
    dust.userData={n:N,pos:new Float32Array(N*3),vel:new Float32Array(N*3),life:new Float32Array(N),max:new Float32Array(N).fill(1),size:new Float32Array(N),next:0};

    glints=makeGlints();
    sparks=duelSparks(T);scene.add(sparks.mesh);
    arrows=new T.InstancedMesh(arrowGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:0,side:T.DoubleSide}),900);
    arrows.instanceMatrix.setUsage(T.DynamicDrawUsage);arrows.count=0;arrows.frustumCulled=false;scene.add(arrows);

    rebuildTerrain('plain');
    dressCamera();
  }

  // A footprint and arrow draped over the height field. Reuse one
  // buffer through a drag, even as the selected frontage changes.
  function previewOrder(order,selection){
    marks.visible=!!order&&!cam.clean;
    if(!marks.visible)return;
    const u=units.get(selection?.values().next().value)?.unit;
    if(!u){marks.visible=false;return}
    if(!marks.children.length){
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.BufferAttribute(new Float32Array(192*6),3).setUsage(T.DynamicDrawUsage));
      const line=new T.LineSegments(geom,new T.LineBasicMaterial({color:0xffe08a,transparent:true,opacity:.94,depthTest:false,depthWrite:false}));
      line.frustumCulled=false;line.renderOrder=12;marks.add(line);
    }
    const point=toWorld(order.x,order.y),f=battleRanks({...u,width:order.width});
    const geo=marks.children[0].geometry,attr=geo.attributes.position;
    const dx=Math.cos(order.heading),dz=Math.sin(order.heading),w=f.span*.5,d=f.depth*.5;
    let n=0;
    const vertex=(a,b)=>{
      const x=point.x+dx*a-dz*b,z=point.z+dz*a+dx*b;
      attr.setXYZ(n++,x,heightAt(x,z)+.24,z);
    };
    function edge(a,b,c,e){
      for(let k=0;k<20;k++){
        for(const t of [k/20,(k+1)/20])vertex(a+(c-a)*t,b+(e-b)*t);
      }
    }
    const front=u.formation==='wedge'?0:w;
    edge(d,-front,d,front);edge(d,front,-d,w);edge(-d,w,-d,-w);edge(-d,-w,d,-front);
    edge(d,0,d+8,0);edge(d+8,0,d+4,-3);edge(d+8,0,d+4,3);
    geo.setDrawRange(0,n);attr.needsUpdate=true;
  }
  function rebuildTerrain(kind){
    terrain=kind||'plain';
    nature.rebuild(terrain);
  }

  function dressCamera(){
    cam.place();
    right.set(-Math.cos(cam.yaw),0,Math.sin(cam.yaw));
    if(cam.dist<12)sightLine.subVectors(camera.position,focus).normalize();
    /* The shadow frustum follows the view and snaps to whole texels so
     * shadows do not crawl while the camera pans. */
    const half=Math.max(32,Math.min(275,cam.dist*1.15));
    if(Math.abs(half-shadowHalf)>4){
      shadowHalf=half;const c=sun.shadow.camera;
      c.left=-half;c.right=half;c.top=half;c.bottom=-half;c.updateProjectionMatrix();
    }
    const texel=shadowHalf*2/sun.shadow.mapSize.x;
    sun.shadow.normalBias=Math.min(.085,texel*.66);
    const center=sun.target.position.copy(focus);
    for(const axis of shadowAxes){
      const s=center.dot(axis);
      center.addScaledVector(axis,Math.round(s/texel)*texel-s);
    }
    sun.position.copy(center).addScaledVector(SUN,380);
  }
  function groundPoint(x,y){
    const hit=cam.pick(x,y);
    return hit&&toSim(hit.x,hit.z);
  }
  function sideLook(battle,side){
    const f=side==='a'?battle.attacker?.f:battle.defender?.f;
    const fac=typeof F!=='undefined'?F[f]:typeof G!=='undefined'?G.factions?.[f]:null;
    const ally=side===battle.playerSide;
    if(battle.practiceFlags?.[side])return {hex:ally?'#2f6f58':'#9c3b30',glyph:battle.practiceFlags[side],ally};
    return {hex:fac?.color||(ally?'#2f6f58':'#9c3b30'),glyph:fac?.name||(side==='a'?'攻':'守'),ally};
  }
  const flagGeo=new T.PlaneGeometry(1.18,2.15,14,8).translate(.59,-1.08,0);
  const poleGeo=new T.CylinderGeometry(.04,.058,6.6,6).translate(0,3.3,0);
  const tipGeo=new T.ConeGeometry(.06,.34,6).translate(0,6.75,0);
  const tasselGeo=new T.ConeGeometry(.1,.28,8).rotateX(Math.PI).translate(0,6.48,0);
  const poleMat=new T.MeshStandardMaterial({color:0x4a3222,roughness:.8});
  const tipMat=new T.MeshStandardMaterial({color:0xc8a65a,roughness:.35,metalness:.85});
  const tasselMat=new T.MeshStandardMaterial({color:0x9c1f18,roughness:.9});
  function flagMaterial(look,type,phase){
    const c=document.createElement('canvas');c.width=128;c.height=256;
    const draw=()=>{
      const g=c.getContext('2d');g.clearRect(0,0,128,256);
      const base=new T.Color(look.hex),dark='#'+base.clone().multiplyScalar(.55).getHexString();
      g.fillStyle=look.hex;g.fillRect(0,0,104,234);
      g.fillStyle='#d9b45a';
      for(let y=0;y<234;y+=18){g.beginPath();g.moveTo(104,y);g.lineTo(124,y+9);g.lineTo(104,y+18);g.fill()}
      for(let x=0;x<104;x+=18){g.beginPath();g.moveTo(x,234);g.lineTo(x+9,254);g.lineTo(x+18,234);g.fill()}
      g.strokeStyle=dark;g.lineWidth=8;g.strokeRect(4,4,96,226);
      g.strokeStyle='#e7cd8a';g.lineWidth=2;g.strokeRect(12,12,80,210);
      g.fillStyle='#f3e4b4';g.textAlign='center';g.textBaseline='middle';
      const chars=Array.from(look.glyph),size=chars.length===1?86:Math.floor(135/chars.length);
      g.font=size+'px Brush, "Songti SC", "Noto Serif SC", serif';
      chars.forEach((glyph,i)=>g.fillText(glyph,52,91+(i-.5*(chars.length-1))*size,82));
      g.beginPath();g.arc(52,186,22,0,Math.PI*2);g.fillStyle=dark;g.fill();
      g.fillStyle='#f3e4b4';g.font='30px Brush, "Songti SC", serif';
      g.fillText({spear:'枪',sword:'刀',archer:'弓',cavalry:'骑'}[type]||'军',52,188);
      const fold=g.createLinearGradient(0,0,108,9);
      fold.addColorStop(0,'#170e0790');fold.addColorStop(.22,'#ffdf960d');
      fold.addColorStop(.6,'#12080032');fold.addColorStop(.9,'#efdba00c');fold.addColorStop(1,'#1c08002b');
      g.globalCompositeOperation='source-atop';
      g.fillStyle=fold;g.fillRect(0,0,128,256);
      g.fillStyle='#1c130f16';for(let i=0;i<256;i+=3)g.fillRect(0,i,128,1);
      g.globalCompositeOperation='source-over';
    };
    draw();
    const tex=new T.CanvasTexture(c);if(T.SRGBColorSpace)tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const seed={value:phase};
    const m=new T.MeshStandardMaterial({map:tex,side:T.DoubleSide,roughness:.78,metalness:0,alphaTest:.5});
    m.onBeforeCompile=sh=>{
      sh.uniforms.uTime=troops.clock;sh.uniforms.uSeed=seed;
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime,uSeed;')
        .replace('#include <beginnormal_vertex>',`
          float fk=position.x/1.18,fa=position.x*2.6-uTime*4.2+position.y*.7+uSeed,fb=position.x*5.1-uTime*6.3;
          float fw=sin(fa)*.17+sin(fb)*.05;
          vec3 flagPos=position;flagPos.z+=fw*fk;flagPos.y-=fk*fk*.07;flagPos.x*=1.-.04*fk*abs(sin(fa));
          float dzdx=(cos(fa)*2.6*.17+cos(fb)*5.1*.05)*fk+fw/1.18,dzdy=cos(fa)*.7*.17*fk;
          vec3 objectNormal=normalize(vec3(-dzdx,-dzdy,1.));`)
        .replace('#include <begin_vertex>','vec3 transformed=flagPos;');
    };
    m.customProgramCacheKey=()=>'bf-flag';
    return m;
  }
  function makeUnit(u,look,commander){
    const cav=u.type==='cavalry',kind=cav?'rider':u.type;
    const ranks=battleRanks(u),shown=ranks.cap,leader=cav&&commander?battleRegalia(commander):null;
    const seed=seedFor(u);
    const sphere=new T.Sphere(new T.Vector3(),1);
    // Pack by individual distance. Slot numbers, faces and gait stay
    // independent of the GPU order as the camera crosses the front.
    const batch=(lod,variant)=>{
      const max=variant?1:shown;
      const buffer=n=>new T.InstancedBufferAttribute(new Float32Array(max*n),n).setUsage(T.DynamicDrawUsage);
      const anim=buffer(4),action=buffer(4),fade=buffer(1);
      const mesh=k=>{
        const mat=troops.material(k),m=new T.InstancedMesh(troops.instance(k,look.hex,lod,anim,action,variant),mat.m,max);
        m.geometry.setAttribute('bfFade',fade);
        m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.instanceColor=buffer(3);
        m.customDepthMaterial=mat.d;m.castShadow=true;m.receiveShadow=true;m.count=0;
        m.boundingSphere=sphere;scene.add(m);return m;
      };
      const man=mesh(kind),horse=cav?mesh('horse'):null;
      if(horse)horse.instanceMatrix=man.instanceMatrix;
      return {anim,action,fade,man,horse,count:0};
    };
    const batches=[batch(0),batch(1)];
    if(leader)batches.push(batch(0,leader));
    const close=kind==='sword'||kind==='spear'||kind==='archer'?batch(0):null;
    if(close)batches.push(close);
    const mountClose=cav?batch(0):null;
    if(mountClose)batches.push(mountClose);
    const faces=new Float32Array(shown),colors=[],mounts=[];
    // Keep the source portrait on the first friendly infantryman seen in
    // inspection. Assign once so zooming or changing formation never swaps it.
    const point=close&&kind!=='archer'&&look.ally?(u.formation==='wedge'?0:Math.floor(ranks.cols/2)):-1;
    const coats=[[.42,.25,.14],[.52,.3,.16],[.14,.11,.09],[.64,.61,.57],[.6,.47,.3],[.34,.2,.12]];
    for(let i=0;i<shown;i++){
      let face=hash(i*.37+seed);
      if(i===point)face=(5+.1+.8*face)/9;
      else while(Math.floor(face*9)===Math.floor(faces[i-1]*9)||Math.floor(face*9)===Math.floor(faces[i-2]*9)||
        (i<point&&point-i<=2&&Math.floor(face*9)===5))face=(face+.381966)%1;
      faces[i]=i===0&&leader?(leader.face+.18+.62*hash(commander.hero+13))/9:face;
      const v=.84+.22*hash(i*1.3+seed);
      colors.push([v*(1+(hash(i+seed)-.5)*.1),v*(1+(hash(i*2.1+seed)-.5)*.08),v*(1+(hash(i*3.7+seed)-.5)*.12)]);
      if(cav)mounts.push(i===0&&leader?leader.coat:
        coats[Math.floor(hash(i*4.1+seed)*coats.length)]);
    }
    const mark=new T.Group(),ringGeo=new T.BufferGeometry(),RING=72,ringIdx=[];
    ringGeo.setAttribute('position',new T.BufferAttribute(new Float32Array((RING+1)*6),3).setUsage(T.DynamicDrawUsage));
    for(let k=0;k<RING;k++){const a=k*2;ringIdx.push(a,a+2,a+1,a+1,a+2,a+3)}
    ringGeo.setIndex(ringIdx);
    const ring=new T.Mesh(ringGeo,new T.MeshBasicMaterial({color:look.ally?0x8fe0b4:0xf0a090,transparent:true,opacity:0,side:T.DoubleSide,
      depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,fog:false}));
    ring.renderOrder=3;ring.frustumCulled=false;mark.add(ring);scene.add(mark);
    mark.userData.ring=ring;
    const banner=new T.Group(),flag=new T.Mesh(flagGeo,flagMaterial(look,u.type,6*hash(seed+41)));
    flag.position.y=6.28;flag.scale.set(1.43,1.35,1);
    const pole=new T.Mesh(poleGeo,poleMat);pole.castShadow=true;
    banner.add(pole,new T.Mesh(tipGeo,tipMat),new T.Mesh(tasselGeo,tasselMat),flag);scene.add(banner);
    const wings=[banner.clone(),banner.clone()];
    for(const wing of wings){wing.scale.setScalar(.79);scene.add(wing)}
    const view={kind,cav,batches,close,mountClose,leader,faces,colors,mounts,sphere,mark,banner,flag,wings,shown,look,ally:look.ally,seed,
      detail:new Uint8Array(shown),history:[],actors:[],
      x:u.x,y:u.y,px:u.x,py:u.y,heading:u.heading||0,speed:0,fight:0,stampT:0,span:12,depth:6};
    dressUnit(view);
    units.set(u.id,view);return view;
  }
  function dropUnit(view){
    for(const group of view.batches)for(const m of [group.man,group.horse,group.body,group.gear,group.mount]){
      if(m){scene.remove(m);m.geometry.dispose();m.dispose()}
    }
    scene.remove(view.mark,view.banner,...view.wings);view.flag.material.map.dispose();view.flag.material.dispose();
    view.mark.userData.ring.geometry.dispose();view.mark.userData.ring.material.dispose();
  }

  /* Each model falls from its last live pose with its own colours. */
  function grave(view,kind){
    const key=view.unit.side+kind;
    if(dead.has(key))return dead.get(key);
    const max=view.shown,attribute=n=>new T.InstancedBufferAttribute(new Float32Array(max*n),n);
    const anim=attribute(4),action=attribute(4);
    const mesh=new T.InstancedMesh(troops.instance(kind,view.look.hex,1,anim,action),troops.material(kind).m,max);
    mesh.geometry.setAttribute('bfFade',attribute(1));
    mesh.count=0;mesh.receiveShadow=true;mesh.frustumCulled=false;
    mesh.instanceColor=attribute(3);scene.add(mesh);
    const ranks=kind==='archer'?models.archers:models.infantry;
    const body=kind==='horse'?models.horse?.attach(mesh,'far'):
      kind==='rider'?null:ranks?.far.attach(mesh,kind,view.look.hex);
    if(body)scene.add(body);
    const pool={mesh,anim,action,body};
    dead.set(key,pool);return pool;
  }
  function lay(view,a,kind,sign,pose){
    const {mesh,anim,action,body}=grave(view,kind),i=mesh.count++;
    if(body)body.count=mesh.count;
    dummy.position.set(a.x,a.y,a.z);
    dummy.rotation.set(0,yawFromHeading(a.h),0);dummy.scale.setScalar(a.scale);dummy.updateMatrix();
    anim.setXYZW(i,fieldTime,-1,sign,a.seed);
    action.setXYZW(i,pose,Math.min(a.horse?1.37:.66,a.speed*.093),a.phase,a.gait);
    const colors=kind==='horse'?view.mounts:view.colors;
    mesh.instanceColor.array.set(colors[a.index],i*3);mesh.setMatrixAt(i,dummy.matrix);
    anim.needsUpdate=action.needsUpdate=mesh.instanceColor.needsUpdate=mesh.instanceMatrix.needsUpdate=true;
  }

  function placeUnit(view,u,time,dt,selected){
    const fx=Math.cos(view.heading),fz=Math.sin(view.heading),rx=-fz,rz=fx;
    const p=toWorld(view.x,view.y),y=heightAt(p.x,p.z);
    const spots=view.spots,n=spots.length,cav=view.cav,rout=u.state==='rout';
    const fighting=u.engaged&&!rout,firing=u.firing&&!rout,walking=view.speed>.35;
    view.fight+=((firing?1:0)-view.fight)*Math.min(1,dt*8);
    const tracked=!view.ceremony&&n&&cam.tracking===u.id&&cam.dist<14?view.actors[trackedSlot(view)]:null;
    for(const group of view.batches)group.count=0;
    let extent=0;
    for(let i=0;i<n;i++){
      const a=view.actors[i],lead=a.leader,index=a.index;
      dummy.position.set(a.x,a.y,a.z);
      dummy.rotation.set(0,yawFromHeading(a.h),0);
      dummy.scale.setScalar(a.scale);dummy.updateMatrix();
      extent=Math.max(extent,(a.x-p.x)**2+(a.z-p.z)**2);
      const prior=view.detail[index],threshold=prior?14:12;
      const distance2=camera.position.distanceToSquared(dummy.position);
      const near=lead||(tracked&&(a.x-tracked.x)**2+(a.z-tracked.z)**2<49)||
        distance2<threshold*threshold;
      // Keep the tracked pair in the same LOD through lunges and retreats.
      const close=cav?!lead&&view.mountClose.mount&&(a===tracked||distance2<(prior===2?4.4*4.4:3.8*3.8)):
        view.close?.body&&(a===tracked||a===subject?.foe&&distance2<49||distance2<(prior===2?3.3*3.3:2.9*2.9));
      view.detail[index]=close?2:near?1:0;
      const group=close?(view.close||view.mountClose):view.batches[lead?2:near?0:1],slot=group.count++;
      // Blend only during the crossing, never leave a stationary
      // fighter translucent at the edge of the view.
      const hide=view.ceremony?0:obstruction(a);
      const mix=Math.min(1,dt*16);
      a.fade=hide?1:dt>0?Math.max(0,(a.fade||0)-mix):0;
      group.fade.setX(slot,a.fade);
      group.man.setMatrixAt(slot,dummy.matrix);
      group.man.instanceColor.array.set(view.colors[index],3*slot);
      if(cav)group.horse.instanceColor.array.set(view.mounts[index],3*slot);
      const pose=a.kind==='archer'?a.shoot-a.melee:a.melee;
      group.anim.setXYZW(slot,a.phase,a.gait,pose,a.seed);
      // A normal strike is in [0,1]. The extra interval carries the
      // jaw opening during a short effort without another attribute.
      const beat=a.duel ? (a.duel.cry?1+a.duel.cry:.39*a.duel.strain) : a.beat;
      group.action.setXYZW(slot,a.row,a.charge*a.open,a.kind==='archer'?a.draw:a.signal,beat);
    }
    for(const group of view.batches){
      const {man,horse,count}=group;
      man.count=count;man.visible=count>0;
      if(group.body){group.body.count=count;group.body.visible=count>0}
      if(group.gear){group.gear.count=count;group.gear.visible=count>0}
      if(group.mount){group.mount.count=count;group.mount.visible=count>0}
      if(horse){horse.count=count;horse.visible=count>0}
      if(!count)continue;
      group.fade.needsUpdate=group.anim.needsUpdate=group.action.needsUpdate=man.instanceMatrix.needsUpdate=man.instanceColor.needsUpdate=true;
      if(horse)horse.instanceColor.needsUpdate=true;
    }
    const span=Math.max(6,spots.span||12),depth=Math.max(4,spots.depth||6);
    view.sphere.center.set(p.x,y+2,p.z);view.sphere.radius=Math.sqrt(extent)+5;
    if(!view.ceremony&&n>0&&(walking||fighting)){
      view.stampT+=dt;
      if(view.stampT>.18){nature.stamp(p.x,p.z,view.heading,spots,cav,fighting);view.stampT=0}
    }
    const ring=view.mark.userData.ring;
    const command=view.leader&&view.ally&&view.commander.present&&(selected||view.commander.active);
    ring.material.opacity=(command?.52:selected?.58:0)*Math.max(0,Math.min(1,(cam.dist-19)/46));
    ring.visible=!view.ceremony&&!cam.clean&&ring.material.opacity>0&&n>0;
    if(ring.visible){
      /* An ellipse band draped on the ground around the ranks. */
      const A=command?view.commander.radius*SCALE:Math.max(5.5,depth*.62+2.2),B=command?A:Math.max(8,span*.5+2.2),w=command?1.15:selected?.55:.4,arr=ring.geometry.attributes.position.array,segs=arr.length/6-1;
      for(let k=0;k<=segs;k++){
        const t=k/segs*Math.PI*2,c=Math.cos(t),s=Math.sin(t);
        for(let j=0;j<2;j++){
          const fa=c*(A-w*j),ra=s*(B-w*j),x=p.x+fx*fa+rx*ra,z=p.z+fz*fa+rz*ra,o=(k*2+j)*3;
          arr[o]=x;arr[o+1]=heightAt(x,z)+.16;arr[o+2]=z;
        }
      }
      ring.geometry.attributes.position.needsUpdate=true;
      ring.material.color.setHex(command?0xffc458:selected?0xffe08a:view.ally?0x8fe0b4:0xf0a090);
    }
    view.banner.position.set(p.x-fx*(depth*.5-1),heightAt(p.x-fx*(depth*.5-1),p.z-fz*(depth*.5-1))-.1,p.z-fz*(depth*.5-1));
    view.flag.rotation.y=Math.atan2(-right.z,right.x);
    view.banner.visible=n>0;
    for(let i=0;i<view.wings.length;i++){
      const wing=view.wings[i];
      wing.visible=n>=60&&span>23&&!rout;
      if(!wing.visible)continue;
      const across=(i-.5)*span*.69,back=depth*(u.formation==='wedge'?.34:.19);
      const x=p.x-fx*back+rx*across,z=p.z-fz*back+rz*across;
      wing.position.set(x,heightAt(x,z)-.06,z);
      wing.rotation.y=view.flag.rotation.y+.16*Math.sin(time*1.7+i*3.1+view.seed);
    }
    return {p,span,depth,n,spots,fx,fz,rx,rz,walking,fighting};
  }

  // The Worker owns the volley. Give each archer a slightly different
  // draw within it and rotate the hand onto the ballistic launch vector.
  const flights=[],direction=new T.Vector3(),origin=new T.Vector3();
  function sight(view,dt){
    const u=view.state,target=units.get(u.mark)?.state;
    if(!target||!u.firing||u.drawAt==null)return;
    const rank=battleRanks(target),cx=(target.x-50)*SCALE,cz=(target.y-50)*SCALE;
    const fx=Math.cos(target.heading),fz=Math.sin(target.heading);
    const travel=Math.min(3.4,Math.max(.24,Math.hypot(target.x-view.x,target.y-view.y)*SCALE/62));
    const lead=(target.pace||0)*travel;
    for(const a of view.actors){
      a.draw=(combatTime-u.drawAt)/troops.drawPeriod+(a.seed-.5)*.142;
      const offset=a.seed*573.34+3*Math.floor(a.draw);
      const lateral=(hash(offset)-.5)*rank.span,depth=(hash(offset+10)-.5)*rank.depth;
      const x=cx+fx*(depth+lead)-fz*lateral,z=cz+fz*(depth+lead)+fx*lateral;
      const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz);
      const angle=a.h-Math.atan2(dz,dx),yaw=Math.atan2(Math.sin(angle),Math.cos(angle));
      const vy=(heightAt(x,z)+.05-a.y-1.511*a.scale)/travel+4.905*travel;
      const pitch=Math.atan2(vy,d/travel);
      const k=1-Math.exp(-dt*17);
      a.aimYaw+=(Math.max(-.56,Math.min(.56,yaw))-a.aimYaw)*k;
      a.elevation+=(Math.max(-.27,Math.min(.39,pitch))-a.elevation)*k;
      a.range=d;a.flight=travel;
    }
  }
  // Distance is measured in world metres. Project onto the camera's right
  // axis, so turning around also swaps the apparent sides of the fighting.
  const sounds=['volley','hooves','steel','clop','haft','glance','cleave'].map(name=>({name,level:0,pan:0}));
  const [volleySound,hoofSound,metalSound]=sounds;
  const duelSound=Object.fromEntries(sounds.map(s=>[s.name,s]));
  function soundAt(cue,p,strength=1){
    const dx=p.x-camera.position.x,dz=p.z-camera.position.z;
    const dy=(p.y??0)-camera.position.y;
    const d=Math.sqrt(dx*dx+dy*dy+dz*dz);
    const far=cue===metalSound?135:360;
    const level=(1-d/far)*strength;
    // A distant group appearing earlier in the roster must not drown out
    // the rider being followed. Keep the loudest event of each type.
    if(level<=cue.level)return;
    const right=camera.matrixWorld.elements;
    cue.pan=(right[0]*dx+right[2]*dz)/Math.max(5,d)*1.45;
    cue.level=level;
  }
  function launch(view,info,now,dt){
    if(!dt||!info.n||view.fight<.47)return;
    const before=flights.length;
    const step=Math.max(1,Math.ceil(info.n/84));
    for(let i=0;i<info.n;i+=step){
      const a=view.actors[i],r=a.rig;
      if(!a.flight||a.shoot<.5)continue;
      const cycle=a.draw-.69;
      const age=(cycle-Math.floor(cycle))*troops.drawPeriod;
      if(age>=dt)continue;
      const duration=a.flight;
      const horizontal=Math.hypot(r.bowDir.x,r.bowDir.z);
      const speed=a.range/Math.max(.1,horizontal*duration);
      const shaft=.864*a.scale;
      origin.copy(r.nock).addScaledVector(r.bowDir,shaft);
      flights.push({side:a.side,x:origin.x,y:origin.y,z:origin.z,vx:r.bowDir.x*speed,vz:r.bowDir.z*speed,
        vy:r.bowDir.y*speed,at:now-age,duration,shaft,linger:hash(a.seed*383+Math.floor(cycle))<.35?6:0});
    }
    if(flights.length>before)soundAt(volleySound,info.p);
    if(flights.length>900)flights.splice(0,flights.length-900);
  }
  const arrowStart=new T.Vector3(),arrowTip=new T.Vector3(),arrowHit=new T.Vector3();
  function arrowPoint(s,t,out){
    return out.set(s.x+t*s.vx,s.y+t*(s.vy-4.905*t),s.z+t*s.vz);
  }
  function stepArrows(now,dt){
    let count=0;
    for(const shot of flights){
      const age=now-shot.at;
      if(age>shot.duration+shot.linger+dt)continue;
      if(shot.pin){
        if(!shot.pin.actor.live||age>shot.duration)continue;
        troops.rig.pinned(shot.pin,arrowTip,direction);
      }else{
        const t=Math.min(age,shot.duration),last=Math.max(0,age-dt);
        arrowPoint(shot,t,arrowTip);
        const floor=heightAt(arrowTip.x,arrowTip.z);
        direction.set(shot.vx,shot.vy-9.81*t,shot.vz).normalize();
        if(last<t&&arrowTip.y<floor+4.4){
          arrowPoint(shot,last,arrowStart);
          const hit=troops.rig.intercept(motion,shot.side,arrowStart,arrowTip,dt,arrowHit);
          if(hit){
            // A blocked arrow follows the shield even when the wielder
            // turns. Other hits end the flight and trigger a flinch.
            if(!hit.at)continue;
            shot.pin=hit;shot.duration=age+1.7+1.3*hit.actor.seed;
            troops.rig.pinned(hit,arrowTip,direction);
          }
        }
        if(!shot.pin&&(arrowTip.y<=floor+.06||age>=shot.duration)){
          shot.duration=t;arrowTip.y=floor-.08;
          if(age>=t+shot.linger)continue;
        }
      }
      dummy.quaternion.setFromUnitVectors(UP,direction);
      dummy.position.copy(arrowTip).addScaledVector(direction,-shot.shaft);
      dummy.scale.setScalar(shot.shaft/.945);dummy.updateMatrix();arrows.setMatrixAt(count,dummy.matrix);
      flights[count++]=shot;
    }
    flights.length=count;arrows.count=count;
    if(count)arrows.instanceMatrix.needsUpdate=true;
  }

  // A few short-lived chips at the point on the blade. Only metal
  // contact close to the camera emits a glint, never a near miss.
  function makeGlints(){
    const count=144,items=Array.from({length:count},()=>({life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0}));
    const geo=new T.BufferGeometry(),positions=new Float32Array(count*6),colors=new Float32Array(count*6);
    const attr=data=>new T.BufferAttribute(data,3).setUsage(T.DynamicDrawUsage);
    geo.setAttribute('position',attr(positions));geo.setAttribute('color',attr(colors));
    const mesh=new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true,transparent:true,
      depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
    mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
    let next=0;
    function hit(a,b,p,part,force,foley){
      if(foley){
        for(const [cue,gain] of foley)soundAt(duelSound[cue],p,gain);
        return;
      }
      if(force<.43||part==='mount')return;
      const metal=part==='parry'||part==='armour';
      if(metal||part==='shield')soundAt(metalSound,p,Math.min(1,force)*(metal?1:.54));
      if(a.duel||a.tight>.69||camera.position.distanceToSquared(p)>55*55)return;
      const key=a.seed*375.61+a.serial*31.43;
      if(!metal&&hash(key)<.59)return;
      const count=part==='parry'?7:metal?4:2;
      for(let i=0;i<count;i++){
        const k=items[next++%items.length];
        const theta=hash(key+3.5*i)*Math.PI*2,speed=force*(.72+hash(key+i+1)*1.97);
        k.life=.056+hash(key*2-i)*.079;k.age=0;
        k.x=p.x;k.y=p.y;k.z=p.z;
        k.vx=-.7*a.fx+Math.cos(theta)*speed;k.vz=-.7*a.fz+Math.sin(theta)*speed;
        k.vy=hash(key-2*i)*2.21-.85;
      }
    }
    function step(dt){
      let n=0;
      for(const k of items){
        if(k.life<=0)continue;
        const t=k.age,f=Math.max(0,1-t/k.life);
        const x=k.x+k.vx*t,y=k.y+t*(k.vy-4.91*t),z=k.z+k.vz*t;
        const len=.022*f;
        positions[n]=x;positions[n+1]=y;positions[n+2]=z;
        positions[n+3]=x+k.vx*len;positions[n+4]=y+(k.vy-t*9.82)*len;positions[n+5]=z+k.vz*len;
        colors[n]=.81*f;colors[n+1]=.29*f;colors[n+2]=.045*f;
        colors[n+3]=2.7*f;colors[n+4]=1.73*f;colors[n+5]=.59*f;
        n+=6;k.age+=dt;if(k.age>k.life)k.life=0;
      }
      mesh.visible=!!n;
      if(n){
        geo.setDrawRange(0,n/3);
        geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;
      }
    }
    return {hit,step,reset(){for(const k of items)k.life=0}};
  }

  function emitDust(view,info,dt){
    if(!dt||!info.n||deploying&&!view.ceremony)return;
    const d=dust.userData;
    for(const a of view.actors){
      const r=a.rig;
      if(!r.down)continue;
      const foot=31-Math.clz32(r.down),anchor=r.anchors[foot];
      if(view.ceremony&&a.leader){
        // Each step is a single clop. The long cavalry recording keeps
        // playing through the bind if used for a one-horse start.
        const touch=Math.min(.9,.33+.22*a.speed+.16*(foot<2));
        soundAt(duelSound.clop,anchor,touch);
      }
      if(a.speed<.87)continue;
      // Fire on foot contact, including a sudden plant at the end of
      // a charge. Sample the background ranks to keep the fill cost low.
      const stride=Math.floor(fieldTime*7.83);
      const key=hash(stride+a.index*6.94+view.seed);
      if(!a.leader&&key>(a.near?.64:view.cav?.097:.029))continue;
      const x=anchor.x,z=anchor.z;
      const wind=hash(stride*4.73+a.index),power=Math.min(1,a.speed/(a.horse?10:5));
      if(terrain==='riverbank'&&Math.abs(x-riverX(z))<19&&riverLevel(z)>heightAt(x,z)){
        const distanceSq=(x-camera.position.x)**2+(z-camera.position.z)**2;
        if(distanceSq<85*85){
          nature.ford(x,z,fieldTime,(view.cav?1.:.64)*(.63+.37*power));
          const drops=distanceSq<24*24?(view.cav?9:6):3;
          for(let j=0;j<drops;j++){
            const i=d.next;d.next=(d.next+1)%d.n;
            const angle=(j*.618+wind)*Math.PI*2;
            const force=(.4+.52*hash(i*1.12))*(.61+power);
            d.pos[i*3]=x;d.pos[i*3+1]=riverLevel(z)+.039;d.pos[i*3+2]=z;
            d.vel[i*3]=Math.cos(angle)*force-a.vx*.056;
            d.vel[i*3+1]=1.16+force*(view.cav?1.48:1.12);
            d.vel[i*3+2]=Math.sin(angle)*force-a.vz*.056;
            d.life[i]=d.max[i]=2*d.vel[i*3+1]/9.81;
            d.size[i]=j===0?.168:.03+.047*hash(i+1);
            dust.geometry.attributes.spray.array[i]=1;
          }
        }
        continue;
      }
      if(weather==='细雨')continue;
      const i=d.next;d.next=(d.next+1)%d.n;
      dust.geometry.attributes.spray.array[i]=0;
      d.pos[i*3]=x;d.pos[i*3+1]=heightAt(x,z)+.071;d.pos[i*3+2]=z;
      d.vel[i*3]=.38-a.vx*.044;
      d.vel[i*3+1]=.24+.38*power;
      d.vel[i*3+2]=(wind-.5)*.62-a.vz*.044;
      d.life[i]=d.max[i]=.91+wind*.64+.49*power;
      d.size[i]=(view.cav?1.06:.49)*(.47+power)+wind*.32;
    }
  }
  function stepDust(dt){
    const d=dust.userData,pos=dust.geometry.attributes.position,alpha=dust.geometry.attributes.alpha,size=dust.geometry.attributes.size;
    for(let i=0;i<d.n;i++){
      if(d.life[i]<=0){alpha.array[i]=0;continue}
      d.life[i]-=dt;const t=Math.min(1,1-d.life[i]/d.max[i]);
      const drop=dust.geometry.attributes.spray.array[i];
      if(drop)d.vel[i*3+1]-=4.905*dt;
      for(let k=0;k<3;k++)d.pos[i*3+k]+=d.vel[i*3+k]*dt;
      if(drop)d.vel[i*3+1]-=4.905*dt;
      else d.vel[i*3+1]*=1-dt*.6;
      pos.array[i*3]=d.pos[i*3];pos.array[i*3+1]=d.pos[i*3+1];pos.array[i*3+2]=d.pos[i*3+2];
      alpha.array[i]=drop?(1-t*t)*.96:Math.sin(Math.sqrt(t)*Math.PI)*.296;
      size.array[i]=d.size[i]*(drop?1.-.46*t:.3+t*2.1);
    }
    pos.needsUpdate=alpha.needsUpdate=size.needsUpdate=dust.geometry.attributes.spray.needsUpdate=true;
  }

  // Present the duel in the field's existing scene, shader programs and
  // instance buffers. Preserve the tactical camera and formation clock.
  function switchDuel(enabled){
    if(!!duelView===enabled)return false;
    if(enabled){
      duelView=battleDuelScene(units,cam,camera,focus,heightAt,troops.rig,(v,u,time,dt)=>{
        const info=placeUnit(v,u,time,dt,false);
        if(v.cav)emitDust(v,info,dt);
      },glints.hit,()=>{dust.userData.life.fill(0);glints.reset()},sparks,nature.footing);
    }else{
      duelView.close();duelView=null;
    }
    for(const {mesh,body} of dead.values()){
      mesh.visible=!enabled;
      if(body)body.visible=!enabled;
    }
    arrows.visible=!enabled;
    // Fill the shaded side of the armour using the existing light rig,
    // without creating a new shader program on entering a duel.
    bounce.intensity=enabled?1.52:.89;
    if(enabled)bounce.position.set(-.26,.49,.97);
    else bounce.position.set(.98,.37,.46);
    dust.userData.life.fill(0);glints.reset();
    return true;
  }
  function frameUnits(groups){
    if(!groups.length)return;
    // Work in camera axes so F fits the ranks at either end of a rotated
    // line or marching column, including every company in a selection.
    const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw);
    let left=Infinity,right=-Infinity,front=-Infinity,back=Infinity;
    for(const u of groups){
      const p=toWorld(u.x,u.y),f=battleRanks(u),angle=u.heading+cam.yaw;
      const across=Math.abs(Math.sin(angle)),along=Math.abs(Math.cos(angle));
      const x=-p.x*c+p.z*s,z=p.x*s+p.z*c;
      const rx=(f.span*across+f.depth*along)*.5,rz=(f.depth*across+f.span*along)*.5;
      left=Math.min(left,x-rx);right=Math.max(right,x+rx);
      front=Math.max(front,z+rz);back=Math.min(back,z-rz);
    }
    const span=right-left,depth=front-back,x=(left+right)*.5,z=(front+back)*.5;
    const d=Math.max(38,span*1.38/camera.aspect+depth*.55,depth*1.52+18);
    cam.focusAt(-x*c+z*s,x*s+z*c,d,true);
  }
  function focusUnit(u){
    if(!u)return;
    if(u.type&&cam.dist<19)return frameUnits([u]);
    const p=toWorld(u.x,u.y);
    cam.focusAt(p.x,p.z,null,!!u.type);
  }

  function renderArmy(dt,battle,selection,switched){
    cam.step(dt);
    if(!cam.tracking)dressCamera();
    const speed=battle?.phase==='deployment'?1:(battle?.speed??1);
    dt*=speed;
    if(battle&&!deploying&&dt>0){
      const elapsed=battle.elapsed||0,drift=elapsed-combatTime-.102*speed;
      const last=combatTime;
      if(drift>1.1*speed)combatTime=elapsed-.102*speed;
      else if(combatTime>0||drift>0)combatTime=Math.min(elapsed,combatTime+dt*(1+Math.max(-.14,Math.min(.14,drift*3))));
      // After a long tab suspension sample the current army once.
      // Never run seconds of collision passes on the first frame back.
      dt=Math.min(.1*speed,Math.max(0,combatTime-last));
    }
    fieldTime+=dt;
    const time=fieldTime;troops.clock.value=time;
    if(battle){
      motion.begin();
      for(const view of units.values())gather(view,motion,dt,combatTime,deploying);
      motion.step(dt,combatTime,deploying);
      for(const a of motion.bodies){
        a.y=heightAt(a.x,a.z);
        a.signal=a.leader&&a.castAt!=null?Math.min(1,Math.max(0,(combatTime-a.castAt)/1.6)):0;
        a.near=!!a.leader||(a.x-camera.position.x)**2+(a.z-camera.position.z)**2<24*24;
      }
      if(dt)for(const view of units.values())if(view.kind==='archer')sight(view,dt);
      if(switched||dt||!motion.bodies[0]?.rig)troops.rig.update(motion.bodies,time,dt,heightAt,glints.hit);
      subject=null;
      if(cam.tracking)trackFront(dt);
      for(const view of units.values()){
        const u=view.state;
        const info=placeUnit(view,u,time,dt,selection?.has(u.id));
        view.span=info.span;view.depth=info.depth;
        if(dt&&!deploying&&view.cav&&info.n&&info.walking)
          soundAt(hoofSound,info.p,Math.min(1,view.speed/6));
        emitDust(view,info,dt);
        if(u.firing&&u.type==='archer')launch(view,info,time,dt);
      }
      stepArrows(time,dt);
      if(dt&&!cam.user&&!cam.held&&battle.phase==='battle'){
        const live=battle.groups.filter(u=>u.side===battle.playerSide&&u.count>0);
        if(live.length){
          const cx=live.reduce((n,u)=>n+u.x,0)/live.length,cy=live.reduce((n,u)=>n+u.y,0)/live.length;
          const p=toWorld(cx,cy);focus.x+=(p.x-focus.x)*.012;focus.z+=(p.z-focus.z)*.012;
        }
      }
    }
    return dt;
  }

  return {
    prepare,
    async warm(){
      if(post)await post.warm(scene,camera);
      else await renderer.compileAsync(scene,camera);
    },
    async firstFrame(battle){
      this.render(performance.now()/1000,0,battle,true);
      // The renderer queues uploads and draw calls. Wait for this batch
      // alone, without blocking the UI thread on gl.finish().
      const fence=context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(!fence)throw Error('无法准备战场画面');
      context.flush();
      try{
        let status;
        do{
          await nextFrame();
          status=context.clientWaitSync(fence,0,0);
        }while(status===context.TIMEOUT_EXPIRED);
        if(status===context.WAIT_FAILED)throw Error('战场画面准备失败');
      }finally{context.deleteSync(fence)}
    },
    get ready(){return ready},
    useKernel(kernel){
      // A restored save or a drill restart may have the same battle ID.
      // Rebuild all actor identities when the state arena changes.
      battleId=null;
      motion=createBattleMotion(kernel,error=>{
        canvas.dataset.motion='js';
        console.warn('单兵模拟回退到 JavaScript',error);
      });
      canvas.dataset.motion=motion.backend;
      troops.rig.useKernel(kernel,error=>{
        canvas.dataset.legs='js';
        console.warn('步态计算回退到 JavaScript',error);
      });
      canvas.dataset.legs=troops.rig.backend;
    },
    controls:cam,
    get tracking(){return cam.tracking},
    get atFront(){return cam.slot===0},
    get distance(){return cam.dist},
    get trees(){return nature.trees},
    elevation(x,y){return heightAt((x-50)*SCALE,(y-50)*SCALE)},
    get overview(){return {...toSim(focus.x,focus.z),yaw:cam.yaw,pitch:cam.pitch,dist:cam.dist}},
    visibleArea(){return cam.footprint().map(p=>toSim(p.x,p.z))},
    inspectUnit,
    stepSoldier(step){
      const n=units.get(cam.tracking)?.spots?.front.length;
      if(n){cam.slot=(cam.slot+step+n)%n;cam.member=null}
    },
    clean(on){cam.clean=on},
    resize(w,h){
      if(w===width&&h===height)return;
      width=w;height=h;renderer.setSize(w,h,false);cam.resize(w,h);
      post?.setSize();
      dust.material.uniforms.scale.value=h*renderer.getPixelRatio()/(2*Math.tan(camera.fov*Math.PI/360));
    },
    visible(value){canvas.style.display=value?'block':'none';if(!value){switchDuel(false);cam.cancel();cam.clean=false;cam.tracking=null}},
    point:groundPoint,
    home(battle){cam.home(battle?.playerSide,battle?.phase==='deployment')},
    reorient(battle){
      cam.cancel();
      if(cam.tracking){
        cam.manual=false;cam.member=null;
      }else{
        cam.yaw=battle.playerSide==='d'?-Math.PI/2:Math.PI/2;
        cam.pitch=cam.dist<16?.16:camera.aspect<.9?.84:.46;
        dressCamera();
      }
    },
    focusUnit,frameUnits,
    project(sx,sy,lift=7.4){
      const p=toWorld(sx,sy),v=new T.Vector3(p.x,heightAt(p.x,p.z)+lift,p.z).project(camera);
      return {x:(v.x*.5+.5)*width,y:(-v.y*.5+.5)*height,visible:v.z>-1&&v.z<1&&Math.abs(v.x)<1&&Math.abs(v.y)<1};
    },
    sync(battle,selection,preview){
      if(!ready||!battle)return;
      if(battle.id!==battleId){
        switchDuel(false);
        battleId=battle.id;fieldTime=combatTime=battle.elapsed||0;nature.reset();dust.userData.life.fill(0);flights.length=0;
        troops.rig.reset();glints.reset();
        for(const {mesh,body} of dead.values())for(const m of [mesh,body]){
          if(m){scene.remove(m);m.geometry.dispose();m.dispose()}
        }
        dead.clear();
        for(const view of units.values())dropUnit(view);
        units.clear();
      }
      if(battle.terrain!==terrain)rebuildTerrain(battle.terrain);
      weather=battle.weather||'晴';rain.visible=weather==='细雨';
      const wet=rain.visible;
      troops.wetness.value=skyUniforms.wet.value=wet?1:0;
      scene.fog.color.setHex(wet?0x9ba8b0:0xb7c5cc);
      const pullback=Math.max(0,cam.dist-315);
      scene.fog.near=(wet?16:84)+pullback;
      const rainRange=525+Math.min(255,Math.max(0,cam.dist-60));
      scene.fog.far=(wet?rainRange:1200)+pullback;
      sun.color.setHex(wet?0xd2dfef:0xffd59a);sun.intensity=wet?.84:4.36;
      hemi.intensity=duels.active(battle)?1.62:wet?1.24:1.38;
      if(post){post.grade.uSat.value=wet?.81:.96;post.grade.uWarm.value=wet?.06:.52}
      deploying=battle.phase==='deployment';
      nature.deployment(deploying&&!duels.active(battle)&&!cam.clean&&cam.dist>22?(battle.playerSide==='a'?1:-1):0);
      const seen=new Set(),looks={a:sideLook(battle,'a'),d:sideLook(battle,'d')};
      for(const u of battle.groups){
        seen.add(u.id);
        const commander=battle.commanders?.[u.side];
        let view=units.get(u.id);if(!view)view=makeUnit(u,looks[u.side],commander);
        view.commander=commander;
        capture(view,u,battle.elapsed||0,deploying);view.unit=u;
      }
      for(const [id,view] of units)if(!seen.has(id)){dropUnit(view);units.delete(id)}
      previewOrder(duels.active(battle)?null:preview,selection);
      this.selection=selection;
    },
    render(time,dt,battle,prime=false){
      if(!ready)return;
      dt=Math.min(.1,dt||.016);
      const switched=switchDuel(duels.active(battle));
      if(duelView){
        if(battle.duel.paused)dt=0;
        else if(battle.duel.replay)dt*=battle.duel.rate;
        time=duelView.update(battle.duel,dt,dressCamera,prime);
        troops.clock.value=time;
      }else{
        dt=renderArmy(dt,battle,this.selection,switched);time=fieldTime;
      }
      for(const cue of sounds)if(cue.level>0){
        if(!prime&&dt)HanAudio.play(cue.name,cue.level,cue.pan);
        cue.level=0;
      }
      stepDust(dt);glints.step(dt);
      if(post)post.grade.uFocus.value=cam.dist;
      sky.position.copy(camera.position);skyUniforms.time.value=time;
      nature.frame(time,camera,focus,SUN,weather==='细雨'?1:0);
      // Include zero-count batches once. Three uploads their buffers
      // even when the opening camera has no soldiers at that distance.
      const warm=prime?[]:null;
      if(warm)for(const view of units.values())for(const group of view.batches){
        for(const m of [group.man,group.body,group.gear,group.horse,group.mount]){
          if(!m)continue;
          warm.push(m);m.visible=true;m.frustumCulled=false;
        }
      }
      try{if(post)post.render(scene,camera);else renderer.render(scene,camera)}
      finally{if(warm)for(const m of warm){m.visible=m.count>0;m.frustumCulled=true}}
    },
    dispose(){
      disposed=true;ready=false;
      for(const ranks of [models.infantry,models.archers])if(ranks)for(const level of Object.values(ranks))level.dispose();
      for(const t of Object.values(maps))t.dispose();
      sparks?.dispose();models.horse?.dispose();models.arms?.dispose();post?.dispose();troops.rig.texture.dispose();troops.rig.rest.dispose();renderer.dispose();
    }
  };
}
