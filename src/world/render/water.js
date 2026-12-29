// SPDX-License-Identifier: MPL-2.0
/* Terrain and city water share a wind simulation. One map unit is a km,
 * positions and wavelengths inside the solver are expressed in metres. */
(function(root,T){
  'use strict';
  const MAX_BOATS=12,MAX_HITS=32,MAX_FLOWS=8;
  const TAU=Math.PI*2;
  const FFT_BITS=7,N=1<<FFT_BITS,PAD=16,TILE=N+2*PAD;
  const LONG=128,SHORT=16;

  // Two independent directional spectra share the complex RG/BA transform.
  // Normalisation fixes the RMS height. Conjugate pairing happens during
  // evolution, allowing the waves travelling downwind to carry more energy.
  function initialSpectrum(){
    const data=new Float32Array(N*N*4),rand=HanWorld.random(83791);
    function band(offset,period,peak,spread,angle,sigma){
      const sx=Math.cos(angle),sz=Math.sin(angle);
      let energy=0;
      for(let z=-N/2+1;z<N/2;z++)for(let x=-N/2+1;x<N/2;x++){
        if(!x&&!z)continue;
        const n=Math.hypot(x,z),k=n*TAU/period,mu=(x*sx+z*sz)/n;
        const alignment=.052+.948*Math.pow(Math.max(0,mu),spread);
        const cutoff=peak*k/TAU;
        const power=alignment*Math.exp(-1.18/(cutoff*cutoff)-(n/49)**4)/(k**4);
        const amp=Math.sqrt(-power*Math.log(Math.max(1e-9,rand()))),phase=TAU*rand();
        const j=4*((z+N)%N*N+(x+N)%N)+offset;
        data[j]=amp*Math.cos(phase);data[j+1]=amp*Math.sin(phase);
        energy+=2*amp*amp;
      }
      const gain=sigma*N*N/Math.sqrt(energy);
      for(let j=offset;j<data.length;j+=4){data[j]*=gain;data[j+1]*=gain}
    }
    band(0,LONG,45,6,.51,.28);
    band(2,SHORT,4.8,3,.29,.027);
    const tex=new T.DataTexture(data,N,N,T.RGBAFormat,T.FloatType);
    tex.needsUpdate=true;
    return tex;
  }

  function spectralField(ctx,uniforms){
    const {renderer}=ctx;
    uniforms.analyticTime={value:-1};
    if(!renderer.extensions.has('EXT_color_buffer_float')&&!renderer.extensions.has('EXT_color_buffer_half_float')){
      const tex=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);
      tex.needsUpdate=true;uniforms.waterFft={value:tex};
      return {update(time){uniforms.analyticTime.value=time},dispose(){tex.dispose()}};
    }
    const options={type:T.HalfFloatType,depthBuffer:false,stencilBuffer:false,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false};
    const a=new T.WebGLRenderTarget(N,N,options),b=new T.WebGLRenderTarget(N,N,options);
    // The two tiles have periodic gutters (including corners) through mip 4.
    // This keeps terrain within WebGL2's 16 fragment sampler budget.
    const field=new T.WebGLRenderTarget(TILE*2,TILE,{...options,generateMipmaps:true,
      minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
    uniforms.waterFft={value:field.texture};
    const seed=initialSpectrum(),passScene=new T.Scene(),passCam=new T.Camera();
    const quad=new T.Mesh(new T.PlaneGeometry(2,2),null);
    quad.frustumCulled=false;passScene.add(quad);
    function pass(u,body){
      return new T.RawShaderMaterial({glslVersion:T.GLSL3,depthWrite:false,depthTest:false,uniforms:u,
        vertexShader:'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader:`precision highp float;precision highp int;
          const int size=${N};const float tau=6.28318530718;
          out vec4 result;
          ${body}`});
    }
    const evolve=pass({initial:{value:seed},time:{value:0}},`
      uniform highp sampler2D initial;uniform float time;
      vec2 surface(vec2 h,vec2 other,float phase){
        vec2 e=vec2(cos(phase),sin(phase));
        return vec2(dot(h+other,e),dot(h-other,vec2(-e.y,e.x)));
      }
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        vec4 a=texelFetch(initial,p,0);
        vec4 b=texelFetch(initial,(size-p)%size,0);
        vec2 n=vec2((p+size/2)%size-size/2);
        vec2 phase=sqrt(9.81*tau*length(n)/vec2(${LONG}.,${SHORT}.))*time;
        result=vec4(surface(a.xy,b.xy,phase.x),surface(a.zw,b.zw,phase.y));
      }`);
    const butterfly=pass({src:{value:null},axis:{value:0},stage:{value:0}},`
      uniform highp sampler2D src;uniform int axis,stage;
      int reverseIndex(int v){
        int j=0;
        for(int i=0;i<${FFT_BITS};i++){j=(j<<1)|(v&1);v>>=1;}
        return j;
      }
      vec4 readPair(int i,int row){
        if(stage==0)i=reverseIndex(i);
        return texelFetch(src,axis==0?ivec2(i,row):ivec2(row,i),0);
      }
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        int col=axis==0?p.x:p.y,row=axis==0?p.y:p.x;
        int span=1<<stage,lo=col&(~span);
        float phi=tau*float(col%(2*span))/float(2*span);
        vec4 l=readPair(lo,row),r=readPair(lo+span,row);
        result=l+cos(phi)*r+sin(phi)*r.yxwz*vec4(-1.,1.,-1.,1.);
        if(axis==1&&stage==${FFT_BITS-1})result*=1./float(size*size);
      }`);
    const pack=pass({src:{value:null}},`
      uniform highp sampler2D src;
      float heightAt(ivec2 p,bool chop){
        vec4 h=texelFetch(src,(p+size)%size,0);
        return chop?h.b:h.r;
      }
      void main(){
        ivec2 p=ivec2(gl_FragCoord.xy);
        bool chop=p.x>=${TILE};
        p=ivec2(p.x%${TILE},p.y)-${PAD};
        float h=heightAt(p,chop);
        ivec2 u=ivec2(1,0),v=u.yx;
        vec2 l=vec2(heightAt(p-u,chop),heightAt(p-v,chop));
        vec2 r=vec2(heightAt(p+u,chop),heightAt(p+v,chop));
        float stepSize=(chop?${SHORT}.:${LONG}.)/float(size);
        result=vec4(h,(r-l)*(.5/stepSize),(4.*h-dot(l+r,vec2(1.)))/stepSize);
      }`);
    function draw(material,target){
      quad.material=material;renderer.setRenderTarget(target);renderer.render(passScene,passCam);
    }
    let last=-Infinity;
    function update(t){
      // One simulation per displayed near-water frame, independent of
      // the monitor refresh rate. Paused frames reuse the same field.
      if(ctx.view.width>=96||t===last||(ctx.view.width>=12&&t>last&&t-last<1/32))return;
      last=t;evolve.uniforms.time.value=t;
      const saved=renderer.getRenderTarget();
      try{
        draw(evolve,a);
        let src=a,dst=b;
        for(let axis=0;axis<2;axis++){
          butterfly.uniforms.axis.value=axis;
          for(let i=0;i<FFT_BITS;i++){
            butterfly.uniforms.stage.value=i;butterfly.uniforms.src.value=src.texture;
            draw(butterfly,dst);
            const tmp=src;src=dst;dst=tmp;
          }
        }
        pack.uniforms.src.value=src.texture;draw(pack,field);
      }finally{renderer.setRenderTarget(saved)}
    }
    // Prime all three FFT passes while the terrain grid is being built.
    // Restore the render target immediately, before compileAsync polls.
    function warm(){
      const saved=renderer.getRenderTarget(),previous=quad.material;
      try{
        renderer.setRenderTarget(a);
        quad.material=[evolve,butterfly,pack];
        return renderer.compileAsync(passScene,passCam);
      }finally{quad.material=previous;renderer.setRenderTarget(saved)}
    }
    const reset=()=>{last=-Infinity};
    ctx.canvas.addEventListener('webglcontextrestored',reset);
    return {update,warm,dispose(){
      ctx.canvas.removeEventListener('webglcontextrestored',reset);
      for(const obj of [a,b,field,seed,evolve,butterfly,pack,quad.geometry])obj.dispose();
    }};
  }

  const sampling=`
    uniform sampler2D waterFft;
    uniform float analyticTime;
    uniform vec4 waterOrigin;
    varying vec2 surfacePoint;

    // The analytical path also works when the device can sample but
    // cannot render to half-float textures. Integer cycles tile exactly.
    vec4 windWave(vec2 uv,vec2 cycles,float period,float amplitude,float phase){
      vec2 k=cycles*(6.2831853/period);
      float angle=6.2831853*dot(cycles,uv)-analyticTime*sqrt(9.81*length(k))+phase;
      float h=amplitude*cos(angle);
      return vec4(h,-amplitude*sin(angle)*k,h*length(k));
    }
    vec4 analyticWaves(vec2 uv,float tile){
      float period=mix(128.,16.,tile);
      vec4 a=windWave(uv,vec2(3.,1.),period,.261,.7)+windWave(uv,vec2(4.,3.),period,.175,.42);
      vec4 b=windWave(uv,vec2(7.,-1.),period,.1,.19)+windWave(uv,vec2(-3.,11.),period,.054,2.);
      return (a+b)*mix(1.,.116,tile);
    }

    // Periodic gutters allow trilinear filtering even at a tile boundary.
    // Derivatives of fract(uv) would give bright seams, so choose the LOD
    // using the projected footprint before wrapping.
    vec4 waveTile(vec2 uv,float tile,float footprint){
      if(analyticTime>=0.)return analyticWaves(uv,tile)*(1.-smoothstep(4.,17.,footprint));
      float lod=clamp(log2(max(.9,footprint)),0.,4.);
      vec2 p=(fract(uv)*128.+16.5)/160.;
      return textureLod(waterFft,vec2((tile+p.x)*.5,p.y),lod)*
        (1.-smoothstep(11.,24.,footprint));
    }
    vec4 oceanWaves(vec2 p,float pixel){
      vec2 bend=textureLod(grain,p/2048.,2.).rg-.5;
      p+=bend*21.;
      // Periodic in both axes over the 2048-metre floating origin. The
      // second train crosses the first obliquely, breaking up its repeats.
      mat2 crossSea=mat2(9.,-7.,7.,9.)/16.;
      vec4 a=waveTile(p/128.,0.,pixel);
      vec4 b=waveTile((crossSea*p)/128.+vec2(.61,.28),0.,pixel*.72);
      b.yz=b.yz*crossSea;
      return a+.64*b;
    }

  `;
  const lighting=`
    uniform vec4 waterBoatData[12],waterBoatDetailData[12],waterHitData[32],waterHitDetailData[32],waterFlowData[8];
    uniform float waterBoatCount,waterHitCount,waterFlowCount;
    uniform vec3 waterSun,waterAir;
    uniform vec4 localAir;
    uniform vec2 localWind;
    uniform float waterGlow;
    uniform mat3 mirrorRays;
    uniform float mirrorHeight;

    // Fraction of the reflected path beyond the water. Store it in
    // reflection alpha; this works within WebGL2's 16-sampler minimum.
    float reflectedReach(vec3 toEye){
      float height=-dot(toEye,viewMatrix[1].xyz);
      return clamp(1.-mirrorHeight/max(.00001,height),0.,1.);
    }

    // All these distances are in metres in the local tangent plane. The
    // early outs keep a long row of quays from costing 32 sin/exp per pixel.
    void wakes(vec2 p,float pixel,float foamGrain,inout vec2 slope,inout float foam,inout float shade){
      if(pixel>8.)return;
      for(int i=0;i<12;i++){
        if(float(i)>=waterBoatCount)break;
        vec4 b=waterBoatData[i],d=waterBoatDetailData[i];
        vec2 offset=p-b.xy;
        float size=d.x,speed=d.y;
        float reach=size*(2.+speed*7.);
        if(dot(offset,offset)>reach*reach)continue;
        vec2 side=vec2(b.w,-b.z);
        float x=dot(offset,side),s=dot(offset,b.zw);
        // The land shadow map is held between camera moves. A small
        // contact shadow in hull coordinates travels with the waterline
        // and leaves no stationary silhouette after the boat sails by.
        vec2 keel=vec2(x*3.26,s)/size;
        shade=max(shade,(1.-smoothstep(.28,1.16,dot(keel,keel)))*
          (1.-smoothstep(.14,.62,pixel/size)));
        if(speed<.018)continue;
        float aft=max(0.,-s);
        float age=aft/reach;
        float end=1.-smoothstep(.17,1.,age);
        float width=.045*size+aft*.027+.38*pixel;
        float xAbs=abs(x);
        if(xAbs>size*.74+aft*.52+pixel||s>.91*size)continue;
        // Kelvin arms are groups of crests. Break up the tips, leave a
        // weaker train inside each arm, and spread the turbulent centre.
        vec2 uv=(p+waterOrigin.zw)/2048.;
        float lod=clamp(log2(max(.29,pixel*4.)),0.,4.);
        vec3 froth=textureLod(grain,uv*43.+b.zw*clock*.004,lod).rgb-.5;
        float arm=(.56*size-s)*.348+width*(.97*froth.x+.41*froth.z);
        float edge=(xAbs-arm)/width;
        float hull=smoothstep(-size*.78,-size*.14,s)*(1.-smoothstep(size*.48,size*.82,s));
        float trail=end*(1.-smoothstep(.14*size,.66*size,s));
        float run=aft/size;
        float phase=6.2*run-2.56*clock+d.z+.64*froth.g;
        float rib=exp(-1.23*abs(edge))*trail;
        float inner=exp(-abs(edge+2.14)*.73)*trail*smoothstep(.1,1.48,run);
        float center=exp(-xAbs/(.156*size+.094*aft))*smoothstep(.41,.94,run)*end;
        float train=sin(phase-.86*pow(xAbs/size,1.38));
        float curl=sin(1.94*edge+.4*phase)*exp(-.53*abs(edge))*trail;
        float bow=exp(-abs(xAbs-size*.15)/width)*hull;
        float crest=.57+.31*cos(.712*phase)+.51*froth.r;
        float amount=d.w*speed*(1.-smoothstep(.105,.42,pixel/size));
        float sweep=.115*curl+.061*inner*train;
        slope+=amount*(sweep*sign(x)*side-b.zw*(.082*center*train+.066*bow+.28*sweep));
        slope+=amount*(.062*center+.023*inner)*froth.yz;
        float bubbles=smoothstep(.18,.76,foamGrain+.63*froth.z+.28*froth.g);
        float churn=center*(.14+.29*bubbles+.079*train);
        foam+=amount*((.67*bow+.75*rib*crest+.127*inner)*(.29+.86*bubbles)+churn);
      }
      for(int i=0;i<32;i++){
        if(float(i)>=waterHitCount)break;
        vec4 b=waterHitData[i],d=waterHitDetailData[i];
        vec2 offset=p-b.xy;
        float r=d.x,span=d.y;
        if(dot(offset,offset)>span*span)continue;
        float x=dot(offset,vec2(b.w,-b.z)),y=dot(offset,b.zw);
        float u=length(vec2(x,y*.78))/r;
        float rim=smoothstep(.49,.96,u)*exp(-max(u-1.,0.)*.99);
        float amount=d.w*rim*(1.-smoothstep(.52*span,span,length(offset)))*
          (.44+.56*smoothstep(-r,r,y))*(1.-smoothstep(.36*r,1.42*r,pixel));
        float phase=u*11.-clock*2.25+d.z;
        slope+=offset/max(length(offset),.01)*(.044*amount*cos(phase));
        foam+=amount*(.064+.28*max(0.,sin(phase)))*foamGrain;
      }
    }

    // Blend tangents from nearby reaches. Running two current phases
    // prevents shear from accumulating when a bend changes direction.
    vec2 currentAt(vec2 p){
      vec2 v=vec2(0.);float sum=0.;
      for(int i=0;i<8;i++){
        if(float(i)>=waterFlowCount)break;
        vec4 f=waterFlowData[i];
        vec2 delta=(p-f.xy)*f.w;
        float weight=max(0.,1.-dot(delta,delta));
        weight*=weight;
        v+=vec2(sin(f.z),cos(f.z))*weight;sum+=weight;
      }
      return v/max(.08,sum);
    }

    // Stagger expanding rings on two shifted metre grids. Keep the full
    // radius inside a cell and filter crests at the water pixel footprint.
    // Water origin wraps at 2048 metres, exactly eight grain periods.
    vec2 rainRing(vec2 p,float pixel,float time){
      vec4 seed=textureLod(grain,(floor(p)+.5)/256.,0.);
      vec2 arm=fract(p)-(.29+.42*seed.xy);
      float age=fract(time*(.66+.61*seed.z)+seed.w);
      float radius=max(.001,length(arm));
      float trail=radius-age*.265;
      float phase=trail/(.016+.42*pixel);
      float shape=phase*exp(-phase*phase);
      return (arm/radius)*shape*(1.-age)*smoothstep(.0,.08,age);
    }
    struct WaterSurface{vec2 slope;float foam;float crest;float gustField;float hullShade;};
    WaterSurface waves(vec2 p,float pixel,vec2 drift,float exposure,float swell){
      WaterSurface w;
      w.slope=vec2(0.);w.foam=0.;w.crest=0.;w.gustField=.5;w.hullShade=0.;
      if(pixel>=24.)return w;
      vec4 a=oceanWaves(p,pixel);
      mat2 criss=mat2(23.,11.,-11.,23.)/8.;
      vec4 b=waveTile((criss*p)/128.+vec2(.44,.81),0.,pixel*3.18);
      b.yz=b.yz*criss*.314;
      vec4 gustField=textureLod(grain,(p*2.-clock*vec2(.77,.45))/2048.,1.06);
      w.gustField=clamp(.5+2.4*(gustField.g-.5),0.,1.);
      float gust=exposure*(.75+.48*w.gustField)*(.86+.39*length(localWind));
      w.slope=a.yz*swell+b.yz*gust*.63;
      w.crest=(a.x*1.14+a.w*2.1)*swell+b.x*.52*gust;
      if(pixel<3.){
        vec2 q=p+(gustField.xy-.5)*1.9+b.yz*1.3;
        float time=fract(clock/8.);
        vec4 c=waveTile((q-drift*(time*8.))/16.,1.,pixel*8.);
        if(dot(drift,drift)>.00001){
          vec4 other=waveTile((q-drift*(fract(time+.5)*8.))/16.,1.,pixel*8.);
          c=mix(c,other,abs(2.*time-1.));
        }
        mat2 fine=mat2(3.25,-2.25,2.25,3.25);
        vec4 d=waveTile((fine*q)/16.+vec2(.138,.38),1.,pixel*31.62);
        w.slope+=gust*(c.yz+.185*(d.yz*fine));
        w.crest+=(c.w*1.37+c.x*3.7)*gust;
      }
      vec4 froth=textureLod(grain,(p*29.-vec2(.73,.32)*clock*11.)/2048.,clamp(log2(max(.1,pixel*2.9)),0.,4.));
      w.slope+=gust*(froth.xy-.5)*.105*(1.-smoothstep(.13,.61,pixel));
      float rain=localAir.y-localAir.w;
      if(rain>.025&&pixel<.28){
        vec2 rings=rainRing(p,pixel,clock*1.31)+rainRing(p+vec2(21.5,47.5),pixel,clock*1.08);
        w.slope+=rain*(1.-smoothstep(.038,.28,pixel))*(.43*rings+.037*(froth.zw-.5));
      }
      wakes(surfacePoint,pixel,froth.z,w.slope,w.foam,w.hullShade);
      w.foam=clamp(w.foam,0.,1.);
      return w;
    }

    // Project both the level and rippled reflection rays through the
    // same expanded lens. Near the waterline a ray has little distance
    // left to bend, while the sky receives the full angular deflection.
    vec3 waterLight(vec3 body,vec3 eye,vec4 mirrorCoord,WaterSurface w,
                    float exposure,float pixel,float sunMask,float openSea){
      vec3 n=normalize(vec3(-w.slope.x,1.,-w.slope.y));
      float nv=max(.018,dot(eye,n));
      float f=.0204+.9796*pow(max(0.,1.-nv),5.);
      vec3 ray=reflect(-eye,n);
      float warmth=waterGlow;
      vec3 zenith=mix(vec3(.136,.285,.46),vec3(.36,.236,.191),warmth);
      zenith*=mix(vec3(1.),vec3(.075,.135,.243),night);
      zenith=mix(zenith,waterAir*.72,min(.93,localAir.x*.47+localAir.y*.44+abs(localAir.z)));
      vec3 sky=mix(waterAir,zenith,smoothstep(.01,.76,ray.y));
      float alignment=max(0.,dot(ray,sunlight));
      sky+=waterSun*pow(alignment,9.)*(.073+.42*warmth)*(1.-night*.92);
      vec3 reflection=sky;
      float visible=1.;
      if(mirrorPass<.5&&mirrorAmount>.001&&mirrorCoord.w>0.){
        vec2 uv=.5+.5*mirrorCoord.xy/mirrorCoord.w;
        vec3 flatRay=mirrorRays*vec3(-eye.x,eye.y,-eye.z);
        vec3 perturbed=mirrorRays*ray;
        vec2 offset=.083*(perturbed.xy/max(.1,perturbed.z)-flatRay.xy/max(.1,flatRay.z));
        offset*=inversesqrt(1.+dot(offset*vec2(16.,11.),offset*vec2(16.,11.)));
        vec4 base=texture2D(mirrorImage,uv);
        vec2 bent=uv+offset*base.a;
        vec4 tap=texture2D(mirrorImage,bent);
        float reach=min(tap.a,base.a);
        vec3 pic=mix(tap.rgb,texture2D(mirrorImage,uv+.71*offset*reach).rgb,.34);
        vec2 fringe=min(bent,1.-bent);
        float weight=mirrorAmount*smoothstep(.0,.012,min(fringe.x,fringe.y));
        // A rough open sea integrates a broader cone of the sky. Keep
        // horizon light but reduce the contrast of individual cloud edges.
        weight*=1.-.4*openSea;
        reflection=mix(sky,pic,weight);
        visible=mix(1.,smoothstep(.01,.125,pic.g),weight);
      }
      float blend=min(.98,f+.077*(1.-f));
      vec3 col=mix(body,reflection,blend);
      // Unresolved slopes broaden the sun path instead of flickering
      // against the pixel grid as the camera pulls away.
      vec3 h=normalize(eye+sunlight);
      vec3 diff=n-h;
      float dist=dot(diff,diff);
      float sigma=.015+.008*exposure+.054*smoothstep(.26,5.5,pixel)*exposure;
      float rough=sigma*sigma;
      float sparkle=exp(-dist/rough)*(.0017/rough);
      float veil=.084*exp(-dist*59.);
      float sunBreak=1.-clamp(.48*localAir.x+.51*localAir.y+abs(localAir.z)*.64,0.,.96);
      // At low sun the finite disc is reflected by many small facets.
      // The tangent-plane half vector is ill conditioned at grazing angles,
      // so integrate the disc directly about the reflected direction.
      float sunset=1.-smoothstep(.08,.34,sunlight.y);
      float spread=.00034+.00039*exposure+.0011*smoothstep(.24,3.,pixel);
      float path=exp(-(1.-min(alignment,1.))/spread);
      float streak=sunset*(path*.91+.116*exp(-260.*(1.-alignment)));
      col+=waterSun*(sparkle+veil+streak)*(.75+f*.84)*sunMask*visible*(1.-night*.76)*sunBreak;
      col*=1.-.38*w.hullShade;
      vec3 foam=mix(vec3(.75,.852,.824),waterSun*.78,warmth);
      foam*=mix(vec3(1.),vec3(.12,.2,.33),night);
      return mix(col,foam,clamp(w.foam*.79,0.,.91));
    }
  `;

  function install(ctx){
    const {geo,view,uniforms}=ctx;
    // Three's WebGL uniform uploader treats vec4 arrays most reliably as
    // Vector4 objects (rather than a flat typed array), especially on WebGL2
    // drivers that expose the array as a vector uniform block.
    const boats=Array.from({length:MAX_BOATS},()=>new T.Vector4());
    const boatDetail=Array.from({length:MAX_BOATS},()=>new T.Vector4());
    const hits=Array.from({length:MAX_HITS},()=>new T.Vector4());
    const hitDetail=Array.from({length:MAX_HITS},()=>new T.Vector4());
    Object.assign(uniforms,{
      waterBoatData:{value:boats},waterBoatDetailData:{value:boatDetail},waterBoatCount:{value:0},
      waterHitData:{value:hits},waterHitDetailData:{value:hitDetail},waterHitCount:{value:0}
    });
    const flowData=Array.from({length:MAX_FLOWS},()=>new T.Vector4());
    Object.assign(uniforms,{waterFlowData:{value:flowData},waterFlowCount:{value:0}});
    Object.assign(uniforms,{
      waterOrigin:{value:new T.Vector4()},waterEye:{value:new T.Vector2()},waterGlow:{value:0},
      waterSun:{value:ctx.sun.color},waterAir:{value:ctx.scene.fog.color}
    });
    const spectrum=spectralField(ctx,uniforms);

    const fixed=[];
    const registeredCities=new Set();
    let boatCount=0,hitCount=0;

    function fixedHit(x,z,angle,radius,strength=.7,length=radius*2.4,phase=0){
      if(!Number.isFinite(x)||!Number.isFinite(z))return;
      fixed.push({x,z,angle,radius:Math.max(.0007,radius),strength:Math.max(0,strength),
        length:Math.max(.001,length),phase});
    }
    function worldPoint(t,x,z){
      const c=Math.cos(t.angle||0),s=Math.sin(t.angle||0);
      return {x:t.x+.001*(x*c+z*s),z:t.z+.001*(-x*s+z*c)};
    }

    // Bridges and ferry landings are the most legible fixed collision points
    // on the atlas. Only nearby entries are uploaded each frame; the complete
    // list can therefore include every river without adding a shader loop per
    // river segment.
    for(const [i,o] of geo.crossings.entries()){
      // Crossing dimensions are already in map kilometres. Keep the impact
      // core much smaller than the full bridge span so a bridge makes a
      // concentrated standing wave instead of a permanent white stripe.
      const width=Math.max(.012,o.span);
      fixedHit(o.x,o.z,o.bearing??o.angle??0,Math.min(.028,Math.max(.006,width*.13)),o.ferry?.58:.88,
        Math.max(.018,Math.min(.12,width*.34)),i*.73);
    }

    function registerCity(t,p){
      if(!t||registeredCities.has(t.id))return;
      registeredCities.add(t.id);
      // Canal mouths are hard stops. Their short transverse barrier produces
      // a reflected pulse without painting a permanent white line along the
      // whole quay.
      for(const q of p.canals||[]){
        for(const end of [q.from,q.to]){
          const point=q.axis?worldPoint(t,q.at,end):worldPoint(t,end,q.at);
          const sign=end===q.to?1:-1;
          const localAngle=q.axis?(sign>0?0:Math.PI):(sign>0?Math.PI*.5:-Math.PI*.5);
          fixedHit(point.x,point.z,(t.angle||0)+localAngle,
            Math.max(.0013,(q.width||3)*.0005),.52,
            Math.max(.006,(q.width||3)*.00115),end*.017+t.id*.31);
        }
      }
      for(const s of p.spans||[]){
        const point=worldPoint(t,s.x,s.z);
        fixedHit(point.x,point.z,(t.angle||0)+(s.angle||0)+Math.PI*.5,
          Math.max(.0015,(s.width||4)*.0005),s.outer?.45:.72,
          Math.max(.008,(s.length||8)*.00042),s.x*.013+s.z*.007);
      }
      // A few ripples around the platforms and stepped pond edges.
      for(const pond of p.ponds||[]){
        if(!(pond.rx>5&&pond.rz>5))continue;
        for(const [x,z,a] of [
          [pond.x+pond.rx*.48,pond.z,-Math.PI*.5], [pond.x-pond.rx*.48,pond.z,Math.PI*.5],
          [pond.x,pond.z+pond.rz*.48,Math.PI], [pond.x,pond.z-pond.rz*.48,0]
        ]){
          const point=worldPoint(t,x,z);
          fixedHit(point.x,point.z,(t.angle||0)+a,
            Math.max(.0015,Math.min(pond.rx,pond.rz)*.00032),.34,
            Math.max(.009,Math.max(pond.rx,pond.rz)*.00055),x*.009+z*.013);
        }
      }
    }

    // Keep the closest vessels even if a distant city happens to
    // submit its boats before the visible section of river.
    function boat(x,z,angle,speed,size=.004,phase=0,intensity=1){
      if(!Number.isFinite(x)||!Number.isFinite(z)||view.width>12)return;
      const dx=(x-view.x)*1000,dz=(z-view.z)*1000;
      const distance=dx*dx+dz*dz;
      let i=boatCount;
      if(i===MAX_BOATS){
        let worst=distance;
        for(let j=0;j<MAX_BOATS;j++){
          const old=boats[j],cost=old.x*old.x+old.y*old.y;
          if(cost>worst){worst=cost;i=j}
        }
        if(i===MAX_BOATS)return;
      }else boatCount++;
      boats[i].set(dx,dz,Math.sin(angle),Math.cos(angle));
      boatDetail[i].set(Math.max(.45,size*1000),Math.min(1,Math.abs(speed)),phase%TAU,intensity);
    }

    function hit(x,z,angle,radius,strength=.6,length=radius*2.2,phase=0){
      if(hitCount>=MAX_HITS)return;
      const i=hitCount++;
      hits[i].set((x-view.x)*1000,(z-view.z)*1000,Math.sin(angle),Math.cos(angle));
      hitDetail[i].set(radius*1000,Math.max(radius*2.75,length)*1000,phase%TAU,strength);
    }
    let prevX,prevZ,prevWidth,registered=-1,fixedCount=0;
    function begin(){
      const {x,z,width}=view;
      boatCount=0;
      uniforms.waterGlow.value=ctx.lighting.afterglow;
      uniforms.waterOrigin.value.set(x,z,x*1000%2048,z*1000%2048);
      uniforms.waterEye.value.set(ctx.cam.position.x-x,ctx.cam.position.z-z);
      hitCount=fixedCount;
      if(prevX===x&&prevZ===z&&prevWidth===width&&registered===fixed.length)return;
      prevX=x;prevZ=z;prevWidth=width;registered=fixed.length;
      fixedCount=hitCount=0;uniforms.waterFlowCount.value=0;
      if(width>24)return;
      const maxDistance=Math.min(4,width*2.32+.16);
      const near=[];
      for(const item of fixed){
        const dx=item.x-x,dz=item.z-z,d2=dx*dx+dz*dz;
        if(d2<maxDistance*maxDistance)near.push([d2,item]);
      }
      near.sort((a,b)=>a[0]-b[0]);
      for(const [,o] of near.slice(0,MAX_HITS))hit(o.x,o.z,o.angle,o.radius,o.strength,o.length,o.phase);

      fixedCount=hitCount;

      // Sample reaches on a fixed arc-length lattice, rather than rotating
      // all the ripples the moment the camera crosses a polyline vertex.
      const flows=[],seen=new Set();
      const reach=Math.min(3,Math.max(.55,width*.67));
      for(const dz of [0,-reach,reach])for(const dx of [0,-reach,reach]){
        const q=geo.river(x+dx,z+dz,2);
        if(!q||seen.has(q.line))continue;
        seen.add(q.line);
        const stride=Math.max(.17,q.line.width*.81);
        // Some surveys store vertices from the estuary upstream.
        const inlet=q.line.pts[0],outlet=q.line.pts[q.line.pts.length-1];
        const sign=geo.base(inlet.x,inlet.z)<geo.base(outlet.x,outlet.z)?-1:1;
        const mid=Math.round(q.s/stride);
        for(let j=mid-3;j<=mid+3;j++){
          const s=j*stride;
          if(s<0||s>q.line.total)continue;
          const p=q.line.sample(s),before=q.line.sample(s-stride*.53),after=q.line.sample(s+stride*.53);
          const u=(p.x-x)*1000,v=(p.z-z)*1000;
          const angle=Math.atan2((after.x-before.x)*sign,(after.z-before.z)*sign);
          flows.push({u,v,angle,reach:stride*2110,d2:u*u+v*v});
        }
      }
      flows.sort((a,b)=>a.d2-b.d2);
      const count=Math.min(MAX_FLOWS,flows.length);
      for(let i=0;i<count;i++){
        const p=flows[i];
        flowData[i].set(p.u,p.v,p.angle,1/p.reach);
      }
      uniforms.waterFlowCount.value=count;
    }
    function finish(){
      uniforms.waterBoatCount.value=boatCount;
      uniforms.waterHitCount.value=hitCount;
    }

    return {begin,finish,warm:spectrum.warm,update:spectrum.update,dispose:spectrum.dispose,boat,hit,registerCity,
      get boatCount(){return boatCount},get hitCount(){return hitCount}};
  }
  root.HanWater={install,sampling,lighting};
})(window,THREE);
