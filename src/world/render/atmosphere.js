// SPDX-License-Identifier: MPL-2.0
/* Analytic atmosphere, distant vapour and individually seeded courtyard smoke. */
(function(root,T){
  'use strict';
  const {random,clamp,smooth}=HanWorld;
  function hearth(ctx,clouds,smoke){
    const {tex,uniforms}=ctx;
    const seed=random(smoke.length*59+42);
    const base=new T.PlaneGeometry(1,1);
    function field(items,mode){
      const geo=new T.InstancedBufferGeometry();
      geo.setAttribute('position',base.attributes.position);
      geo.setAttribute('uv',base.attributes.uv);
      geo.setIndex(base.getIndex());
      const info=new T.InstancedBufferAttribute(new Float32Array(items.flat()),4);
      geo.setAttribute('origin',info);geo.instanceCount=items.length;
      const mat=new T.ShaderMaterial({
        transparent:true,depthTest:true,depthWrite:false,fog:true,
        uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),clock:uniforms.clock,grain:{value:tex.grain}},
        defines:{TYPE:mode},
        vertexShader:`attribute vec4 origin;
          uniform float clock;
          varying vec2 v;
          varying vec3 fade;
          #include <fog_pars_vertex>
          void main(){
            v=uv-.5;
            float seed=origin.w;
            vec3 p=origin.xyz;
            vec2 size;
            #if TYPE==0
              float t=fract(clock*.132+seed);
              float s=t*(15.+fract(p.x*.315)*9.);
              p.y+=s;
              p.x-=s*(t*.67+.14)+sin(1.42*clock+p.x+seed)*t*.5;
              p.z+=s*(t*.23-.073)+cos(1.27*clock+p.z+seed)*t*.34;
              size=vec2(1.51+10.32*t,2.12+9.63*t);
              fade=vec3(smoothstep(0.,.075,t)*(1.-smoothstep(.04,1.,t))*.194,t,seed);
            #endif
            vec4 mvPosition=modelViewMatrix*vec4(p,1.);
            mvPosition.xy+=size*position.xy*.001;
            gl_Position=projectionMatrix*mvPosition;
            #include <fog_vertex>
          }`,
        fragmentShader:`varying vec2 v;
          varying vec3 fade;
          uniform sampler2D grain;
          #include <fog_pars_fragment>
          void main(){
            vec2 uv=v+vec2(.61*fade.z,.29*fade.z+fade.y*.14);
            float a=texture2D(grain,uv*.013).g;
            float b=texture2D(grain,uv*.040).r;
            float edge=dot(v,v)*4.+.29*(b-.5)+.34*(a-.5);
            float mask=(1.-smoothstep(.02,.93,edge))*fade.x*(.5+.8*a+.21*b);
            #if TYPE==0
              vec3 color=mix(vec3(.59,.596,.558),vec3(.88,.84,.72),fade.y);
            #endif
            gl_FragColor=vec4(color,mask);
            #include <colorspace_fragment>
            #include <fog_fragment>
          }`
      });
      const mesh=new T.Mesh(geo,mat);
      mesh.frustumCulled=false;mesh.renderOrder=3+mode;
      mesh.userData.privateMaterial=true;clouds.add(mesh);
      return mesh;
    }
    const stacks=[];
    for(const [x,y,z] of smoke) {
      const phase=seed();
      if(phase<.23)continue;
      for(let k=0;k<12;k++)stacks.push([x,y,z,phase+k/12]);
    }
    return stacks.length?field(stacks,0):null;
  }


  function ridgelines(ctx){
    const {scene,uniforms}=ctx;
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2,2160,1),new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,
      uniforms:{heights:uniforms.heights,outerHeights:uniforms.outerHeights,outerGrid:uniforms.outerGrid,
        air:{value:scene.fog.color},key:uniforms.sunlight,localAir:uniforms.localAir,
        night:uniforms.night,ground:uniforms.center,grain:uniforms.grain},
      vertexShader:`uniform sampler2D heights,outerHeights,grain; uniform vec4 ground;
        varying float opacity,range,top,luma,sight;
        ${HanLandscape.atlasHeight}
        float h(vec2 q){
          return baseHeight(q)*.001;
        }
        void main(){
          float a=position.x*3.141593;
          vec2 d=vec2(sin(a),cos(a));
          float r=max(1.15,ground.z*2.53);
          float best=-.13;
          range=180.;luma=0.;
          // Sample the true skyline in this azimuth. Atmosphere and Earth's
          // curvature reduce the visibility of very distant summits.
          for(int i=0;i<61;i++){
            vec2 q=cameraPosition.xz+d*r;
            float m=h(q);
            float angle=(m*1.18-cameraPosition.y-.0000667*r*r)/r;
            if(angle>best){
              best=angle;range=r;
              luma=clamp((h(q+vec2(-.44,.25))-h(q+vec2(.44,-.25)))*1.67,-1.,1.);
            }
            r*=1.089;
          }
          top=max(.0,min(.396,best));
          float y=mix(-.13,top,uv.y);sight=y;
          opacity=.93*smoothstep(.0,.008,best);
          vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*vec3(d.x,y,d.y),1.);
          gl_Position=p.xyww;
        }`,
      fragmentShader:`uniform vec3 air;uniform float night;uniform vec4 localAir;
        varying float opacity,range,top,luma,sight;
        void main(){
          vec3 distant=mix(air*vec3(.44,.53,.65),air,.36*smoothstep(0.,51.,range));
          float veil=min(1.,localAir.y*.82+abs(localAir.z)+.23*localAir.x);
          gl_FragColor=vec4(distant*(1.+.026*luma),opacity*.83*smoothstep(-.041,.111,sight)*(1.-veil));
          #include <colorspace_fragment>
        }`
    }));
    mesh.frustumCulled=false;mesh.renderOrder=-1;mesh.name='远岫';scene.add(mesh);
    return mesh;
  }

  function install(ctx){
    const hills=ridgelines(ctx);
    const {scene,tex,view,uniforms}=ctx;
    const u={
      clouds:{value:tex.cumulus},west:{value:tex.horizon},air:{value:scene.fog.color},clock:uniforms.clock,
      sun:uniforms.sunlight,afterglow:{value:0},night:uniforms.night,localAir:uniforms.localAir,grain:uniforms.grain
    };
    const sky=new T.Mesh(new T.SphereGeometry(1,32,18),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,depthTest:true,uniforms:u,
      vertexShader:`varying vec3 direction;
        void main(){
          direction=position;
          vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=p.xyww;
        }`,
      fragmentShader:`uniform sampler2D clouds,west,grain;
        uniform vec4 localAir;
        varying vec3 direction;
        uniform vec3 air,sun;
        uniform float clock,afterglow,night;
        float hash(vec2 p){return fract(sin(dot(p,vec2(24.637,37.11)))*42236.4);}
        void main(){
          vec3 d=normalize(direction);
          float y=max(.002,d.y);
          float glow=max(.0,dot(d,sun));
          float altitude=smoothstep(-.007,.108,y);
          // Equirectangular captures rotate with the sunlight. Drift is
          // strongest overhead and vanishes along the horizon.
          vec3 drift=normalize(vec3(d.x+sin(clock*.006)*y*.23,d.y,d.z));
          float azimuth=atan(drift.x*sun.z-drift.z*sun.x,dot(drift.xz,sun.xz));
          vec2 at=vec2(.596+azimuth*.159155,.512+asin(clamp(drift.y,0.,.999))*.31831);
          // atan wraps by a full turn across the panorama seam. A raw
          // derivative there selects a very blurry mip for one pixel.
          vec2 dx=dFdx(at),dy=dFdy(at);
          dx.x-=round(dx.x);dy.x-=round(dy.x);
          vec3 weather=textureGrad(clouds,at,dx,dy).rgb;
          vec3 evening=textureGrad(west,at,dx,dy).rgb;
          float cloud=smoothstep(.42,.93,weather.r);
          vec3 amber=mix(vec3(.127,.207,.336),vec3(.99,.642,.358),cloud);
          vec3 tint=mix(weather*vec3(1.09,1.12,1.),mix(amber,evening,.67),afterglow);
          tint=mix(tint,tint*vec3(.061,.105,.21),night);
          // Thin streaks of high cloud are projected in sky space. Keep
          // them stable under panning and share them with the mirror lens.
          vec2 p=d.xz/(y+.072)*vec2(.033,.089)-clock*vec2(.00013,-.000065);
          vec4 bands=texture2D(grain,p*.18);
          vec4 plume=texture2D(grain,p+bands.rg*.024);
          float cirrus=smoothstep(.45,.72,.48*plume.g+.32*bands.r+
            .2*texture2D(grain,p*2.86+plume.rb*.023).a);
          float sunset=afterglow*(1.-night);
          float line=smoothstep(.0,.063,y)*(1.-smoothstep(.105,.294,y));
          vec3 sky=mix(air,tint,smoothstep(.0,.215,d.y));
          vec3 thread=mix(vec3(.92,.92,.89),vec3(.99,.51,.22),afterglow);
          thread=mix(thread,vec3(.106,.17,.29),night);
          float edge=smoothstep(.0,.03,y);
          sky=mix(sky,thread,cirrus*line*(.08+.25*sunset+.09*night));
          float angle=length(d-sun);
          // Separate the angular disc and its warm aureole. A broad white
          // lobe would clip the whole horizon in the normalised framebuffer.
          float aureole=exp(-angle*7.7)*.28+exp(-angle*35.)*.32;
          float veil=(1.-.49*cirrus*line)*(1.-.45*cloud*altitude);
          vec3 gold=mix(vec3(.72,.41,.162),vec3(.044,.116,.32),night);
          sky+=edge*veil*(aureole+.103*pow(glow,8.))*gold;
          float radius=mix(.0105,.0145,night);
          float blur=max(.0005,fwidth(angle));
          float disc=1.-smoothstep(radius-blur,radius+blur,angle);
          vec3 core=mix(vec3(1.,.988,.80),vec3(.83,.904,1.),night);
          float ringing=exp(-max(0.,angle-radius)*129.)*.39;
          sky=mix(sky,core,clamp((disc+ringing)*veil,0.,1.)*edge);
          if(night>.1){
            vec2 sp=vec2(atan(d.x,d.z),asin(y))*496.;
            sky+=night*smoothstep(.9987,1.,hash(floor(sp)))*(.05+.65*hash(floor(sp)+11.))*(1.-cloud)*altitude*(1.-smoothstep(.05,.48,length(fract(sp)-.5)));
          }
          // The lower ceiling follows the view ray, including in the
          // mirrored water camera. Keep the same colour at the horizon.
          float storm=localAir.y,ds=max(localAir.z,0.),fog=max(-localAir.z,0.);
          float cover=smoothstep(.12,1.,localAir.x);
          if(cover+ds+fog>.002){
            vec2 uv=d.xz/(.16+y)*.042-clock*vec2(.00098,-.00025);
            vec4 low=texture2D(grain,uv),fine=texture2D(grain,uv*3.+low.xy*.013);
            float grainy=.58*low.r+.28*fine.g+.14*low.a;
            float billow=.52*weather.g+.48*grainy;
            vec3 layer=mix(vec3(.269,.331,.403),vec3(.105,.147,.186),storm);
            layer+=billow*vec3(.313,.346,.372)+localAir.w*.19;
            layer*=mix(vec3(1.),vec3(.057,.098,.18),night);
            layer=mix(layer,air,max(ds,fog)*.89);
            float opacity=clamp(cover*(.65+.45*billow)+storm*.55+fog+ds,.0,.984);
            sky=mix(sky,mix(air,layer,smoothstep(.0,.36,d.y)),opacity);
          }
          gl_FragColor=vec4(sky,1.);
          #include <colorspace_fragment>
        }`
    }));
    sky.frustumCulled=false;sky.renderOrder=99;sky.name='天光';scene.add(sky);
    function update(){
      hills.visible=ctx.pitch<.72&&view.width<13;
      u.afterglow.value=ctx.lighting.afterglow;
    }
    return {update};
  }
  root.HanAtmosphere={install,hearth};

})(window,THREE);
