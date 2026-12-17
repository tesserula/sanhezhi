
/* Perspective ambient occlusion and the final atmospheric colour pass.
 * Pair opposite rays so a flat hillside does not shadow itself. */
(function(root,T){
  'use strict';
  function create(ctx){
    const {renderer,cam,scene,view}=ctx;
    if(!renderer.capabilities.isWebGL2)return null;
    const dim=new T.Vector2();
    renderer.getDrawingBufferSize(dim);
    const depth=new T.DepthTexture(dim.x,dim.y,T.UnsignedIntType);
    const frame=new T.WebGLRenderTarget(dim.x,dim.y,{
      colorSpace:T.SRGBColorSpace,
      samples:Math.min(dim.x*dim.y>2400000?2:4,renderer.capabilities.maxSamples),
      depthTexture:depth
    });
    const screen=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
    const u={image:{value:frame.texture},depth:{value:depth},pixel:{value:new T.Vector2()},angularStep:{value:1},clip:{value:new T.Vector2()},haze:{value:new T.Vector2()}};
    u.world={value:new T.Matrix4()};
    const shader=new T.ShaderMaterial({
      depthTest:false,depthWrite:false,uniforms:u,
      vertexShader:`varying vec2 v;
        void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`varying vec2 v;
        uniform sampler2D image,depth;
        uniform vec2 pixel;
        uniform float angularStep;
        uniform vec2 clip,haze;
        uniform mat4 world;
        float linearDepth(vec2 xy){
          return clip.x*clip.y/(clip.y-texture2D(depth,xy).r*(clip.y-clip.x));
        }
        float contribution(vec2 xy,float z,float reach){
          float dz=z-linearDepth(xy);
          float a=dz*inversesqrt(reach*reach+dz*dz+.0000000003);
          return a*(1.-smoothstep(0.007,0.082,abs(dz)));
        }
        void main(){
          float z=linearDepth(v);
          vec4 coord=world*vec4(v*2.-1.,texture2D(depth,v).x*2.-1.,1.);
          vec2 q=coord.xz/coord.w;
          vec2 margin=max(-q,q-vec2(3840.,3456.));
          float rangeFade=smoothstep(-30.,58.,max(margin.x,margin.y));
          float worldStep=angularStep*z;
          vec3 rgb=texture2D(image,v).rgb;
          float ao=0.;
          float rand=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec2 d=vec2(cos(rand*1.9),sin(rand*1.9));
          mat2 rotate=mat2(-.737369,.67549,-.67549,-.737369);
          // Pixel footprints larger than a building are not valid contact
          // pairs. Without this limit the skyline acquires a dark outline.
          float contact=1.-smoothstep(.00088,.0048,worldStep);
          if(contact>.001)for(int i=0;i<11;i++){
            float f=(float(i)+rand)*.091;
            float r=worldStep*1.45+f*f*.0135;
            vec2 delta=d*pixel*r/worldStep;
            float a=contribution(v+delta,z,r);
            float b=contribution(v-delta,z,r);
            ao+=max(a+b-.063,0.)*(1.-f*.39);
            d=rotate*d;
          }
          float mask=mix(max(.32,exp(-ao*.13*contact)),1.,max(rangeFade,smoothstep(haze.x,haze.y,z)));
          rgb*=mix(vec3(mask),vec3(.84*mask+.16),vec3(.02,.17,.48));
          float luminance=dot(rgb,vec3(.276,.582,.142));
          // Warm afternoon sun, cool reflected sky and ink-dark recesses.
          rgb=mix(vec3(luminance),rgb,.93);
          rgb=pow(max(rgb,vec3(.00001)),vec3(1.035,1.035,1.025));
          rgb=rgb*vec3(1.035,1.031,1.036)+vec3(.003,.006,.01)*(1.-smoothstep(.0,.139,luminance));
          rgb+=.0018*(rand-.5);
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }`
    });
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);quad.frustumCulled=false;screen.add(quad);
    function render(){
      renderer.getDrawingBufferSize(dim);
      if(dim.x!==frame.width||dim.y!==frame.height)frame.setSize(dim.x,dim.y);
      u.pixel.value.set(1/dim.x,1/dim.y);
      u.angularStep.value=view.width/dim.x/ctx.distance;
      u.clip.value.set(cam.near,cam.far);
      u.haze.value.set(scene.fog.near,scene.fog.far);
      u.world.value.multiplyMatrices(cam.matrixWorld,cam.projectionMatrixInverse);
      renderer.setRenderTarget(frame);renderer.render(scene,cam);
      ctx.lastScene={...renderer.info.render};
      renderer.setRenderTarget(null);renderer.render(screen,camera);
    }
    return {render,frame};
  }
  root.HanFinish={create};
})(window,THREE);

