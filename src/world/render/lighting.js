// SPDX-License-Identifier: MPL-2.0

/* Seasonal daylight and independent lighting studies for the scenic camera.
 * Shadow resolution is concentrated around the subject when the lens moves
 * in. A generous margin avoids rebuilding the map on every pan or rotation. */
(function(root,T){
  'use strict';
  const {smooth}=HanWorld;
  const states=[
    {title:'白昼',sun:0xffefd6,sky:0xd8e7ff,ground:0x97867a,power:3.62,fill:1.27,dir:[-.82,1.04,.57],fog:0xb1c1c3,air:0x87a2ac,lamps:0},
    {title:'晨曦',sun:0xffd2a0,sky:0xc4ddff,ground:0xa49a90,power:5.1,fill:1.56,dir:[.76,.069,-.65],fog:0xdac0aa,air:0xe7d3b6,lamps:.18},
    {title:'夕照',sun:0xffb06a,sky:0xc2c8f6,ground:0x8a7380,power:5.75,fill:1.42,dir:[-.68,.037,-.733],fog:0xdca482,air:0xffca91,lamps:.72},
    {title:'月夜',sun:0x88b8fa,sky:0x8098cb,ground:0x63596b,power:1.66,fill:.73,dir:[.18,.104,-.978],fog:0x51678b,air:0x334768,lamps:1}
  ];
  function create(ctx,mirror){
    const {view,sky,sun,scene,renderer,uniforms,geo}=ctx;
    let index=0,lastSeason,span=0,cx=0,cz=0;
    const direction=new T.Vector3();
    const across=new T.Vector3(),rise=new T.Vector3();
    function fit(force=false){
      const next=2**(Math.ceil(Math.log2(view.width*.99)*2)*.5);
      const pan=Math.hypot(view.x-cx,view.z-cz);
      if(!force&&span===next&&pan<next*.245)return;
      span=next;cx=view.x;cz=view.z;
      const center=sun.target.position.set(cx,geo.surface(cx,cz),cz);
      // Move by whole shadow texels, also in the vertical light-space
      // axis. Otherwise panning over a hill shifts every roof shadow.
      const {shadow}=sun;
      const pitch=2*span/shadow.mapSize.x;
      across.crossVectors(shadow.camera.up,direction).normalize();
      rise.crossVectors(direction,across);
      const snap=axis=>{
        const s=center.dot(axis);
        center.addScaledVector(axis,Math.round(s/pitch)*pitch-s);
      };
      snap(across);snap(rise);
      sun.position.copy(center).addScaledVector(direction,next*2.6);
      Object.assign(shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:span*.15,far:span*5.1});
      shadow.bias=-.000038;
      shadow.normalBias=pitch*(.17+.16*(1-smooth(.03,.44,direction.y)));
      shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;
      mirror.invalidate(true);
    }
    // Fixed scenic presets and campaign lighting feed the same materials.
    // Direction changes once an hour, so blending the sky doesn't invalidate
    // the shadow map every frame.
    const stops=[[0,3],[4,3],[6,1],[10,0],[14,0],[18,2],[20,3],[24,3]];
    const glow=[0,.38,.89,0],color=new T.Color(),vector=new T.Vector3();
    let targetHour=null,transition,afterglow=0;
    function mixHorizon(east,west,progress){
      const elevation=([x,y,z])=>Math.atan2(y,Math.hypot(x,z));
      return (1-progress)*elevation(east)+progress*elevation(west);
    }
    function apply(season,a,b,t,shadow,hour=null){
      const u=states[a],v=states[b],winter=season==='冬',autumn=season==='秋';
      const mix=(x,y)=>x+(y-x)*t;
      const blend=(out,x,y)=>out.setHex(x).lerp(color.setHex(y),t);
      const fog=k=>k===0&&winter?0xb9ccda:k===0&&autumn?0xd5c0a7:states[k].fog;
      uniforms.autumn.value=+autumn;uniforms.winter.value=+winter;uniforms.summer.value=+(season==='夏');
      uniforms.lamps.value=mix(u.lamps,v.lamps);uniforms.night.value=mix(+(a===3),+(b===3));
      afterglow=mix(glow[a],glow[b]);
      blend(sky.color,u.sky,v.sky);blend(sky.groundColor,u.ground,v.ground);
      sky.intensity=mix(u.fill,v.fill)*(winter?1.04:1);
      blend(sun.color,u.sun,v.sun);sun.intensity=mix(u.power,v.power)*(winter?.91:1);
       blend(scene.fog.color,fog(a),fog(b));
       // Aerial daylight is slightly less grey than the ground fog. This keeps
       // the sky/terrain seam soft without washing the map into one colour.
       scene.background.copy(scene.fog.color).lerp(sky.color,.18+smooth(900,3200,view.width)*.08);
      ctx.skyTone=t<.5?u.air:v.air;
      if(shadow){
        if(hour!==null&&hour>=6&&hour<=18){
          // Sweep around the southern sky. Interpolating two opposite
          // vectors used to put the 08:00 sun directly overhead.
          const progress=(hour-6)/12;
          const east=states[1].dir,west=states[2].dir;
          const a0=Math.atan2(east[0],east[2]),a1=Math.atan2(west[0],west[2]);
          const azimuth=a0+(a1-a0)*progress;
          const altitude=mixHorizon(east,west,progress)+.91*Math.sin(progress*Math.PI);
          const radius=Math.cos(altitude);
          direction.set(radius*Math.sin(azimuth),Math.sin(altitude),radius*Math.cos(azimuth));
        }else direction.fromArray(u.dir).lerp(vector.fromArray(v.dir),t).normalize();
        fit(true);
      }
    }
    function set(season,light=index){
      if(targetHour===null&&lastSeason===season&&light===index)return;
      targetHour=transition=null;lastSeason=season;index=light;
      apply(season,light,light,0,true);
    }
    function sample(hour,shadow){
      const end=stops.findIndex(([h])=>h>hour);
      const [start,a]=stops[end-1],[finish,b]=stops[end];
      const t=(hour-start)/(finish-start);
      apply(lastSeason,a,b,t,shadow,hour);
    }
    function cycle(season,hour,speed=0){
      // A whole day passes in one second during a council review. Hold
      // daylight for that preview instead of flashing through each night.
      if(speed===48)hour=12;
      const prev=targetHour;
      if(prev===hour&&season===lastSeason){
        if(!speed&&transition){transition=null;sample(hour,false)}
        return;
      }
      index=hour<5||hour>=20?3:hour<8?1:hour<17?0:2;
      const fade=prev!==null&&hour===prev+1&&lastSeason===season&&speed&&view.width<280&&
        !matchMedia('(prefers-reduced-motion: reduce)').matches;
      targetHour=hour;lastSeason=season;
      sample(hour,true);
      transition=fade?{prev,start:performance.now(),duration:Math.min(900,1800/speed)}:null;
      if(transition)sample(prev,false);
    }
    function update(){
      // Start each frame with the unattenuated daylight, including when
      // the camera crosses a rain band while the calendar is paused.
      if(!transition){
        if(targetHour===null)apply(lastSeason,index,index,0,false);
        else sample(targetHour,false);
        return;
      }
      const k=Math.min(1,(performance.now()-transition.start)/transition.duration);
      sample(transition.prev+k*k*(3-2*k),false);
      if(k===1)transition=null;
    }
    return {fit,set,cycle,update,get afterglow(){return afterglow},get season(){return lastSeason},get light(){return index},states};
  }
  root.HanLighting={create};
})(window,THREE);

