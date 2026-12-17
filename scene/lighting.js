
/* Seasonal daylight and independent lighting studies for the scenic camera.
 * Shadow resolution is concentrated around the subject when the lens moves
 * in. A generous margin avoids rebuilding the map on every pan or rotation. */
(function(root,T){
  'use strict';
  const states=[
    {title:'晴日',sun:0xffefd6,sky:0xd8e7ff,ground:0x97867a,power:3.62,fill:1.27,dir:[-.82,1.04,.57],fog:0xb1c1c3,air:0x87a2ac,lamps:0},
    {title:'晨曦',sun:0xffd2a0,sky:0xc4ddff,ground:0xa49a90,power:4.86,fill:1.37,dir:[.87,.54,-.18],fog:0xe2d5c8,air:0xe7d3b6,lamps:.18},
    {title:'夕照',sun:0xffb06a,sky:0xc2c8f6,ground:0x8a7380,power:5.35,fill:1.13,dir:[-.92,.41,-.49],fog:0xe8ba92,air:0xffca91,lamps:.72},
    {title:'月夜',sun:0x88b8fa,sky:0x8098cb,ground:0x63596b,power:1.59,fill:.59,dir:[.47,.85,-.78],fog:0x617696,air:0x334768,lamps:1}
  ];
  function create(ctx,mirror){
    const {view,sky,sun,scene,renderer,uniforms,geo}=ctx;
    let index=0,lastSeason,span=0,cx=0,cz=0;
    const direction=new T.Vector3();
    function fit(force=false){
      const next=2**(Math.ceil(Math.log2(view.width*.99)*2)*.5);
      const pan=Math.hypot(view.x-cx,view.z-cz);
      if(!force&&span===next&&pan<next*.245)return;
      span=next;cx=view.x;cz=view.z;
      const center=sun.target.position.set(cx,geo.surface(cx,cz),cz);
      sun.position.copy(center).addScaledVector(direction,next*2.6);
      const {shadow}=sun;
      Object.assign(shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:span*.15,far:span*5.1});
      shadow.bias=-.000053;shadow.normalBias=.00029*span;
      shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;
      mirror.invalidate(true);
    }
    function set(season,light=index){
      if(lastSeason===season&&light===index)return;
      lastSeason=season;index=light;
      const s=states[light];
      const winter=season==='冬',autumn=season==='秋',summer=season==='夏';
      uniforms.autumn.value=+autumn;uniforms.winter.value=+winter;uniforms.summer.value=+summer;
      uniforms.lamps.value=s.lamps;uniforms.night.value=+(light===3);
      sky.color.setHex(s.sky);sky.groundColor.setHex(s.ground);
      sky.intensity=s.fill*(winter?1.04:1);
      sun.color.setHex(s.sun);sun.intensity=s.power*(winter?.91:1);
      direction.fromArray(s.dir).normalize();
      scene.fog.color.setHex(!light&&winter?0xb9ccda:!light&&autumn?0xd5c0a7:s.fog);
      ctx.skyTone=s.air;
      scene.background.copy(scene.fog.color);
      fit(true);
    }
    return {fit,set,get season(){return lastSeason},get light(){return index},states};
  }
  root.HanLighting={create};
})(window,THREE);

