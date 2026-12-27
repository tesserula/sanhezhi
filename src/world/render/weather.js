// SPDX-License-Identifier: MPL-2.0
/* All distances on the world map are in km. Weather cells follow world
 * coordinates. Only the nearby precipitation volume follows the eye. */
(function(root,T){
  'use strict';
  const {clamp,mix,smooth,random}=HanWorld;
  const {step}=HanWeather;
  const presets=[null,...Object.keys(HanWeather.kinds)];
  function preview(kind){
    const cold=kind==='snow'||kind==='blizzard';
    const wet=kind==='rain'||kind==='snow'?.38:kind==='shower'||kind==='blizzard'?.94:0;
    return HanWeather.describe({cloud:wet?1:kind==='cloud'?.61:kind==='overcast'?.95:kind==='fog'?.76:0,wet,
      temperature:cold?-5:21,haze:kind==='dust'?.93:kind==='fog'?-.91:0,
      windX:kind==='dust'?.84:cold?.18:.41,windZ:.16});
  }

  // One texel per node. The wide camera borrows the near-camera
  // reflection sampler on the terrain only (see landscape.js).
  function field(ctx,engine){
    const {west,east,north,south}=ctx.geo.outer;
    const x0=Math.floor(west/step)-1,z0=Math.floor(north/step)-1;
    const cols=Math.ceil(east/step)-x0+2,rows=Math.ceil(south/step)-z0+2;
    // Alternate two hours in the halves of one texture. A pan during an
    // hourly fade fills any missing cells in both snapshots.
    const bytes=new Uint8Array(cols*rows*8),filled=[];
    const map=new T.DataTexture(bytes,cols,rows*2);
    map.magFilter=map.minFilter=T.LinearFilter;
    map.generateMipmaps=false;
    ctx.uniforms.weatherGrid={value:map};
    ctx.uniforms.weatherRect={value:new T.Vector4(.5-x0,.5-z0,1/cols,.5/rows)};
    ctx.uniforms.weatherFrame={value:0};
    function fill(hour){
      const {w,h}=ctx.size();
      let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
      for(const x of [0,w])for(const y of [0,h]){
        const p=ctx.unproject(x,y,false,0);
        if(p.sky){
          const {x,z,width}=ctx.view;
          const r=ctx.cam.far+width;
          left=x-r;right=x+r;top=z-r;bottom=z+r;
          continue;
        }
        left=Math.min(left,p.x);top=Math.min(top,p.z);
        right=Math.max(right,p.x);bottom=Math.max(bottom,p.z);
      }
      left=clamp(Math.floor(left/step)-x0-2,0,cols-1);
      top=clamp(Math.floor(top/step)-z0-2,0,rows-1);
      right=clamp(Math.ceil(right/step)-x0+2,0,cols-1);
      bottom=clamp(Math.ceil(bottom/step)-z0+2,0,rows-1);
      const slot=hour%2;
      const old=filled[slot]?.hour===hour?filled[slot]:null;
      if(old&&old.left<=left&&old.right>=right&&old.top<=top&&old.bottom>=bottom)return;
      // Extra cells let the camera pan without rebuilding the field.
      left=Math.max(0,left-5);right=Math.min(cols-1,right+5);
      top=Math.max(0,top-5);bottom=Math.min(rows-1,bottom+5);
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        if(old&&i>=old.left&&i<=old.right&&j>=old.top&&j<=old.bottom)continue;
        const v=engine.node(i+x0,j+z0,hour),k=(i+(j+slot*rows)*cols)*4;
        bytes[k]=Math.round(v.cloud*255);bytes[k+1]=Math.round(v.wet*255);
        bytes[k+2]=Math.round(clamp((v.temperature+40)/96,0,1)*255);
        bytes[k+3]=Math.round((.5+.5*v.haze)*255);
      }
      filled[slot]={hour,left,top,right,bottom};map.needsUpdate=true;
    }
    return (hour,blend)=>{
      fill(hour);
      if(blend<1)fill(hour-1);
      ctx.uniforms.weatherFrame.value=hour%2?blend:1-blend;
    };
  }

  // Seed in a periodic, world-oriented box. Subtract the eye in double
  // precision on the CPU, so flakes never jitter thousands of km west.
  // A projected velocity determines the length and angle of each streak.
  function precipitation(ctx){
    const {scene,cam,uniforms}=ctx;
    const max=17000,rand=random(1429),data=Float32Array.from({length:max*4},rand);
    const geo=new T.InstancedBufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
    geo.setAttribute('seed',new T.InstancedBufferAttribute(data,4));
    geo.setIndex([0,1,2,0,2,3]);
    const u={clock:uniforms.clock,night:uniforms.night,mirrorPass:uniforms.mirrorPass,
      offset:{value:new T.Vector3()},radius:{value:0},airflow:uniforms.localWind,travel:{value:new T.Vector2()},
      screen:{value:new T.Vector2()},fall:{value:new T.Vector3()}};
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,depthTest:true,uniforms:u,
      vertexShader:`
        attribute vec4 seed;
        uniform vec3 offset,fall;
        uniform vec2 screen,airflow,travel;
        uniform float clock,radius,mirrorPass;
        varying vec2 corner;
        varying float alpha,ice,sand;
        void main(){
          float f=seed.w;
          sand=step(fall.y+fall.x,fract(f*59.61));
          ice=(1.-sand)*step(fall.x,fract(f*59.61));
          float streak=1.-sand-ice;
          vec3 drift=vec3(airflow.x,-1.,airflow.y);
          float push=.32+ice*.76+sand*1.34;
          drift.xz*=push;
          drift.y=-streak-.16*ice+.017*sand;
          float t=clock*(.72+f*.46);
          vec3 world=seed.xyz*2.;
          world.y+=drift.y*t;
          world.xz+=travel*push;
          world.xz+=.046*ice*vec2(sin(t*1.66+f*12.),cos(t*.85+f*37.));
          world.y+=sand*.058*sin(f*44.+t*1.14);
          vec3 p=mod(world-offset,2.)-1.;
          vec3 eye=mat3(viewMatrix)*p;
          float z=-eye.z;
          if(z<=.012||length(p)>1.06||mirrorPass>.5){
            gl_Position=vec4(2.,2.,2.,1.);alpha=0.;return;
          }
          vec4 clip=projectionMatrix*vec4(eye*radius,1.);
          vec3 speed=mat3(viewMatrix)*drift;
          vec2 lane=(speed.xy+eye.xy*speed.z/z)*vec2(projectionMatrix[0][0]*screen.x,projectionMatrix[1][1]*screen.y);
          vec2 along=normalize(lane+vec2(.001));
          vec2 across=vec2(along.y,-along.x);
          float size=clamp(.52/(z+.08),.62,2.7)*(.64+f*.68);
          float r=mix(.59+size*.22,size*(1.83+.35*sand),1.-streak);
          float len=r+streak*clamp(length(lane)*(.003+.003*f)/z,.3,21.);
          clip.xy+=2.*clip.w*(across*r*position.x+along*len*position.y)/screen;
          gl_Position=clip;
          corner=position.xy;
          alpha=(1.-smoothstep(.69,1.0,length(p)))*smoothstep(.05,.23,z)*fall.z;
          alpha*=mix(.31,.84,ice)*(.68+f*.43);
        }
      `,
      fragmentShader:`
        uniform float night;
        varying vec2 corner;
        varying float alpha,ice,sand;
        void main(){
          float shape=mix((1.-abs(corner.x))*(1.-corner.y*corner.y),
            1.-smoothstep(.12,1.,length(corner)),ice+sand);
          vec3 color=mix(vec3(.69,.82,.92),vec3(1.),ice);
          color=mix(color,vec3(.86,.56,.24),sand);
          gl_FragColor=vec4(color*mix(vec3(1.),vec3(.21,.32,.52),night),alpha*shape);
          #include <colorspace_fragment>
        }
      `
    });
    const mesh=new T.Mesh(geo,material);
    mesh.name='雨雪与风沙';mesh.frustumCulled=false;mesh.renderOrder=121;scene.add(mesh);
    let last=uniforms.clock.value,previousRadius=0;
    const eye=new T.Vector3(),displacement=new T.Vector3();
    return local=>{
      const {rain,snow,dust}=local;
      const power=rain+snow+dust;
      const weight=(1-smooth(3.4,12,ctx.view.width))*smooth(.026,.26,power);
      mesh.visible=weight>.01;
      if(!mesh.visible){previousRadius=0;return}
      const radius=Math.max(cam.near*5,Math.min(.108,Math.max(.019,ctx.distance*.34)));
      const {w,h}=ctx.size();
      u.radius.value=radius;
      // Integrate eye displacement at the current scale. Dividing the
      // absolute continental position by a changing radius would shuffle
      // every particle during even the smallest zoom.
      const offset=u.offset.value;
      if(previousRadius){
        displacement.subVectors(cam.position,eye);
        offset.addScaledVector(displacement,2/(radius+previousRadius));
      }else offset.copy(cam.position).multiplyScalar(1/radius);
      offset.x%=2;offset.y%=2;offset.z%=2;
      eye.copy(cam.position);previousRadius=radius;
      // Integrate wind instead of multiplying the current heading by the
      // age of the tab. Each particle family wraps over 100 box radii.
      const now=uniforms.clock.value;
      const travel=u.travel.value.addScaledVector(u.airflow.value,clamp(now-last,0,.25));
      travel.x%=100;travel.y%=100;last=now;
      u.screen.value.set(w,h);
      u.fall.value.set(rain/power,snow/power,weight);
      geo.instanceCount=Math.min(max,Math.round(1620+9950*power+6480*snow));
    };
  }

  function install(ctx){
    const {view,geo,scene,uniforms,sun,sky}=ctx;
    const engine=HanWeather.create(geo),grid=field(ctx,engine);
    const localAir=new T.Vector4(),point=new T.Vector4(),tone=new T.Color();
    Object.assign(uniforms,{localAir:{value:localAir},localWind:{value:new T.Vector2()},weatherPoint:{value:point},
      weatherMap:{value:1},weatherShift:{value:new T.Vector2()},useGrid:{value:0}});
    const silver=new T.Color(0xc6d1d6),ochre=new T.Color(0xd9ad72);
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let hour,lastX,lastZ,current,previous,fade=0,started,particles,fixed=null;
    let near,far;
    function setPreview(kind){
      if(!presets.includes(kind))return;
      fixed=kind?preview(kind):null;
      ctx.mirror.invalidate(true);
    }
    function setRange(a,b){near=a;far=b}
    function update(){
      const {x,z,width}=view;
      // Cycle through the equivalent day in each 90-day season only
      // while sightseeing. Four clicks return to the exact saved hour.
      const seasons='春夏秋冬';
      const offset=ctx.scenic?(seasons.indexOf(ctx.lighting.season)-seasons.indexOf(ctx.game.season)+4)%4:0;
      const next=HanWeather.time(ctx.game)+offset*90*24;
      if(hour!==next){
        previous=hour;
        const speed=ctx.game.speed;
        fade=hour+1===next&&speed?Math.min(width<280?900:1540,1800/speed):0;
        started=performance.now();hour=next;
        current=null;
      }
      if(!ctx.game.speed||ctx.scenic||reduced.matches||(!api.mapVisible&&width>=280))fade=0;
      const useFixed=ctx.scenic&&fixed;
      if(!current||lastX!==x||lastZ!==z){
        current=engine.sample(x,z,hour);
        lastX=x;lastZ=z;
      }
      let local=useFixed||current;
      let blend=1;
      if(fade&&!useFixed){
        blend=smooth(0,fade,performance.now()-started);
        if(blend===1)fade=0;
        else{
          const a=engine.sample(x,z,previous);
          const lerp=k=>mix(a[k],current[k],blend);
          local=HanWeather.describe({cloud:lerp('cloud'),wet:lerp('wet'),haze:lerp('haze'),
            temperature:lerp('temperature'),windX:lerp('windX'),windZ:lerp('windZ')},geo.base(x,z));
        }
      }
      api.local=local;
      const {cloud,wet,dust,fog,haze,frost,snow}=local;
      const close=1-smooth(14,148,width);
      const on=api.mapVisible&&!useFixed;
      uniforms.weatherMap.value=on?1:0;
      uniforms.useGrid.value=width>16&&!useFixed?1:0;
      if(uniforms.useGrid.value)grid(hour,blend);
      // Preserve precision and repeat every 256 noise texels even for
      // campaign years in the hundreds.
      const dt=hour+blend-1;
      uniforms.weatherShift.value.set((dt*.198)%256,(-dt*.052)%256);
      point.set(cloud,wet,(local.temperature+40)/96,.5+.5*haze);
      localAir.set(cloud,wet,haze,snow).multiplyScalar(close);
      uniforms.localWind.value.set(local.windX,local.windZ);

      // Lighting reapplies the clear-sky baseline each frame. Fog ranges
      // are the original camera-dependent distances, never accumulated.
      const night=uniforms.night.value;
      const shadow=clamp(.37*cloud+.45*wet+.44*fog+.58*dust,0,.86)*close;
      const mist=clamp(.11*cloud+.49*wet+fog*.98+dust*.88,0,.99)*close;
      sun.intensity*=1-shadow;
      sky.intensity*=1+.18*shadow;
      tone.setHex(0x92a5b4).lerp(silver,Math.max(snow,fog))
        .lerp(ochre,dust).multiplyScalar(1-.8*night);
      scene.fog.color.lerp(tone,Math.min(1,shadow*.85+mist*.41));
      scene.background.lerp(scene.fog.color,mist);
      scene.fog.near=near*(1-.72*mist);
      scene.fog.far=mix(far,ctx.distance*1.15,Math.pow(mist,.71)*.97);
      uniforms.winter.value=Math.max(uniforms.winter.value*frost,frost*(.24+.76*snow));
      if(!particles&&width<12&&(wet>.026||dust>.026))particles=precipitation(ctx);
      particles?.(local);
    }
    const api={engine,update,setRange,setPreview,presets,mapVisible:true,
      get natural(){return current},get preview(){return fixed?.kind||null},get hour(){return hour},get transitioning(){return !!fade}};
    return api;
  }
  // The grid stores sea-level temperatures. Resolve the rain/snow line
  // per terrain fragment so a ridge can be white above a wet valley.
  const vertex=`
    varying vec4 airColumn;
    uniform vec4 weatherRect,weatherPoint;
    uniform sampler2D mirrorImage;
    uniform float useGrid,weatherFrame;
    vec4 airAt(vec2 km,float span){
      if(useGrid<.5)return weatherPoint;
      vec2 uv=(km/${step.toFixed(1)}+weatherRect.xy)*weatherRect.zw;
      uv.y=clamp(uv.y,.5*weatherRect.w,.5-.5*weatherRect.w);
      vec2 layer=vec2(0.,.5);
      vec4 current=textureLod(mirrorImage,uv+layer*step(1.,weatherFrame),0.);
      if(weatherFrame>0.&&weatherFrame<1.)current=mix(current,textureLod(mirrorImage,uv+layer,0.),weatherFrame);
      return mix(weatherPoint,current,smoothstep(16.,44.,span));
    }
  `;
  const fragment=`
    varying vec4 airColumn;
    uniform vec2 weatherShift;
    uniform float weatherMap;
    float surfaceTemp(float metres){return airColumn.b*96.-40.-max(0.,metres)*.0058;}
    // Raking light, blue rain curtains and pale high cloud. Warp several
    // scales of the existing repeating grain in map coordinates. The
    // phase advances with the campaign front rather than the frame rate.
    vec3 cloudDeck(vec3 base,vec2 km,float altitude,float span,float dark){
      float farAir=smoothstep(18.,114.,span)*weatherMap*(1.-.13*political);
      if(farAir<=.001)return base;
      float moisture=airColumn.g;
      float sand=max(0.,airColumn.a*2.-1.01);
      float mist=max(0.,.99-airColumn.a*2.);
      float cover=airColumn.r;
      vec2 p=km*.01042-weatherShift;
      vec4 billow=samples(p);
      vec4 cloud=samples(p*3.0+billow.xy*1.77);
      vec4 wisps=samples(p*8.0+cloud.zw*2.85);
      vec4 veil=samples(p*21.0+wisps.xy*3.3);
      float mass=dot(vec4(billow.r,cloud.g,wisps.a,veil.b),vec4(.32,.31,.23,.14));
      float frost=1.-smoothstep(-1.5,2.5,surfaceTemp(altitude));
      float edge=smoothstep(.34,.71,mass+.36*cover-.27);
      float shape=smoothstep(.16,.86,cover)*edge;
      float downpour=moisture*(.46+.54*edge);
      float shadow=smoothstep(.52,1.35,cover*.68+billow.r*.38+cloud.a*.37);
      float scatter=mist*(.22+.67*cloud.r+.21*wisps.g);
      float sunward=.39*(cloud.g-billow.g)+.18*(veil.r-veil.g);
      vec3 col=base*(1.-.25*shadow-.17*downpour);
      vec3 steel=mix(vec3(.097,.157,.235),vec3(.55,.65,.724),frost);
      col=mix(col,steel*(1.-.74*dark),downpour*.46);
      vec3 silver=mix(vec3(.68,.728,.741),vec3(.391,.474,.553),moisture*(1.-frost));
      silver+=sunward+.35*(mass-.5);
      float opacity=shape*(.09+.21*edge)+scatter*.39;
      col=mix(col,silver*(1.-.78*dark),min(.54,opacity));
      if(sand>.01){
        vec4 dune=samples(vec2(p.x,p.y*5.+p.x*1.8)+cloud.xy);
        float swath=.21+.47*dune.r+.21*wisps.y;
        col=mix(col,vec3(.687,.427,.171)*(.73+.43*veil.b)*(1.-.76*dark),sand*swath);
      }
      return mix(base,col,farAir);
    }
  `;
  root.HanWeatherRender={install,vertex,fragment};
})(window,THREE);
