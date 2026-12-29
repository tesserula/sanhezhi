// SPDX-License-Identifier: MPL-2.0

/* Capture the actual scene below the waterline with a reflected camera.
 * Its near plane is the river surface, so submerged slopes never reflect.
 * A cached projection is valid only for the eye that captured it. */
(function(root,T){
  'use strict';
  const {smooth}=HanWorld;
  const MOVERS=1;
  // Keep the actual rooflines, sunlit walls and window lights. Compute
  // diffuse lighting at vertices and omit the subpixel material textures.
  function reflectedBuildings(ctx){
    const {sky,sun,scene,uniforms}=ctx;
    const u={sunlight:uniforms.sunlight,lamps:uniforms.lamps,winter:uniforms.winter,
      mirrorHeight:uniforms.mirrorHeight,mirrorRange:uniforms.mirrorRange,
      air:{value:scene.fog.color},fogSpan:{value:new T.Vector2()},
      beam:{value:new T.Color()},dome:{value:new T.Color()},ground:{value:new T.Color()}};
    const material=new T.ShaderMaterial({
      uniforms:u,side:T.DoubleSide,vertexColors:true,
      vertexShader:`
        attribute vec3 surface;
        varying vec3 tint,skin;
        varying float household;
        varying vec4 grade;
        uniform vec3 sunlight;
        uniform float winter,mirrorRange;
        void main(){
          vec4 p=vec4(position,1.);
          vec3 n=normal;
          tint=color;
          household=1.;
          #ifdef USE_INSTANCING
            // Cull a distant dwelling as a unit to avoid cutting roofs.
            if(-(modelViewMatrix*instanceMatrix[3]).z>mirrorRange){
              gl_Position=vec4(2.,2.,2.,1.);return;
            }
            p=instanceMatrix*p;
            mat3 im=mat3(instanceMatrix);
            n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
          #endif
          #ifdef USE_INSTANCING_COLOR
            tint*=instanceColor;
            household=smoothstep(.792,.834,instanceColor.r)*(.47+.56*instanceColor.r);
          #endif
          vec4 v=modelViewMatrix*p;
          gl_Position=projectionMatrix*v;
          if(abs(surface.z-11.)<.5)gl_Position=vec4(2.,2.,2.,1.);
          n=normalize(normalMatrix*n)*mat3(viewMatrix);
          grade=vec4(n.y,dot(n,sunlight),-v.z,dot(viewMatrix[1].xyz,v.xyz));
          skin=surface;
          if(abs(surface.z-1.)<.5)tint*=.66;
          if(abs(surface.z-2.)<.5)tint=tint*.85+.49*winter;
          if(abs(surface.z-4.)<.5)tint*=.80;
          if(abs(surface.z-5.)<.5)tint*=.75;
        }`,
      fragmentShader:`
        varying vec3 tint,skin;
        varying float household;
        varying vec4 grade;
        uniform vec3 beam,dome,ground,air;
        uniform vec2 fogSpan;
        uniform float lamps,mirrorHeight;
        void main(){
          vec2 n=gl_FrontFacing?grade.xy:-grade.xy;
          vec3 light=mix(ground,dome,.5+.5*n.x)+beam*max(.0,n.y);
          vec3 result=tint*light;
          if(abs(skin.z-8.)<.5)result+=lamps*vec3(1.27,.311,.048);
          if(abs(skin.z-5.)<.5){
            vec2 lattice=abs(fract(skin.xy*vec2(3.,2.1))-.5);
            float glow=1.-smoothstep(.26,.48,max(lattice.x,lattice.y));
            result+=lamps*household*glow*vec3(.96,.406,.076);
          }
          result=mix(result,air,smoothstep(fogSpan.x,fogSpan.y,grade.z));
          float span=clamp(1.-mirrorHeight/max(.00001,grade.w),0.,1.);
          gl_FragColor=vec4(result,span);
          #include <colorspace_fragment>
        }`
    });
    function light(){
      u.fogSpan.value.set(scene.fog.near,scene.fog.far);
      u.beam.value.copy(sun.color).multiplyScalar(sun.intensity/Math.PI);
      u.dome.value.copy(sky.color).multiplyScalar(sky.intensity/Math.PI);
      u.ground.value.copy(sky.groundColor).multiplyScalar(sky.intensity/Math.PI);
    }
    return {material,light};
  }

  // Copy the cached banks and depth before drawing moving hulls and people.
  // A quay or a bridge must still occlude a boat on the far side. This
  // keeps the water shaders at the same sampler count on small devices.
  function vesselPass(renderer,source){
    const image=new T.WebGLRenderTarget(source.width,source.height,{colorSpace:T.SRGBColorSpace});
    const stage=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{bank:{value:source.texture},depth:{value:source.depthTexture}},
      depthFunc:T.AlwaysDepth,
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        uniform sampler2D bank,depth;
        void main(){
          ivec2 p=ivec2(gl_FragCoord.xy);
          gl_FragColor=texelFetch(bank,p,0);
          gl_FragDepth=texelFetch(depth,p,0).r;
        }`
    }));
    quad.frustumCulled=false;stage.add(quad);
    return {
      restore(){
        image.setSize(source.width,source.height);
        renderer.setRenderTarget(image);renderer.render(stage,camera);
        return image.texture;
      },
      dispose(){image.dispose();quad.geometry.dispose();quad.material.dispose()}
    };
  }
  function create(ctx){
    const {renderer,scene,cam,landscape,uniforms,view}=ctx;
    const eye=new T.PerspectiveCamera(),plane=new T.Plane();
    const normal=new T.Vector3(0,1,0),dir=new T.Vector3();
    const clip=new T.Vector4(),corner=new T.Vector4(),inverse=new T.Matrix4();
    // Keep a useful first frame before the adaptive size is known. The
    // reflection is sampled several times by the water shader, so a tiny
    // target immediately turns into blocky bands on a wide river.
    const target=new T.WebGLRenderTarget(128,128,{colorSpace:T.SRGBColorSpace,depthBuffer:true,
      depthTexture:new T.DepthTexture(128,128,T.UnsignedIntType),
      minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});
    const sourceEye=new T.Matrix4(),sourceLens=new T.Matrix4();
    const clipFromWorld=new T.Matrix4(),matrix=new T.Matrix4(),rays=new T.Matrix3(),background=new T.Color();
    Object.assign(uniforms,{
      mirrorView:{value:matrix},mirrorRays:{value:rays},mirrorHeight:{value:0},mirrorRange:{value:0},
      mirrorImage:{value:target.texture},mirrorAmount:{value:0}
    });
    const buildings=reflectedBuildings(ctx),swapped=[];
    // The reflection target covers a fraction of the main framebuffer.
    // Sample the same height field and silhouettes at its own density.
    const grid=landscape.mesh.geometry.parameters;
    const bankGrid=new T.PlaneGeometry(2,2,Math.ceil(grid.widthSegments*.5),Math.ceil(grid.heightSegments*.5));
    for(const obj of [cam,ctx.sky,ctx.sun])obj.layers.enable(MOVERS);
    let last=-Infinity,rendered=-Infinity,separate=false,live,sourceLevel,sourceScenic;
    function movingHull(level,w,h){
      for(let i=0;i<ctx.water.boatCount;i++){
        const b=uniforms.waterBoatData.value[i];
        const p=ctx.project(view.x+b.x*.001,level,view.z+b.y*.001);
        const radius=uniforms.waterBoatDetailData.value[i].x*.001*p.scale;
        if(p.distance>cam.near&&radius>5&&p.x>-radius&&p.x<w+radius&&
           p.y>-radius&&p.y<h+radius)return true;
      }
      return false;
    }
    // Match the water heights used by HanCanals and HanHeritage instead
    // of reflecting every moat, canal and palace pool in one mean plane.
    function townWater(px,pz){
      const town=ctx.geo.nearest(px,pz),plan=ctx.cities.plans[town.id];
      let gap=Infinity,height=.161,pond;
      if(view.width<1.64&&ctx.geo.townDistance(town,px,pz)<view.width+.08){
        const u=(px-town.x)*1000,v=(pz-town.z)*1000;
        const x=town.co*u-town.si*v,z=town.si*u+town.co*v;
        for(const {a,b} of plan.ditches){
          const dx=b[0]-a[0],dz=b[1]-a[1];
          const t=HanWorld.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
          gap=Math.min(gap,Math.max(0,Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)-plan.moat));
        }
        for(const c of plan.canals){
          const along=c.axis?z:x;
          const distance=Math.max(0,Math.abs((c.axis?x:z)-c.at)-.5*c.width);
          if(along>c.from-30&&along<c.to+30&&distance<=gap){
            gap=distance;height=c.axis ? .291 : .293;
          }
        }
        for(const a of plan.ponds){
          const distance=Math.hypot(Math.max(0,Math.abs(x-a.x)-a.rx),Math.max(0,Math.abs(z-a.z)-a.rz));
          if(distance<=gap){gap=distance;pond=a;height=a.built ? .396 : .39}
        }
      }
      return {gap:gap*.001,town,height,pond};
    }
    function anchor(x,y){
      // Zoom around the actual water under the pointer. The normal aim
      // plane is several metres higher to keep the camera above roofs.
      if(!uniforms.mirrorAmount.value||sourceLevel===undefined)return;
      const p=ctx.unproject(x,y,false,sourceLevel);
      if(p.sky||Math.hypot(p.x-view.x,p.z-view.z)>view.width*3)return;
      const basin=landscape.basins.active,river=ctx.geo.river(p.x,p.z,2);
      if(landscape.coastDistance(p.x,p.z)<=0||basin?.form.lake.inside(p.x,p.z)||
          (river&&river.distance<river.width*.5)||townWater(p.x,p.z).gap===0){
        return {x:p.x,z:p.z,y:sourceLevel};
      }
    }
    function refresh(time,compileOnly=false){
      const {w,h}=ctx.size();
      const scenic=ctx.scenic;
      const coverage=scenic?1-smooth(7.4,14.3,view.width):1-smooth(2.85,6.45,view.width);
      // From high above a whole city the reflection is mostly sky. Fade
      // into the analytic sky before the map view, retaining the complete
      // moving projection at grazing angles and in all scenic views.
      const overhead=scenic?0:smooth(1.82,2.72,view.width)*smooth(.31,.535,ctx.pitch);
      uniforms.mirrorAmount.value=coverage*(1-overhead)*(1-smooth(.65,1.10,ctx.pitch));
      if(!uniforms.mirrorAmount.value||!w||!h)return;
      const river=ctx.geo.river(view.x,view.z,2);
      const basin=landscape.basins.active;
      const lake=basin&&basin.gap<view.width*1.3&&basin.gap<=Math.max(.008,river?.distance??Infinity);
      const riverGap=river?Math.max(0,river.distance-river.width*.5):Infinity;
      const {gap,town,height,pond}=townWater(view.x,view.z);
      const coast=landscape.coastDistance(view.x,view.z);
      const beach=Math.abs(coast)<Math.min(.735,view.width*1.6+.016);
      const offshore=coast<0&&!beach;
      const dryLand=!beach&&!offshore&&!lake&&Math.min(gap,riverGap)>view.width*1.03;
      // A rain-soaked market can be far from any river. Only capture a
      // separate street level when no nearby water needs the shared eye.
      const air=uniforms.localAir.value;
      const pavement=dryLand&&air.y-air.w>.16&&view.width<.74&&
        ctx.geo.townDistance(town,view.x,view.z)<view.width*.61;
      if(dryLand&&!pavement){
        uniforms.mirrorAmount.value=0;return;
      }
      const terrain=!pavement&&(beach||lake||riverGap<=gap);
      const level=pavement?ctx.geo.surface(town.x,town.z)+.000273:
        beach||offshore?0:lake?(basin.level-1.88)*ctx.geo.exaggeration*.001:
        gap<riverGap?ctx.geo.surface(town.x,town.z)+height*.001:
        ctx.geo.surface(river.x,river.z)-ctx.geo.exaggeration*.00188;
      if(cam.position.y<level+.001){uniforms.mirrorAmount.value=0;return}
      // Reprojecting an old image at the *surface* slides the reflections
      // of tall objects as the observer moves. Track both the eye and the
      // lens independent of simulation time (including reduced motion).
      const moved=sourceLevel!==level||sourceScenic!==scenic||
        !sourceEye.equals(cam.matrixWorld)||!sourceLens.equals(cam.projectionMatrix);
      // A stationary camera still sees footsteps cross the puddles.
      // Reuse the same live layer and depth copy as the moving boats.
      const follow=!moved&&(pavement||movingHull(level,w,h));
      // In motion the boats and banks share one pass. Only spend the
      // extra depth copy on a stationary view that can reuse its banks.
      const interval=ctx.water.boatCount ? .24 : 1.25;
      const refreshBanks=moved||time<rendered||time-last>=interval||
        (time!==rendered&&separate!==follow);
      if(refreshBanks){
        prepare(level,offshore,scenic,w,h);
        sourceEye.copy(cam.matrixWorld);sourceLens.copy(cam.projectionMatrix);
        sourceLevel=level;sourceScenic=scenic;
        last=time;separate=follow;
      }
      if(!refreshBanks&&(!separate||time===rendered))return;
      rendered=time;
      const saved=renderer.getRenderTarget(),auto=renderer.autoClear;
      const previous=landscape.mesh.visible,geometry=landscape.mesh.geometry,sky=scene.background;
      let image=target.texture;
      uniforms.mirrorImage.value=ctx.tex.grain;uniforms.mirrorPass.value=1;
      try{
        if(refreshBanks){
          eye.layers.set(0);
          if(!separate)eye.layers.enable(MOVERS);
          landscape.mesh.visible=!!terrain&&!offshore;
          landscape.mesh.geometry=bankGrid;
          scene.background=background.setHex(ctx.skyTone);
          // Distant rows of dwellings and trees behind an enclosed pond
          // cannot reach the foreground water. Keep landmark meshes and
          // the full range over open rivers, lakes and the sea.
          const reach=(pond||pavement)&&!terrain&&!offshore?ctx.distance+Math.max(.6,view.width*1.35):Infinity;
          uniforms.mirrorRange.value=Math.min(scene.fog.far+.04,reach);
          buildings.light();
          scene.traverseVisible(o=>{
            if(o.material===ctx.mat&&!o.layers.isEnabled(MOVERS)){
              swapped.push(o);o.material=buildings.material;
            }
          });
          renderer.setRenderTarget(target);
          if(compileOnly){
            // Offscreen rendering and the simplified reflection materials
            // have distinct shaders. Do not cache a pass that did not draw.
            sourceLevel=undefined;last=-Infinity;
            return renderer.compileAsync(scene,eye);
          }
          renderer.render(scene,eye);
        }
        if(separate){
          live??=vesselPass(renderer,target);
          image=live.restore();
          scene.background=null;renderer.autoClear=false;
          eye.layers.set(MOVERS);
          renderer.render(scene,eye);
        }
      }finally{
        for(const o of swapped)o.material=ctx.mat;
        swapped.length=0;
        scene.background=sky;renderer.autoClear=auto;
        renderer.setRenderTarget(saved);
        landscape.mesh.visible=previous;landscape.mesh.geometry=geometry;
        uniforms.mirrorImage.value=image;uniforms.mirrorPass.value=0;
      }
    }
    function prepare(level,offshore,scenic,w,h){
      // The sky is smooth enough to capture at a lower resolution.
      const limit=offshore?124000:scenic?780000:248000;
      const factor=Math.min(scenic?.86:.54,Math.sqrt(limit/(w*h)));
      const width=Math.max(64,Math.round(w*factor)),height=Math.max(64,Math.round(h*factor));
      if(target.width!==width||target.height!==height)target.setSize(width,height);
      eye.position.copy(cam.position);
      eye.position.y=level*2-cam.position.y;
      eye.up.set(0,-1,0);
      cam.getWorldDirection(dir).reflect(normal).add(eye.position);
      eye.lookAt(dir);eye.updateMatrixWorld(true);
      eye.near=cam.near;eye.far=cam.far;
      const pm=eye.projectionMatrix.copy(cam.projectionMatrix);
      // A guard band contains off-screen contributors to a steep ripple.
      // The visible screen no longer coincides with a texture boundary.
      pm.elements[0]/=1.16;pm.elements[5]/=1.24;
      // Cut above the tops of both the water skin and its retaining bed.
      // Otherwise an oblique view reflects the underside of the canal.
      plane.set(normal,-level-.00042).applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
      corner.set(Math.sign(clip.x),Math.sign(clip.y),1,1).applyMatrix4(inverse.copy(pm).invert());
      clip.multiplyScalar(2/clip.dot(corner));
      for(let k=0;k<4;k++)pm.elements[k*4+2]=clip.getComponent(k)-pm.elements[k*4+3];
      eye.projectionMatrixInverse.copy(pm).invert();
      // Cancel the two map-scale translations before uploading to WebGL.
      clipFromWorld.multiplyMatrices(pm,eye.matrixWorldInverse);
      matrix.multiplyMatrices(clipFromWorld,cam.matrixWorld);
      const e=clipFromWorld.elements;
      rays.set(e[0],e[4],e[8],e[1],e[5],e[9],e[3],e[7],e[11]);
      uniforms.mirrorHeight.value=cam.position.y-level;
    }
    function moving(mesh){mesh.layers.set(MOVERS)}
    return {refresh,anchor,moving,vessel:moving,
      dispose(){live?.dispose();live=null;target.dispose();bankGrid.dispose();buildings.material.dispose()},
      invalidate(){last=-Infinity}};
  }
  root.HanReflections={create};
})(window,THREE);
