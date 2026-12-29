// SPDX-License-Identifier: MPL-2.0

/* Perspective ambient occlusion and the final atmospheric colour pass.
 * Pair opposite rays so a flat hillside does not shadow itself. */
(function(root,T){
  'use strict';
  // Fade back to the unprocessed strategic map before exchanging
  // render targets. No depth or colour copies for the regional camera.
  function strength(ctx){
    return 1-(ctx.scenic?HanWorld.smooth(46,62,ctx.view.width):HanWorld.smooth(1.77,2.87,ctx.view.width));
  }
  function create(ctx){
    const {renderer,cam,scene,view}=ctx;
    if(!renderer.capabilities.isWebGL2)return null;
    const dim=new T.Vector2();
    renderer.getDrawingBufferSize(dim);
    // The initial campaign canvas is smaller than a full-screen scenic
    // view. Keep the sample budget tied to the actual framebuffer size,
    // including when switching into and out of high-DPI sightseeing.
    const samples=()=>Math.min(dim.x*dim.y>2400000?2:4,renderer.capabilities.maxSamples);
    const depth=new T.DepthTexture(dim.x,dim.y,T.UnsignedIntType);
    const frame=new T.WebGLRenderTarget(dim.x,dim.y,{
      colorSpace:T.SRGBColorSpace,
      samples:samples(),
      depthTexture:depth
    });
    const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    // The smaller buffer carries filtered highlights in RGB and the length
    // of sunlit air on the ray in A. Mip levels give wider point spreads
    // without another world render, history buffers or motion trails.
    const scatter=new T.WebGLRenderTarget(Math.ceil(dim.x/4),Math.ceil(dim.y/4),{
      depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
    });
    const u={image:{value:frame.texture},depth:{value:depth},pixel:{value:new T.Vector2()},
      angularStep:{value:1},clip:{value:new T.Vector2()},haze:{value:new T.Vector2()},
      world:{value:new T.Matrix4()},lightSpace:{value:new T.Matrix4()},frustum:{value:new T.Vector2()},
      toSun:{value:new T.Vector3()},shadowDepth:{value:null},lightField:{value:scatter.texture},
      extinction:{value:0},reach:{value:1},sunTint:{value:new T.Color()},strength:{value:1},
      fogNoise:{value:ctx.tex.grain},fromView:{value:cam.matrixWorld},
      valley:{value:new T.Vector4()},clock:ctx.uniforms.clock,
      night:ctx.uniforms.night,lamps:ctx.uniforms.lamps,air:ctx.uniforms.localAir};
    const vertexShader=`varying vec2 v;
      void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
    const common=`varying vec2 v;
      uniform sampler2D image,depth;
      uniform vec2 pixel,clip,haze,frustum;
      uniform vec4 air;
      uniform float angularStep,night,lamps,extinction,reach,strength;
      float linearDepth(vec2 xy){
        return clip.x*clip.y/(clip.y-texture2D(depth,xy).r*(clip.y-clip.x));
      }
      vec3 ray(){return vec3((v*2.-1.)*frustum,-1.);}
      float noiseTap(){return fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));}
    `;
    const integrate=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,uniforms:u,vertexShader,
      fragmentShader:common+`
        #include <packing>
        uniform sampler2D shadowDepth;
        uniform mat4 lightSpace;
        vec3 bright(vec2 p){
          vec3 c=texture2D(image,p).rgb;
          float lum=dot(c,vec3(.26,.63,.11));
          // Keep lamp light when the distant red lantern is subpixel.
          float fire=lamps*smoothstep(.14,.58,c.r-c.b)*smoothstep(.17,.82,c.r);
          return c*max(fire,smoothstep(.41,.95,lum));
        }
        void main(){
          vec2 d=pixel;
          vec3 light=(bright(v+d)+bright(v-d)+bright(v+vec2(d.x,-d.y))+bright(v+vec2(-d.x,d.y)))*.25;
          float stopAt=min(1.,linearDepth(v)/reach);
          float amount=0.;
          if(extinction>.001){
            // Compose the matrices in double precision on the CPU. Adding
            // a metre to a continental world coordinate on the GPU shimmers.
            vec3 stepRay=mat3(lightSpace)*ray()*(stopAt*reach/12.);
            vec3 pos=lightSpace[3].xyz+stepRay*noiseTap();
            for(int i=0;i<12;i++){
              float z=unpackRGBAToDepth(texture2D(shadowDepth,pos.xy));
              vec3 edge=min(pos,1.-pos);
              float weight=smoothstep(.0,.065,min(edge.x,min(edge.y,edge.z)));
              amount+=1.-weight*step(z+.00023,pos.z);
              pos+=stepRay;
            }
          }
          gl_FragColor=vec4(light,amount*(stopAt/12.));
        }`
    });
    const shader=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,uniforms:u,vertexShader,
      fragmentShader:common+`
        uniform mat4 world;
        uniform sampler2D lightField;
        uniform vec3 toSun,sunTint;
        uniform mat4 fromView;
        uniform sampler2D fogNoise;
        uniform vec4 valley;
        uniform float clock;
        // Intersect the ray with a band of humid air in geographical
        // coordinates. Integrate only the air in front of the first solid
        // pixel, including foliage, boats and the crests of nearer ridges.
        float bank(vec3 path,float level,float halfDepth,vec2 offset){
          float above=valley.y-level;
          float fall=-path.y*valley.z;
          if(fall<above-halfDepth*1.62)return 0.;
          vec2 km=fromView[3].xz+path.xz*min(1.,above/max(.001,fall));
          vec2 uv=km*vec2(.0012,.0021)+offset-vec2(.000007,.0000025)*mod(clock,500000.);
          vec4 base=textureLod(fogNoise,uv,0.);
          vec4 veil=textureLod(fogNoise,uv*4.1+.0034*base.zx,0.);
          float column=.5*base.r+.22*base.g+.18*veil.g+.10*veil.b;
          float cloud=smoothstep(.31,.71,column);
          float h=halfDepth*(.47+.87*cloud);
          float d=above+halfDepth*(.55-.86*base.b-.23*veil.r);
          float fraction=smoothstep(d-h,d+h,fall);
          return fraction*cloud*min(1.48,halfDepth*length(path)/max(.045,fall));
        }
        float contribution(vec2 xy,float z,float reach){
          float dz=z-linearDepth(xy);
          float a=dz*inversesqrt(reach*reach+dz*dz+.0000000003);
          return a*(1.-smoothstep(0.007,0.082,abs(dz)));
        }
        void main(){
          vec4 source=texture2D(image,v);
          vec3 rgb=source.rgb;
          float rand=noiseTap();
          // Use paired directions only on land. Ripple normals have no
          // contact shadows, and only need depth for the scattering cap.
          float depthSample=texture2D(depth,v).r;
          float z=clip.x*clip.y/(clip.y-depthSample*(clip.y-clip.x));
          if(source.a<.68){
            float worldStep=angularStep*z;
            // Large footprints would give the skyline a dark outline.
            float contact=(1.-smoothstep(.00088,.0048,worldStep))*(1.-smoothstep(.08,.68,source.a));
            if(contact>.001&&z<haze.y){
              vec4 coord=world*vec4(v*2.-1.,depthSample*2.-1.,1.);
              vec2 q=coord.xz/coord.w;
              vec2 margin=max(-q,q-vec2(3840.,3456.));
              float rangeFade=smoothstep(-30.,58.,max(margin.x,margin.y));
              vec2 d=vec2(cos(rand*1.9),sin(rand*1.9));
              mat2 rotate=mat2(-.737369,.67549,-.67549,-.737369);
              float ao=0.;
              for(int i=0;i<7;i++){
                float f=(float(i)+rand)/7.;
                float r=worldStep*1.45+f*f*.0135;
                vec2 delta=d*pixel*r/worldStep;
                float a=contribution(v+delta,z,r);
                float b=contribution(v-delta,z,r);
                ao+=max(a+b-.063,0.)*(1.-f*.39);
                d=rotate*d;
              }
              float mask=mix(max(.32,exp(-ao*.203*contact)),1.,max(rangeFade,smoothstep(haze.x,haze.y,z)));
              rgb*=mix(vec3(mask),vec3(.84*mask+.16),vec3(.02,.17,.48));
            }
          }
          vec4 nearField=textureLod(lightField,v,0.);
          vec4 midField=textureLod(lightField,v,1.);
          vec3 farField=textureLod(lightField,v,3.).rgb;
          float facing=max(0.,dot(normalize(ray()),toSun));
          float phase=.22+pow(facing,6.)*.74+pow(facing,32.)*.82;
          // Cap the filtered air at the actual foreground depth to prevent
          // an illuminated rim on a roof seen against the distant sky.
          float path=min(1.,z/reach);
          float shafts=min(path,mix(nearField.a,midField.a,.3));
          rgb+=extinction*phase*sunTint*max(vec3(0.),1.-rgb)*shafts*shafts;
          if(valley.x>.001&&z<haze.y){
            vec3 path=mat3(fromView)*ray()*z;
            float cloud=bank(path,1.36,.35,vec2(.34,.81))*valley.w+
              bank(path,.49,.34,vec2(.85,.17));
            float tau=cloud*valley.x*(1.-smoothstep(haze.x,haze.y,z));
            vec3 ice=mix(vec3(.43,.555,.658),sunTint*.79,.27+.47*lamps);
            rgb=mix(rgb,ice*(.69+.29*shafts),1.-exp(-tau));
          }
          vec3 halo=nearField.rgb*.45+midField.rgb*.32+farField*.23;
          rgb+=halo*(.14+.32*lamps+.12*air.y)*(1.-rgb*.82);
          // Preserve colour in the half-tones and cool the indirect light.
          float luminance=dot(rgb,vec3(.24,.66,.10));
          float toe=1.-smoothstep(.014,.185,luminance);
          rgb=mix(vec3(luminance),rgb,.97);
          rgb*=vec3(1.036,1.027,1.011)-toe*vec3(.155,.121,.083);
          rgb+=vec3(.0018,.0034,.0056)*toe;
          vec2 axis=v*2.-1.;
          rgb*=1.-.071*dot(axis,axis)*smoothstep(.34,1.68,dot(axis,axis));
          rgb+=.0015*(rand-.5);
          gl_FragColor=vec4(mix(source.rgb,rgb,strength),1.);
          #include <colorspace_fragment>
        }`
    });
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);quad.frustumCulled=false;screen.add(quad);
    const volume=new T.Scene(),crop=new T.Mesh(quad.geometry,integrate);
    crop.frustumCulled=false;volume.add(crop);
    function render(){
      renderer.getDrawingBufferSize(dim);
      if(dim.x!==frame.width||dim.y!==frame.height){
        frame.samples=samples();
        frame.setSize(dim.x,dim.y);
      }
      scatter.setSize(Math.ceil(dim.x/4),Math.ceil(dim.y/4));
      u.pixel.value.set(1/dim.x,1/dim.y);
      u.angularStep.value=view.width/dim.x/ctx.distance;
      u.clip.value.set(cam.near,cam.far);
      u.haze.value.set(scene.fog.near,scene.fog.far);
      u.world.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
      renderer.setRenderTarget(frame);renderer.render(scene,cam);
      ctx.lastScene={...renderer.info.render};
      const {sun,uniforms,lighting}=ctx,air=u.air.value;
      u.strength.value=strength(ctx);
      const {smooth}=HanWorld,k=ctx.geo.exaggeration,eye=cam.position.y/k;
      // Morning inversion and thinner daytime haze. Keep sea-level,
      // overhead and strategic cameras out of this pass.
      const humidity=(lighting.light===1?.94:.37)+.36*air.x;
      const mist=humidity*(1-u.night.value*.74)*smooth(3.75,6.1,view.width)*
        (1-smooth(13,29,view.width))*smooth(1.06,1.48,eye)*(1-smooth(.57,.84,ctx.pitch));
      u.valley.value.set(mist,eye,1/k,smooth(1.9,2.53,eye));
      u.reach.value=ctx.distance+view.width*.82;
      u.frustum.value.set(cam.projectionMatrixInverse.elements[0],cam.projectionMatrixInverse.elements[5]);
      u.toSun.value.copy(uniforms.sunlight.value).transformDirection(cam.matrixWorldInverse);
      u.sunTint.value.copy(sun.color);
      u.extinction.value=sun.shadow.map?(.05+.24*lighting.afterglow)*(1-u.night.value*.84)*
        Math.max(0,1-air.x*.72-air.y*.63-Math.abs(air.z)*.46):0;
      u.lightSpace.value.multiplyMatrices(sun.shadow.matrix,cam.matrixWorld);
      u.shadowDepth.value=sun.shadow.map?.texture;
      renderer.setRenderTarget(scatter);renderer.render(volume,camera);
      renderer.setRenderTarget(null);renderer.render(screen,camera);
    }
    function warm(){
      const saved=renderer.getRenderTarget();
      // The default framebuffer uses a different output transform from
      // the multisample target. Prepare both while the loading bar is
      // visible, before the first zoom crosses the close-view boundary.
      const directReady=renderer.compileAsync(scene,cam);
      const screenReady=renderer.compileAsync(screen,camera);
      try{
        renderer.setRenderTarget(scatter);
        const lightReady=renderer.compileAsync(volume,camera);
        renderer.setRenderTarget(frame);
        return Promise.all([directReady,screenReady,lightReady,renderer.compileAsync(scene,cam)]);
      }finally{renderer.setRenderTarget(saved)}
    }
    function dispose(){
      frame.dispose();scatter.dispose();quad.geometry.dispose();integrate.dispose();shader.dispose();
    }
    return {render,warm,dispose};
  }
  root.HanFinish={create,visible:ctx=>strength(ctx)>0};
})(window,THREE);

