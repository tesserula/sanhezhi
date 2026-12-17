
/* Capture the actual scene below the waterline with a reflected camera.
 * Its near plane is the river surface, so submerged slopes never reflect.
 * Project the saved frame back into world space between updates. */
(function(root,T){
  'use strict';
  const {smooth}=HanWorld;
  function create(ctx){
    const {renderer,scene,cam,landscape,uniforms,view}=ctx;
    const eye=new T.PerspectiveCamera(),plane=new T.Plane();
    const normal=new T.Vector3(0,1,0),dir=new T.Vector3();
    const clip=new T.Vector4(),corner=new T.Vector4(),inverse=new T.Matrix4();
    const target=new T.WebGLRenderTarget(64,64,{colorSpace:T.SRGBColorSpace,depthBuffer:true});
    const matrix=new T.Matrix4();
    Object.assign(uniforms,{
      mirrorView:{value:matrix},mirrorImage:{value:target.texture},mirrorAmount:{value:0}
    });
    let dirty=true,last=-Infinity,once=false;
    function refresh(time){
      const {w,h}=ctx.size();
      uniforms.mirrorAmount.value=(1-smooth(7.4,14.3,view.width))*(1-smooth(.65,1.10,ctx.pitch));
      if(!uniforms.mirrorAmount.value||!w||!h)return;
      const river=ctx.geo.river(view.x,view.z,2);
      const lake=ctx.geo.lake(view.x,view.z);
      const riverGap=river?Math.max(0,river.distance-river.width*.5):Infinity;
      const town=ctx.geo.nearest(view.x,view.z),plan=ctx.cities.plans[town.id];
      let gap=Infinity;
      if(view.width<1.64&&ctx.geo.townDistance(town,view.x,view.z)<view.width+.08){
        const u=(view.x-town.x)*1000,v=(view.z-town.z)*1000;
        const x=town.co*u-town.si*v,z=town.si*u+town.co*v;
        for(const {a,b} of plan.ditches){
          const dx=b[0]-a[0],dz=b[1]-a[1];
          const t=HanWorld.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
          gap=Math.min(gap,Math.max(0,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)-plan.moat));
        }
        for(const c of plan.canals){
          const along=c.axis?z:x;
          if(along>c.from-30&&along<c.to+30)gap=Math.min(gap,Math.abs((c.axis?x:z)-c.at));
        }
        for(const a of plan.ponds){
          gap=Math.min(gap,Math.hypot(Math.max(0,Math.abs(x-a.x)-a.rx),
            Math.max(0,Math.abs(z-a.z)-a.rz)));
        }
        gap*=.001;
      }
      if(!lake&&Math.min(gap,riverGap)>view.width*1.03){
        uniforms.mirrorAmount.value=0;return;
      }
      const inland=lake||riverGap<gap;
      const level=lake?ctx.geo.surface(view.x,view.z)-ctx.geo.exaggeration*.00188:
        gap<riverGap?ctx.geo.surface(town.x,town.z)+.000237:
        ctx.geo.surface(river.x,river.z)-ctx.geo.exaggeration*.00188;
      if(cam.position.y<level+.001){uniforms.mirrorAmount.value=0;return}
      if(once&&(!dirty||time-last<.109)&&time>last&&time-last<1.25)return;
      last=time;once=true;dirty=false;
      const factor=Math.min(.68,Math.sqrt(472000/(w*h)));
      const width=Math.max(64,Math.round(w*factor)),height=Math.max(64,Math.round(h*factor));
      if(target.width!==width||target.height!==height)target.setSize(width,height);
      eye.position.copy(cam.position);
      eye.position.y=level*2-cam.position.y;
      eye.up.set(0,-1,0);
      cam.getWorldDirection(dir).reflect(normal).add(eye.position);
      eye.lookAt(dir);eye.updateMatrixWorld(true);
      eye.near=cam.near;eye.far=cam.far;
      const pm=eye.projectionMatrix.copy(cam.projectionMatrix);
      // Cut above the tops of both the water skin and its retaining bed.
      // Otherwise an oblique view reflects the underside of the canal.
      plane.set(normal,-level-.00042).applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
      corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(inverse.copy(pm).invert());
      clip.multiplyScalar(2/clip.dot(corner));
      for(let k=0;k<4;k++)pm.elements[k*4+2]=clip.getComponent(k)-pm.elements[k*4+3];
      eye.projectionMatrixInverse.copy(pm).invert();
      matrix.multiplyMatrices(pm,eye.matrixWorldInverse);
      const saved=renderer.getRenderTarget();
      uniforms.mirrorImage.value=ctx.tex.grain;uniforms.mirrorPass.value=1;
      // For mountain rivers and lakes retain both banks. The surface
      // shader discards all water on this pass to avoid self reflection.
      landscape.mesh.visible=!!inland;
      try{
        scene.background.setHex(ctx.skyTone);
        renderer.setRenderTarget(target);renderer.render(scene,eye);
      }finally{
        scene.background.copy(scene.fog.color);
        renderer.setRenderTarget(saved);
        landscape.mesh.visible=true;
        uniforms.mirrorImage.value=target.texture;uniforms.mirrorPass.value=0;
      }
    }
    return {refresh,dispose:()=>target.dispose(),invalidate(force=false){dirty=true;if(force)once=false}};
  }
  root.HanReflections={create};
})(window,THREE);

