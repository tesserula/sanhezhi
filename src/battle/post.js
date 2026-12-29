// SPDX-License-Identifier: MPL-2.0
/* Post chain for the field battle. The scene renders linear HDR into a
 * multisampled target whose depth resolves into a texture; a half-size
 * pass estimates ambient occlusion from that depth, and the composite
 * blurs it across matching depths, grades the frame and leaves ACES and
 * sRGB to three.js. */
function battlePost(T,renderer,sun){
  'use strict';
  if(!renderer.capabilities.isWebGL2)return null;
  const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
  const depth=new T.DepthTexture(1,1,T.UnsignedIntType);
  const target=new T.WebGLRenderTarget(1,1,{type,samples:4,depthBuffer:true,depthTexture:depth});
  const aoTarget=new T.WebGLRenderTarget(1,1,{type:T.UnsignedByteType,depthBuffer:false});
  aoTarget.texture.minFilter=aoTarget.texture.magFilter=T.LinearFilter;aoTarget.texture.generateMipmaps=false;
  const view={uNear:{value:.35},uFar:{value:1500},uTan:{value:new T.Vector2(1,1)},tDepth:{value:depth}};
  const DEPTH=`
    uniform sampler2D tDepth;uniform float uNear,uFar;uniform vec2 uTan;
    float bfZ(vec2 uv){float d=texture2D(tDepth,uv).r;return uNear*uFar/(uFar-d*(uFar-uNear));}
    vec3 bfP(vec2 uv){float z=bfZ(uv);return vec3((uv*2.-1.)*uTan*z,-z);}`;
  const VERT='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const aoMat=new T.ShaderMaterial({
    uniforms:{...view,uRes:{value:new T.Vector2(1,1)}},
    vertexShader:VERT,depthTest:false,depthWrite:false,
    fragmentShader:`varying vec2 vUv;uniform vec2 uRes;${DEPTH}
      void main(){
        if(texture2D(tDepth,vUv).r>=1.){gl_FragColor=vec4(1.);return;}
        vec2 px=1./uRes;vec3 P=bfP(vUv);
        vec3 l=bfP(vUv-vec2(px.x,0.)),r=bfP(vUv+vec2(px.x,0.)),b=bfP(vUv-vec2(0.,px.y)),t=bfP(vUv+vec2(0.,px.y));
        vec3 dx=abs(r.z-P.z)<abs(P.z-l.z)?r-P:P-l,dy=abs(t.z-P.z)<abs(P.z-b.z)?t-P:P-b;
        vec3 N=normalize(cross(dx,dy));
        float z=-P.z,R=.55+z*.011;
        vec2 rad=R/(z*2.*uTan);
        float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float sum=0.;
        for(int i=0;i<14;i++){
          float a=(float(i)+.5)/14.,ang=rot+float(i)*2.39996;
          vec3 v=bfP(vUv+vec2(cos(ang),sin(ang))*a*rad)-P;
          float vv=dot(v,v);
          sum+=max(0.,dot(v,N)*inversesqrt(vv+1e-4)-.1)*(1.-smoothstep(R*R*.8,R*R*4.,vv));
        }
        float ao=clamp(1.-sum/14.*1.9,0.,1.);
        ao=mix(ao,1.,smoothstep(200.,460.,z));
        gl_FragColor=vec4(ao,ao,ao,1.);
      }`
  });
  const grade={uAO:{value:.62},uSat:{value:1.02},uWarm:{value:.38},uFocus:{value:150}};
  // Accumulate the sunlit air only up to the visible surface. The same
  // height mask as the grass keeps dust low in a ford or on a hillside.
  // RGB holds HDR highlights, A holds optical depth in the bottom layer.
  const lightTarget=new T.WebGLRenderTarget(1,1,{depthBuffer:false,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true});
  const lens={tColor:{value:target.texture},uAORes:{value:new T.Vector2(1,1)}};
  const lightMat=new T.ShaderMaterial({
    uniforms:{...view,...grade,...lens,tSun:{value:null},uCamera:{value:new T.Matrix4()},uShadow:{value:new T.Matrix4()}},
    vertexShader:VERT,depthTest:false,depthWrite:false,
    fragmentShader:`
      #include <packing>
      varying vec2 vUv;
      uniform vec2 uAORes,uMaskMin,uMaskSize,uMaskRes;
      uniform mat4 uCamera,uShadow;
      uniform sampler2D tColor,tSun,uMask,uTrample;
      uniform float uFocus,uWet;
      ${DEPTH}
      vec3 light(vec2 uv){
        vec3 c=texture2D(tColor,uv).rgb;
        float hot=max(max(c.r,c.g),c.b);
        return min(c*.38,vec3(1.))*smoothstep(.46,1.86,hot);
      }
      void main(){
        vec2 d=.5/uAORes;
        vec3 glow=.25*(light(vUv+d)+light(vUv-d)+light(vUv+vec2(-d.x,d.y))+light(vUv+vec2(d.x,-d.y)));
        float scatter=0.;
        if(uFocus<150.){
          float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          vec3 ray=vec3((vUv*2.-1.)*uTan,-1.);
          float stepSize=min(bfZ(vUv),110.)/12.;
          vec3 move=mat3(uCamera)*ray*stepSize;
          vec3 p=uCamera[3].xyz+move*noise;
          for(int i=0;i<12;i++){
            vec2 uv=((p.xz-uMaskMin)/uMaskSize*(uMaskRes-1.)+.5)/uMaskRes;
            float floorY=texture2D(uMask,uv).r;
            float height=max(.0,p.y-floorY);
            vec3 shadow=(uShadow*vec4(p,1.)).xyz;
            float blocker=unpackRGBAToDepth(texture2D(tSun,shadow.xy));
            vec3 edge=min(shadow,1.-shadow);
            float inside=smoothstep(0.,.085,min(edge.x,min(edge.y,edge.z)));
            float sunlit=1.-inside*.74*step(blocker+.00019,shadow.z);
            // Armies kick up a low bank of dust over recently trampled
            // ground. Rain damps it, leaving cooler and higher mist.
            float soil=texture2D(uTrample,(p.xz+320.)/640.).r;
            float density=.19+.81*exp(-height*mix(.39,.17,uWet));
            density+=soil*2.75*exp(-height*.83)*(1.-uWet);
            scatter+=density*sunlit;
            p+=move;
          }
          scatter*=stepSize*.0076*(1.-smoothstep(42.,150.,uFocus));
        }
        gl_FragColor=vec4(glow,scatter);
      }`
  });
  const compMat=new T.ShaderMaterial({
    uniforms:{...view,...grade,...lens,tAO:{value:aoTarget.texture},tLight:{value:lightTarget.texture}},
    vertexShader:VERT,depthTest:false,depthWrite:false,
    fragmentShader:`varying vec2 vUv;uniform sampler2D tColor,tAO,tLight;uniform vec2 uAORes;uniform vec3 uSunView;uniform float uWet;uniform float uAO,uSat,uWarm,uFocus;${DEPTH}
      void main(){
        vec3 c=texture2D(tColor,vUv).rgb;
        float z=bfZ(vUv),s=0.,w=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 uv=vUv+vec2(float(i),float(j))*1.5/uAORes;
          float k=exp(-abs(bfZ(uv)-z)/max(z,.5)*24.);
          s+=texture2D(tAO,uv).r*k;w+=k;
        }
        float ao=s/max(w,1e-4);
        // Near-lens depth of field. Reject samples on the near side of
        // the focus plane to preserve the outline of a helmet or a bow.
        if(uFocus<7.&&z>uFocus*1.18){
          float blur=(1.-smoothstep(1.6,7.,uFocus))*smoothstep(.18,1.6,z/uFocus-1.);
          vec3 sum=c;float weight=1.;
          vec2 offset=vec2(.33,0.);
          for(int i=0;i<14;i++){
            vec2 uv=vUv+offset*(blur*1.65*sqrt(float(i)+1.)/uAORes);
            float k=smoothstep(uFocus,uFocus*1.22,bfZ(uv));
            sum+=texture2D(tColor,uv).rgb*k;weight+=k;
            offset=mat2(-.7374,.6755,-.6755,-.7374)*offset;
          }
          c=sum/weight;
        }
        c*=mix(1.,ao,uAO);
        vec4 wide=textureLod(tLight,vUv,1.27);
        vec4 near=textureLod(tLight,vUv,.34);
        vec3 bloom=near.rgb*.46+wide.rgb*.32+textureLod(tLight,vUv,2.9).rgb*.22;
        vec3 direction=normalize(vec3((vUv*2.-1.)*uTan,-1.));
        float facing=max(0.,dot(direction,uSunView));
        float path=min(z*.0092,mix(near.a,wide.a,.45));
        float forward=pow(facing,4.);
        float visibility=exp(-path*(.31+.27*uWet));
        vec3 haze=mix(vec3(.41,.33,.241),vec3(.34,.443,.52),uWet);
        haze+=vec3(1.,.651,.308)*(.92*forward+.56*pow(facing,24.))*(1.-uWet);
        c=mix(haze,c,visibility)+bloom*(.32+.14*uWet);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        vec3 g=gl_FragColor.rgb;
        float l=dot(g,vec3(.2126,.7152,.0722));
        g=mix(vec3(l),g,uSat);
        g*=mix(vec3(.95,.99,1.05),vec3(1.04,1.,.93),smoothstep(.03,.5,l)*uWarm+(1.-uWarm)*.5);
        // Keep the sun-facing side warm while giving the shaded armour
        // a cold reflected sky. Protect blacks and silver highlights.
        float shade=1.-smoothstep(.018,.28,l);
        g*=mix(vec3(1.027,1.009,.979),vec3(.916,1.033,1.146),shade);
        g=mix(g,g*g*(3.-2.*g),.147);
        g+=vec3(.0019,.0046,.0072)*shade;
        vec2 q=(vUv-.5)*vec2(1.,.82);
        g*=mix(1.,.86,smoothstep(.28,.82,dot(q,q)*2.6));
        gl_FragColor.rgb=g;
        #include <colorspace_fragment>
      }`
  });
  const tri=new T.BufferGeometry();
  tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  tri.setAttribute('uv',new T.Float32BufferAttribute([0,0,2,0,0,2],2));
  const quad=new T.Mesh(tri,aoMat);quad.frustumCulled=false;
  const stage=new T.Scene();stage.add(quad);
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const size=new T.Vector2();

  return {
    grade,
    useTerrain(terrain){
      Object.assign(lightMat.uniforms,terrain);
      const {uSunView,uWet}=terrain;
      Object.assign(compMat.uniforms,{uSunView,uWet});
    },
    warm(scene,camera){
      // Compile for the linear HDR pass, not for the output canvas.
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      try{
        const material=renderer.compileAsync(scene,camera);
        quad.material=aoMat;renderer.setRenderTarget(aoTarget);
        const occlusion=renderer.compileAsync(stage,ortho);
        quad.material=lightMat;renderer.setRenderTarget(lightTarget);
        const light=renderer.compileAsync(stage,ortho);
        quad.material=compMat;renderer.setRenderTarget(null);
        return Promise.all([material,occlusion,light,renderer.compileAsync(stage,ortho)]);
      }finally{renderer.setRenderTarget(previous)}
    },
    setSize(){
      renderer.getDrawingBufferSize(size);
      const w=Math.max(1,size.x),h=Math.max(1,size.y),hw=Math.max(1,w>>1),hh=Math.max(1,h>>1);
      target.setSize(w,h);aoTarget.setSize(hw,hh);
      lightTarget.setSize(Math.max(1,w>>2),Math.max(1,h>>2));
      aoMat.uniforms.uRes.value.set(hw,hh);compMat.uniforms.uAORes.value.set(hw,hh);
    },
    render(scene,camera){
      if(target.width<2)this.setSize();
      view.uNear.value=camera.near;view.uFar.value=camera.far;
      const ty=Math.tan(camera.fov*Math.PI/360);view.uTan.value.set(ty*camera.aspect,ty);
      renderer.setRenderTarget(target);renderer.render(scene,camera);
      quad.material=aoMat;renderer.setRenderTarget(aoTarget);renderer.render(stage,ortho);
      lightMat.uniforms.uCamera.value.copy(camera.matrixWorld);
      lightMat.uniforms.uShadow.value.copy(sun.shadow.matrix);
      lightMat.uniforms.tSun.value=sun.shadow.map?.texture;
      quad.material=lightMat;renderer.setRenderTarget(lightTarget);renderer.render(stage,ortho);
      quad.material=compMat;renderer.setRenderTarget(null);renderer.render(stage,ortho);
    },
    dispose(){target.dispose();aoTarget.dispose();lightTarget.dispose();lightMat.dispose();depth.dispose();aoMat.dispose();compMat.dispose();tri.dispose()}
  };
}
if(typeof module!=='undefined')module.exports={battlePost};
