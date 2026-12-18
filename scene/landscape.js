/* Continuous Lambert grid in km. High and low elevation bytes are split so
 * bilinear filtering works without the optional float-filter extension. */
(function(root,T){
  'use strict';
  const {W,H,R,clamp,smooth,mix,noise,random}=HanWorld;
  function texture(bytes,w,h){
    const t=new T.DataTexture(bytes,w,h,T.RGBAFormat);
    t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
    return t;
  }
  function fields(geo){
    const {earth,coast,fine}=geo.raw,v=new Uint8Array(earth.length*4),stride=(W+1)*5;
    for(let i=0,k=0;i<earth.length;i++,k+=4){
      const h=earth[i];
      v[k]=h>>8;v[k+1]=h&255;
      v[k+2]=coast[i]===1&&geo.lakes.length<2?124:coast[i]>1?Math.min(255,132+coast[i]):0;
      const mid=(earth[i-5]+earth[i+5]+earth[i+stride]+earth[i-stride])*.25;
      v[k+3]=i<stride||i>=earth.length-stride?126:clamp(125+(h-mid)*.217,0,255);
    }
    // Land leaves the ocean-depth byte unused. Below 0.18, store a
    // catchment's suspended sediment instead. Interpolate across banks
    // at the country grid scale, then apply only to the fine water mask.
    const turbidity={黄河:1,渭水:.74,泾河:.82,泾水:.82,汾水:.67,洛水:.42,无定河:.86,
      济水:.48,漳水:.32,长江:.24,长江东汊:.39,汉水:.14,淮水:.33,汴水:.36,洹水:.25};
    for(const line of geo.rivers){
      const weight=turbidity[line.name];
      if(!weight)continue;
      for(let i=1;i<line.pts.length;i++){
        const a=line.pts[i-1],b=line.pts[i],steps=Math.ceil(b.s-a.s);
        for(let j=0;j<steps;j++){
          const x=mix(a.x,b.x,j/steps),z=mix(a.z,b.z,j/steps);
          const silt=weight*(line.name==='黄河'?.06+.94*smooth(1090,1670,x):
            line.name==='长江'?.45+1.16*smooth(1890,2350,x):1);
          for(let n=Math.max(0,Math.floor(z)-2);n<=Math.min(H,z+3);n++)
            for(let m=Math.max(0,Math.floor(x)-2);m<=Math.min(W,x+3);m++){
              const k=4*(n*(W+1)+m)+2;
              if(v[k]>46)continue;
              const u=m-x,w=n-z;
              v[k]=Math.max(v[k],Math.round(45*silt*(1-smooth(1.93,9.03,u*u+w*w))));
            }
        }
      }
    }
    const t=texture(v,W+1,H+1);
    const u=new Uint8Array(R*R*4),near=texture(u,R,R);
    const {sites,read}=geo.raw.survey;
    const sheets=new Map();
    for(const {size} of sites)if(!sheets.has(size))sheets.set(size,texture(new Uint8Array(size*size*4),size,size));
    let micro=sheets.get(sites[0].size);
    let id=-1,highId=-1;
    function update(panel,station){
      if(station&&station.id!==highId){
        highId=station.id;
        const {size}=station;
        const values=read(station);
        micro=sheets.get(size);
        const detailed=micro.image.data;
        for(let i=0;i<size*size;i++){
          detailed[i*4]=values[i]>>8;detailed[i*4+1]=values[i]&255;
        }
        micro.needsUpdate=true;
      }
      if(!panel||panel.id===id)return;
      id=panel.id;
      for(let i=0,j=id*R*R;i<R*R;i++,j++){
        u[i*4]=fine[j]>>8;u[i*4+1]=fine[j]&255;
      }
      near.needsUpdate=true;
    }
    return {t,near,get micro(){return micro},update};
  }
  function territory(geo){
    const w=630,h=567,buffer=new Uint8Array(w*h*4);
    const tex=texture(buffer,w,h),id=new Uint16Array(w*h);
    let sig='';
    for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
      const x=i*W/w+noise(i*.046,j*.046)*21+noise(i*.16,j*.16)*7-14;
      const z=j*H/h+noise(j*.046,i*.046)*21+noise(j*.17,i*.17)*7-14;
      let d=Infinity;
      for(let l=0;l<geo.towns.length;l++){
        const c=geo.towns[l],dd=(x-c.x)**2+(z-c.z)**2;
        if(dd<d){id[k]=l;d=dd}
      }
      if(d>290*290)id[k]=65535;
    }
    const hues=Han.palette.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)));
    function draw(cities){
      const key=cities.map(c=>c.f).join(',');
      if(sig===key)return;
      sig=key;
      const f=Uint8Array.from(id,i=>cities[i]?.f??255);
      for(let k=0;k<f.length;k++){
        const edge=(k%w&&f[k]!==f[k-1])||(k>=w&&f[k]!==f[k-w]);
        const col=edge?[253,192,103]:hues[f[k]]||[50,51,55];
        buffer.set(col,k*4);buffer[k*4+3]=edge?255:f[k]===255?49:148;
      }
      tex.needsUpdate=true;
    }
    return {tex,draw};
  }
  function canvas(size){
    const c=document.createElement('canvas');c.width=c.height=size;
    const ink=c.getContext('2d',{alpha:false});
    const tex=new T.CanvasTexture(c);tex.flipY=false;tex.anisotropy=4;
    return {ink,tex,size};
  }
  // R waterways, G roads and B urban footprints, in ground coordinates.
  function layers(ctx){
    const {geo,view,uniforms}=ctx,all=canvas(3072),local=canvas(innerWidth<700?1280:1792);
    let x=0,z=0,radius=0,parcelMasks;
    // The foreground survey can end well below the visible horizon at a
    // low camera pitch. Sample an intermediate catchment before the atlas
    // to keep both banks of a narrow river continuous into the distance.
    const regional=canvas(innerWidth<700?1024:1536);
    const origin=new T.Vector4(),chartRect=new T.Vector4();
    let catchment=0,rx=0,rz=0;
    Object.assign(uniforms,{chart:{value:all.tex},chartRect:{value:chartRect},sheet:{value:local.tex},frame:{value:origin}});
    function paint({ink:g,size,tex},x,z,r,whole){
      const scale=size/(r*2),thin=1/scale;
      g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';
      g.fillStyle='#000';g.fillRect(0,0,size,size);
      g.setTransform(scale,0,0,scale,size*.5-x*scale,size*.5-z*scale);
      g.lineJoin=g.lineCap='round';
      function stroke(q,w){
        const v=q.pts;
        if(!whole&&r<126&&v[0].width){
          // Lay down one continuous ribbon for each depth band. Fill the
          // overlapping round joins just once, including on very tight bends.
          const pad=r+q.width*1.4;
          g.fillStyle=g.strokeStyle;g.beginPath();
          const half=p=>Math.max(thin*.52,.5*p.width*w/q.width);
          const cap=(p,d)=>{
            g.moveTo(p.x+d,p.z);g.arc(p.x,p.z,d,0,Math.PI*2);
          };
          let prev=-1;
          for(let i=1;i<v.length;i++){
            const a=v[i-1],b=v[i];
            if(Math.min(a.x,b.x)>x+pad||Math.max(a.x,b.x)<x-pad||
               Math.min(a.z,b.z)>z+pad||Math.max(a.z,b.z)<z-pad)continue;
            const n=Math.max(.00001,b.s-a.s),nx=(a.z-b.z)/n,nz=(b.x-a.x)/n;
            const u=half(a),t=half(b);
            if(i!==prev+1)cap(a,u);
            g.moveTo(a.x-nx*u,a.z-nz*u);
            g.lineTo(b.x-nx*t,b.z-nz*t);
            g.lineTo(b.x+nx*t,b.z+nz*t);
            g.lineTo(a.x+nx*u,a.z+nz*u);
            g.closePath();cap(b,t);
            prev=i;
          }
          g.fill();
          return;
        }
        g.lineWidth=w;g.beginPath();g.moveTo(v[0].x,v[0].z);
        for(let i=1;i<v.length;i++)g.lineTo(v[i].x,v[i].z);
        g.stroke();
      }
      g.globalCompositeOperation='lighter';
      g.fillStyle='#ff0000';
      for(const l of geo.lakes){
        if(l.w>x+r||l.e<x-r||l.n>z+r||l.s<z-r)continue;
        g.beginPath();
        for(const line of l.rings){
          g.moveTo(...line[0]);
          for(const p of line)g.lineTo(...p);
          g.closePath();
        }
        g.fill('evenodd');
      }
      for(const river of geo.rivers){
        if(!river.contains(x,z,r+3))continue;
        const strength=whole?clamp(river.width*1.62,.36,1):1;
        if(!whole&&r<76&&river.width>thin*2.5){
          const w=river.width,f=Math.min(.103,.158*w+.012);
          for(const [opacity,span] of [[.036,w+f],[.044,w+f*.54],[.049,w+f*.23],[.581,w],[.155,w*.947],[.16,w*.764]]){
            g.strokeStyle='rgba(255,0,0,'+opacity+')';
            stroke(river,span);
          }
          continue;
        }
        g.strokeStyle='rgba(255,0,0,'+strength+')';
        stroke(river,Math.max(thin*(whole?(river.width>.39?4.1:1.88):river.width>.4?1.9:1.12),river.width));
      }
      if(!whole&&r<1370){
        for(const route of geo.tracks)if(route.contains(x,z,r+.1)){
          if(r<8){g.strokeStyle='rgba(0,255,0,.16)';stroke(route,.021)}
          g.strokeStyle='#00ff00';
          stroke(route,Math.max(.011,thin*.82));
        }
      }
      g.fillStyle='#0000ff';
      if(r<27)for(const o of geo.vistas){
        if(o.heading==null||Math.abs(o.x-x)>r+1||Math.abs(o.z-z)>r+1)continue;
        g.save();g.translate(o.x,o.z);g.rotate(-o.heading);
        if(o.name==='褒斜道')g.fillRect(-.024,-.355,.051,.71);
        else {
          g.fillRect(-.049,-.051,.098,.098);
          g.fillRect(-.19,-.013,.38,.026);
        }
        g.restore();
      }
      // Remote works need the same ground mask as the suburb, even when
      // the camera is kilometres from the city that owns them.
      if(ctx.parcelMasks&&r<14){
        const {town:c,masks,rotated,routes}=ctx.parcelMasks;
        g.save();g.translate(c.x,c.z);g.rotate(-c.angle);g.scale(.001,.001);
        for(let i=0;i<masks.length;i+=2)g.fillRect(masks[i]-26,masks[i+1]-26,52,52);
        for(let i=0;i<rotated.length;i+=3){
          g.save();g.translate(rotated[i],rotated[i+1]);g.rotate(-rotated[i+2]);
          g.fillRect(-23,-23,46,46);g.restore();
        }
        let width=0;
        const finish=()=>{
          if(!width)return;
          g.strokeStyle='#0000ff';g.lineWidth=width+3;g.stroke();
          g.strokeStyle='#00ff00';g.lineWidth=width;g.stroke();
        };
        for(let i=0;i<routes.length;i+=5){
          if(routes[i+4]!==width){finish();g.beginPath();width=routes[i+4]}
          g.moveTo(routes[i],routes[i+1]);g.lineTo(routes[i+2],routes[i+3]);
        }
        finish();
        g.restore();
      }
      for(const c of geo.towns){
        if(Math.abs(c.x-x)>r+5||Math.abs(c.z-z)>r+5)continue;
        g.save();g.translate(c.x,c.z);g.rotate(-c.angle);
        const w=Math.max(thin*1.68,c.w),d=Math.max(thin*1.35,c.d);
        const p=ctx.cities?.plans[c.id];
        if(p&&r<36){
          g.scale(.001,.001);
          g.beginPath();
          for(const a of p.nodes)g.lineTo(...a);
          g.closePath();g.fill();
          if(r<14){g.strokeStyle='#0000ff';g.lineWidth=228;g.stroke()}
          if(r<14){
            const ring=p.moat?p.moat+36:23;
            const path=HanPlans.parallel(p.nodes,ring);
            g.strokeStyle='rgba(0,255,0,.46)';g.lineWidth=4.3;
            g.beginPath();for(const a of path)g.lineTo(...a);g.closePath();g.stroke();
            for(const a of p.gates){
              g.save();g.translate(a.x,a.z);g.rotate(-a.angle);
              const spread=(a.main?8.7:5.6);
              g.strokeStyle='rgba(0,255,0,.62)';g.lineWidth=spread;
              g.beginPath();g.moveTo(0,-4);g.lineTo(0,ring+21);g.stroke();
              g.strokeStyle='rgba(0,255,0,.43)';g.lineWidth=3.82;
              for(const sign of [-1,1]){
                g.beginPath();g.moveTo(0,ring+7);g.quadraticCurveTo(sign*17,ring+27,sign*43,ring+3);g.stroke();
              }
              g.restore();
            }
          }
        }else g.fillRect(-w*.5,-d*.5,w,d);
        g.restore();
      }
      tex.needsUpdate=true;
    }
    paint(all,W/2,W/2,W/2,true);
    function update(){
      const w=view.width;
      if(parcelMasks!==ctx.parcelMasks){parcelMasks=ctx.parcelMasks;radius=0}
      if(w<48){
        if(catchment<4.82*w||catchment>Math.max(17.51,12*w)||
          Math.max(Math.abs(rx-view.x),Math.abs(rz-view.z))>catchment*.21){
          rx=view.x;rz=view.z;catchment=Math.max(17.5,7.5*w);
          paint(regional,rx,rz,catchment,false);
        }
        uniforms.chart.value=regional.tex;
        chartRect.set(rx,rz,.5/catchment,1);
      }else{
        uniforms.chart.value=all.tex;chartRect.set(W/2,W/2,1/W,0);
      }
      if(w>1390){origin.w=0;return}
      if(radius&&Math.abs(x-view.x)<radius*.32&&Math.abs(z-view.z)<radius*.32&&w<radius*.91&&w>radius*.38){origin.w=1;return}
      radius=1.62*w;
      x=view.x;z=view.z;
      paint(local,x,z,radius,false);
      origin.set(x,z,.5/radius,1);
    }
    return {update};
  }

  // A periodic microtopography map of overlapping broadleaf crowns. Channels
  // hold the X/Z derivatives, canopy occlusion and an individual crown tint.
  function crowns(){
    const n=512,total=n*n,h=new Float32Array(total),tint=new Uint8Array(total);
    const rnd=random(4577);
    const at=(x,z)=>(x&511)+((z&511)<<9);
    for(let i=0;i<4900;i++){
      const x=Math.floor(rnd()*n),z=Math.floor(rnd()*n),radius=2.8+rnd()*7.9;
      const size=Math.ceil(radius*1.19),color=45+Math.floor(206*rnd());
      const y=radius*(.96+rnd()*.64),lean=rnd()*.42-.21;
      const k=.82+rnd()*.51;
      for(let j=-size;j<=size;j++)for(let l=-size;l<=size;l++){
        const q=(l+j*lean)**2+(j*k)**2;
        if(q>=radius*radius)continue;
        const v=at(x+l,z+j),a=Math.sqrt(1-q/(radius*radius));
        const height=y*(.37+.63*a)+.7*rnd();
        if(height>h[v]){h[v]=height;tint[v]=color}
      }
    }
    const bytes=new Uint8Array(total*4);
    for(let j=0,i=0;j<n;j++)for(let k=0;k<n;k++,i++){
      const dx=h[at(k-1,j)]-h[at(k+1,j)],dz=h[at(k,j-1)]-h[at(k,j+1)];
      const d=Math.sqrt(dx*dx+dz*dz+9.15);
      const canopy=Math.max(h[at(k-5,j-2)],h[at(k+4,j-1)],h[at(k,j+3)],h[at(k-2,j+6)]);
      bytes[i*4]=128+dx*125/d;bytes[i*4+1]=128+dz*125/d;
      bytes[i*4+2]=clamp(152+(h[i]-canopy)*8.36+(h[i]-6)*8.9,12,249);
      bytes[i*4+3]=tint[i];
    }
    const texture=new T.DataTexture(bytes,n,n,T.RGBAFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;texture.needsUpdate=true;
    return texture;
  }

  function install(ctx){
    const {geo,scene,view,tex,uniforms}=ctx;
    const relief=fields(geo),regions=territory(geo),map=layers(ctx);
    Object.assign(uniforms,{
      meadow:{value:tex.meadow},rockMap:{value:tex.cliff},grain:{value:tex.grain},outcrop:{value:tex.rock_06},gravel:{value:tex.grass_path_2},
      heights:{value:relief.t},localHeights:{value:relief.near},province:{value:regions.tex},incline:{value:tex.slope},
      survey:{value:new T.Vector4()},detailHeights:{value:relief.micro},
      field:{value:new T.Vector4()},center:{value:new T.Vector4()},heading:{value:new T.Vector4()},climate:{value:tex.biome},crowns:{value:crowns()},
      mirrorImage:{value:tex.grain},mirrorAmount:{value:0},mirrorView:{value:new T.Matrix4()},
      sunlight:{value:new T.Vector3()},mirrorPass:{value:0}
    });
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=layersV+shader.vertexShader
       .replace('#include <beginnormal_vertex>',placeVertex)
       .replace('#include <begin_vertex>','vec3 transformed=land;');
      shader.fragmentShader=surfaceF+shader.fragmentShader
       .replace('#include <map_fragment>',rockAndSoil)
       .replace('#include <normal_fragment_maps>',reliefNormal)
       .replace('#include <opaque_fragment>',lightWater)
       .replace('#include <fog_fragment>',boundary);
    };
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2,innerWidth<720?352:612,innerWidth<720?316:486),mat);
    mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.name='实测地貌';mesh.renderOrder=-3;scene.add(mesh);
    const woodland=hillside(ctx);
    function compose(){
      const c=geo.panel;
      const {aspect}=ctx.size();
      const s=geo.station;
      relief.update(c,s);
      uniforms.detailHeights.value=relief.micro;
      uniforms.survey.value.set(s?.x||0,s?.z||0,s?geo.highWeight:0,s?.step||16);
      uniforms.field.value.set(c?.ix||0,c?.iz||0,c?geo.localWeight:0,geo.exaggeration*.001);
      uniforms.center.value.set(view.x,view.z,view.width,aspect);
      uniforms.heading.value.set(Math.cos(view.yaw),Math.sin(view.yaw),Math.sin(ctx.pitch),Math.cos(ctx.pitch));
    }
    function update(){
      map.update();
      woodland();
      uniforms.sunlight.value.subVectors(ctx.sun.position,ctx.sun.target.position).normalize();
    }
    return {regions,mesh,compose,update};
  }

  // Some drivers quantise an interpolated high byte before it is combined
  // with the low byte. Decode each grid point first, then interpolate in
  // metres, so a contour crossing 256 m cannot turn into a vertical seam.
  const interpolateHeight=`
    float heightSample(sampler2D grid,ivec2 p){
      return dot(texelFetch(grid,p,0).rg,vec2(65280.,255.));
    }
    float interpolateGrid(sampler2D grid,vec2 p){
      vec2 end=vec2(textureSize(grid,0)-ivec2(1));
      p=clamp(p,vec2(0.),end);
      ivec2 a=ivec2(min(floor(p),end-1.));
      vec2 f=p-vec2(a);
      float north=mix(heightSample(grid,a),heightSample(grid,a+ivec2(1,0)),f.x);
      float south=mix(heightSample(grid,a+ivec2(0,1)),heightSample(grid,a+ivec2(1,1)),f.x);
      return mix(north,south,f.y);
    }
    float heightAt(vec2 q){
      vec2 h=q-survey.xy;
      float blend=survey.z*(1.-smoothstep(7.4,10.91,max(abs(h.x),abs(h.y))));
      float fine=0.;
      if(blend>0.){
        fine=interpolateGrid(detailHeights,(h+11.)*survey.w);
        if(blend>=1.)return fine;
      }
      vec2 k=q-field.xy;
      float factor=field.z*(1.-smoothstep(11.,15.5,max(abs(k.x),abs(k.y))));
      float large=0.;
      if(factor<1.)large=interpolateGrid(heights,q);
      if(factor>0.)large=mix(large,interpolateGrid(localHeights,k*4.+64.),factor);
      return mix(large,fine,blend);
    }
  `;
  const layersV=`
    uniform sampler2D heights,localHeights,detailHeights,grain,sheet;
    uniform vec4 survey;
    uniform vec4 frame;
    uniform vec4 field,center,heading;
    varying vec3 landPosition,vTop;
    varying float trueAltitude;
    ${interpolateHeight}
  `;
  const placeVertex=`
    float wScene=center.z;
    float v=-position.y;
    float aspectH=max(1.,1.06/center.w);
    float stretch=1.+pow(max(0.,-v),3.)*max(0.,1.-heading.z)*1.38;
    float dz=v*aspectH*(.77+.35*heading.w);
    dz-=pow(max(0.,-v),5.)*(.34+heading.w*8.35)*aspectH;
    // Keep a true mountain skyline when the camera is only metres above
    // the ground. Use the outermost rows only, leaving the near grid dense.
    dz-=pow(max(0.,-v),13.)*heading.w*(1.-smoothstep(.18,2.4,wScene))*min(36.,2.45/wScene);
    float dx=position.x*(.65+.34*max(-v,0.)*heading.w+max(.0,-dz)*.31)*stretch;
    vec2 ground=center.xy+wScene*vec2(dx*heading.x+dz*heading.y,dz*heading.x-dx*heading.y);
    ${elevationGLSL()}
    vTop=objectNormal;
    trueAltitude=alti;
    landPosition=land;
  `;
  function elevationGLSL(){return `
    float alti=heightAt(ground);
    float r=clamp(wScene*.00136,mix(.146,.043,survey.z),2.5);
    float hx=heightAt(ground-vec2(r,0.))-heightAt(ground+vec2(r,0.));
    float hz=heightAt(ground-vec2(0.,r))-heightAt(ground+vec2(0.,r));
    float pitchScale=min(field.w,.0027)+.0012*smoothstep(6.,1000.,wScene);
    vec3 objectNormal=normalize(vec3(hx*pitchScale,2.*r,hz*pitchScale));
    vec2 rel=(ground-frame.xy)*frame.z;
    float nearFade=frame.w*(1.-smoothstep(.39,.499,max(abs(rel.x),abs(rel.y))));
    vec3 features=texture2D(sheet,rel+.5).rgb*nearFade;
    float mountains=smoothstep(.023,.39,length(vec2(hx,hz))*.0005/r);
    // Sub-grid debris and rock spurs follow the terrain, with a short
    // wavelength confined to the immediate foreground.
    vec3 a=texture2D(grain,ground*.0091).rgb;
    vec3 b=texture2D(grain,ground*.031+a.yz*.004).rgb;
    vec3 c=texture2D(grain,ground*.106+b.xy*.003).rgb;
    float heightNoise=(abs(a.y-.43)-.181)*105.+(b.g-.5)*35.+(c.z-.5)*9.;
    float heightDetail=heightNoise*mountains*(1.-.76*survey.z)*smoothstep(.82,6.,wScene);
    // Small-scale drainage grooves and ledges follow the change in relief.
    // Fade out below the distance at which roads and buildings are resolved.
    vec2 grooved=ground+vec2(alti*.00018,-alti*.000074);
    vec3 seams=texture2D(grain,grooved*.058+b.xy*.0042).rgb;
    vec3 shards=texture2D(grain,grooved*.136+seams.rb*.0033).rgb;
    float facets=(.239-abs(seams.r-.49))*34.+(shards.x-.5)*8.2;
    heightDetail+=facets*mountains*smoothstep(.64,4.35,wScene)*(1.-smoothstep(10.,25.,wScene));
    heightDetail*=1.-smoothstep(.031,.79,max(features.g,features.r+features.b));
    float carve=-smoothstep(.05,.68,features.r)*1.88*(1.-smoothstep(10.,32.,wScene));
    float bumps=(c.r-.5)*2.39*smoothstep(.07,1.8,wScene)*(1.-max(features.b,features.g));
    vec3 land=vec3(ground.x,(alti+carve+heightDetail+bumps*(1.-features.r)) * field.w,ground.y);
  `}
  // Individual tree crowns on locally steep terrain. The samples share the
  // ground's DEM, fracture field and water masks. Two overlapping levels
  // keep tree roots fixed while a player pans through a mountain range.
  function hillside(ctx){
    const {view,geo,tex,scene,uniforms}=ctx;
    const n=innerWidth<720?204:350;
    const geom=new T.InstancedBufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0],3));
    geom.setIndex([0,1,2,0,2,3]);
    geom.instanceCount=n*n;
    const vs=layersV+`
      uniform sampler2D climate;uniform vec3 sunlight;
      uniform float stride,weight,night,autumn,winter,summer,lamps;
      varying vec2 tc;
      varying vec3 light;
      varying float pin,veil;
      #include <fog_pars_vertex>
      void main(){
        float wScene=center.z;
        tc=position.xy+.5;
        vec2 target=center.xy-heading.yx*stride*${n}.*.093;
        vec2 key=vec2(gl_InstanceID%${n},gl_InstanceID/${n})-${n/2}.+floor(target/stride);
        vec4 seed=texture2D(grain,(key+.5)/256.);
        vec2 ground=(key+seed.xy)*stride;
        vec2 f=abs(ground-target)/(stride*${n}.);
        float border=1.-smoothstep(.362,.498,max(f.x,f.y));
        gl_Position=vec4(2.,2.,2.,1.);
        if(seed.w>border*weight)return;
        ${elevationGLSL()}
        if(alti>3680.||alti<6.||max(max(features.b,features.g),features.r)>.162)return;
        float grade=length(vec2(hx,hz))*.0005/r;
        if(grade>.96)return;
        vec3 biome=texture2D(climate,(ground+.5)/vec2(3841.,3457.)).rgb;
        float fertility=.18+.65*biome.b+.28*a.b+.31*b.g+.19*c.g-.69*biome.r;
        float probability=smoothstep(.023,.19,grade)*(1.-smoothstep(.38,.904,grade))
          *(1.-smoothstep(1710.,3570.,alti))*smoothstep(.29,.84,fertility);
        // Shelterbelts along field drains, floodplains and village edges.
        // Plant in strands with openings rather than evenly over a field.
        vec3 soil=texture2D(grain,ground*.022+a.bg*.00386).rgb;
        vec2 q=ground+.15*a.gb+.029*soil.xz+.0047*c.xy;
        vec2 parcels=mat2(.934,.355,-.355,.934)*q*vec2(3.78,5.13);
        float line=max(abs(fract(parcels.x)-.5),abs(fract(parcels.y)-.5));
        float dike=smoothstep(.383,.481,line)*smoothstep(.234,.91,soil.r+.22*a.x);
        float grove=smoothstep(.571,.755,a.x*.31+.295*soil.y+.266*b.z+.185*c.x);
        float peat=smoothstep(.12,.64,.39*biome.b+.37*soil.y+.27*b.g+.17*a.b-.52*biome.r);
        float lowland=(1.-smoothstep(.052,.214,grade))*peat;
        float stands=lowland*(.024+.681*dike+.79*grove)*(1.-smoothstep(1580.,3280.,alti));
        probability=max(probability,stands);
        if(seed.z>probability)return;
        float high=smoothstep(435.,2200.,alti);
        pin=step(.85-.51*high-.24*seams.r,seed.g);
        float size=(.0069+stride*.426)*(.48+.79*seed.x+.21*seams.r+.17*soil.b);
        float widen=.86+.26*seed.g-.12*pin;
        vec4 mvPosition=viewMatrix*vec4(land+vec3(0.,size*.255,0.),1.);
        mvPosition.xy+=position.xy*size*vec2(widen,1.15);
        gl_Position=projectionMatrix*mvPosition;
        float exposure=clamp(dot(sunlight,objectNormal),.0,1.);
        float hidden=heightAt(ground+normalize(sunlight.xz)*.468)-alti;
        float shade=smoothstep(.04,.96,hidden*.00255*length(sunlight.xz)/sunlight.y);
        float lum=(.36+.89*exposure-.19*shade)*(.55+seed.b*.25+seams.r*.46+.29*tc.y);
        light=mix(vec3(.84,.89,.68),vec3(.50,.84,1.01),high*.68+.3*pin);
        light*=mix(vec3(1.),vec3(.79,.93,.77),summer);
        light=mix(light,vec3(1.86,.715,.3),autumn*(1.-pin)*.83);
        light=mix(light,vec3(1.53,1.56,2.43),winter*.87);
        light*=mix(vec3(1.),vec3(1.36,.82,.57),lamps)*mix(vec3(1.),vec3(.17,.29,.44),night);
        light*=max(lum,.19);
        veil=(1.-exp2(-max(.0,-mvPosition.z-.45*wScene)*.129))*.57*(1.-smoothstep(11.,57.,wScene));
        #include <fog_vertex>
      }`;
    const fs=`
      uniform sampler2D broadleaf,conifer;
      uniform float night,winter,lamps;
      varying vec2 tc;varying float pin,veil;
      varying vec3 light;
      #include <fog_pars_fragment>
      void main(){
        vec4 leaf=mix(texture2D(broadleaf,tc),texture2D(conifer,tc),pin);
        if(leaf.a<.468)discard;
        vec3 col=leaf.rgb*light*vec3(.63,.64,.98);
        col=mix(col,vec3(.57,.601,.638)*light,winter*smoothstep(.245,.75,tc.y)*.54);
        vec3 air=mix(vec3(.24,.32,.36),vec3(.41,.315,.226),.79*lamps);
        gl_FragColor=vec4(mix(col,air*(1.-.78*night),veil),1.);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`;
    const tiles=[0,1].map(()=>{
      const mat=new T.ShaderMaterial({uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),...uniforms,
        broadleaf:{value:tex.twig},conifer:{value:tex.pine},stride:{value:.01},weight:{value:1}},vertexShader:vs,fragmentShader:fs,fog:true});
      const mesh=new T.Mesh(geom,mat);
      mesh.frustumCulled=false;mesh.renderOrder=-2;mesh.name='山林';
      scene.add(mesh);return mesh;
    });
    return ()=>{
      const {width,x,z}=view;
      let visible=width>.42&&width<21;
      if(visible){
        let lo=Infinity,hi=0;
        for(const i of [-.86,-.44,0,.44,.86])for(const k of [-.86,-.44,0,.44,.86]){
          const m=geo.elevation(x+i*width,z+k*width);
          lo=Math.min(lo,m);hi=Math.max(hi,m);
        }
        visible=hi-lo>width*27||lo<2220;
      }
      const k=clamp(Math.log2(width*1.33/(n*.0095)),0,3.95);
      const factor=smooth(.39,.96,width)*(1-smooth(11.,21.,width));
      for(const [i,m] of tiles.entries()){
        const u=m.material.uniforms;
        u.stride.value=.0095*2**(Math.floor(k)+i);
        u.weight.value=(i===0?1-smooth(.48,1,k%1):smooth(.04,.64,k%1))*factor;
        m.visible=visible&&u.weight.value>.009;
      }
    };
  }
  const surfaceF=`
    varying vec3 landPosition,vTop;
    varying float trueAltitude;
    uniform sampler2D heights,localHeights,detailHeights,chart,sheet,meadow,rockMap,grain,province,mirrorImage,incline,climate,crowns,outcrop,gravel;
    uniform vec4 survey;
    uniform vec4 center,heading,frame,field,chartRect;
    uniform vec3 sunlight;
    uniform mat4 mirrorView;
    uniform float clock,political,winter,autumn,summer,night,lamps,mirrorPass,mirrorAmount;
    float sat(float v){return clamp(v,0.,1.);}
    vec3 country(vec2 q){
      vec2 rel=(q-frame.xy)*frame.z;
      float fade=frame.w*(1.-smoothstep(.389,.499,max(abs(rel.x),abs(rel.y))));
      vec2 farCoord=(q-chartRect.xy)*chartRect.z;
      vec3 a=texture2D(chart,farCoord+.5).rgb;
      a*=1.-chartRect.w*smoothstep(.443,.498,max(abs(farCoord.x),abs(farCoord.y)));
      if(fade>0.)a=mix(a,texture2D(sheet,rel+.5).rgb,fade);
      return a;
    }
    ${interpolateHeight}
    float altAt(vec2 q){return heightAt(q)*.001;}
    vec4 samples(vec2 q){return texture2D(grain,q*(1./256.));}
    float hash2(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float cheby(vec2 p){return max(abs(p.x),abs(p.y));}
  `;
  const rockAndSoil=`
    vec2 q=landPosition.xz;
    vec2 coords=(q+.5)/vec2(3841.,3457.);
    vec4 data=texture2D(heights,coords);
    vec3 n=normalize(vTop);
    vec3 eye=normalize(cameraPosition-landPosition);
    float width=center.z;
    float farView=smoothstep(55.,1150.,width);
    float detail=1.-smoothstep(8.,54.,width);
    vec4 n0=samples(q*.013);
    vec4 n1=samples(q*.093+n0.xy*2.47);
    vec4 n2=samples(q*.57+n1.xy*2.05);
    vec4 n3=samples(q*3.1+n2.xy*1.38);
    vec4 n4=samples(q*19.7+n3.xy*1.37);
    vec4 n5=samples(q*151.+n4.xy);
    vec4 n6=samples(q*826.);
    float h=trueAltitude;
    float salt=smoothstep(.48,.56,data.b);
    float sea=smoothstep(.247,.402,data.b);
    vec2 jitter=(n3.yx-.5)*.009+(n4.zx-.5)*.004+(n5.rg-.5)*.0027+(n6.bg-.5)*.0011;
    vec3 net=country(q+jitter*(.53+1.31*smoothstep(1.,7.,width)));
    float river=smoothstep(.137,.67-.11*farView,net.r);
    float water=max(sea,river);
    if(mirrorPass>.5&&water>.02)discard;
    float road=smoothstep(.051,.86,net.g);
    float settlement=smoothstep(.02,.54,net.b);
    // Multi-scale slope shading. A separate, gently exaggerated reference
    // normal keeps narrow real ridges visible even on the continental view.
    float cell=clamp(width*.00054,mix(.182,.045,survey.z),1.4);
    vec2 hn=vec2(altAt(q-vec2(cell,0.))-altAt(q+vec2(cell,0.)),
                 altAt(q-vec2(0.,cell))-altAt(q+vec2(0.,cell)))/(2.*cell);
    float slope=length(hn);
    vec3 fineShade=texture2D(incline,coords).rgb;
    float surfaceLight=dot(fineShade,vec3(.29,.61,.10))-.5;
    float coarseSlope=clamp((fineShade.r-fineShade.g)*3.12,0.,1.);
    float highpass=(data.a-.49);
    float valley=clamp(.77+highpass*.55+n1.r*.093,.36,1.06);
    float rough=smoothstep(.032,.32,slope+.18*abs(highpass));
    float lightGrade=dot(normalize(vec3(hn.x*2.5,1.,hn.y*2.5)),sunlight);
    float side=mix(1.,.67+max(0.,lightGrade)*.51,smoothstep(6.,75.,width));
    float ridge=smoothstep(.13,.54,slope+n2.r*.095-.04);
    vec3 ecology=texture2D(climate,coords).rgb;
    float arid=smoothstep(.02,.78,ecology.r*.91+.09*ecology.g+.22*n1.z+.11*n2.x-.16);
    float highland=smoothstep(1900.,3850.,h+n1.y*400.);
    float wet=sat(.29+.48*ecology.b+.18*(q.y-1450.)/650.+.16*n1.y-.43*arid);
    float canopy=smoothstep(.27,.81,.12*n1.x+.16*n2.y+.165*n3.y+.091*n4.z+wet*.12+.47*ecology.b+rough*.36+coarseSlope*.13-.15*arid);
    float elevationGrain=n2.z*.37+n3.z*.33+n4.g*.18+n5.g*.12;
    float moisture=.32*n0.w+.34*n1.b+.23*n2.x+.11*n3.g;
    vec3 plain=mix(vec3(.280,.229,.139),vec3(.094,.146,.063),smoothstep(.21,.91,moisture-.26*arid+wet*.13+.39*ecology.b-.19*ecology.g));
    vec3 forest=mix(vec3(.093,.136,.049),vec3(.012,.049,.035),.03+n2.g*.31+n1.r*.14+ecology.b*.36+.17*n3.z);
    vec3 deserts=mix(vec3(.466,.336,.203),vec3(.22,.159,.091),.26*n1.z+.27*n0.y+.47*(1.-ecology.g));
    plain=mix(plain,deserts,arid*(1.-rough*.33));
    forest=mix(forest,vec3(.19,.174,.093),arid*.68);
    forest=mix(forest,vec3(.111,.097,.058)+(n3.y-.31)*.085,autumn*.81);
    plain=mix(plain,plain*vec3(.65,.96,.78),summer);
    plain=mix(plain,plain*vec3(1.38,.94,.7),autumn);
    vec3 earth=mix(plain,forest,canopy*(1.-highland));
    float p=.61+elevationGrain*.47+.34*ecology.g;
    // Distant ridges, rock outcrops and high alpine meadows.
    float dryness=clamp(.36*arid+.51*highland,0.,1.);
    float crags=n2.b*.17+n3.a*.28+n4.r*.221+n5.b*.103-.383;
    float strataSlope=slope+dryness+crags-.134*ecology.b;
    float cliffs=smoothstep(.40,.865,strataSlope);
    vec3 stone=mix(vec3(.247,.234,.207),vec3(.094,.114,.113),smoothstep(.22,.79,n2.y*.68+n1.y*.32));
    stone*=mix(vec3(1.),vec3(1.48,1.16,.97),arid*.7);
    earth=mix(earth,mix(vec3(.161,.143,.091),stone,.37),highland);
    earth=mix(earth,stone,cliffs);
    earth*=p*mix(.76,1.27,valley)*side;
    // Three scales of alluvial fan, small-holding and field margins.
    float tillable=(1.-smoothstep(.025,.147,slope))*(1.-highland)*(1.-arid*.96);
    float fieldwork=tillable*smoothstep(.312,.64,.24*n2.r+.38*n3.b+.19*wet+.23*(1.-canopy)+.09*n4.a-.12*net.r);
    mat2 east=mat2(.934,.355,-.355,.934);
    vec2 basin=east*(q+(.67*n2.rb+.159*n3.xy+.014*n4.zy)*.59+.39*hn+.0017*n5.yw);
    vec2 group=floor(basin*vec2(2.7,2.35));
    float sw=hash2(group);
    vec2 axis=normalize(vec2(.90,.68*(sw-.44)));
    vec2 relField=fract(basin*vec2(2.7,2.35));
    vec2 farms=mat2(axis.x,axis.y,-axis.y,axis.x)*relField*vec2(3.+sw*5.,6.+sw*7.);
    farms=sw>.51?farms.yx:farms;
    farms.x+=floor(farms.y)*.124+sw*12.7+group.x;
    farms.y+=floor(farms.x*.33)*.099+group.y;
    float row=hash2(vec2(floor(farms.y),group.x));
    farms.x=mix(farms.x,farms.x*.536,step(.69,row))+.376*row;
    vec2 fid=floor(farms);
    vec2 tile=fract(farms)-.5;
    float aa=max(fwidth(farms.x),fwidth(farms.y));
    float hedge=smoothstep(.437-min(.072,aa*.45),.494,cheby(tile))*(1.-smoothstep(.12,.77,aa));
    float cover=1.-smoothstep(.52,2.45,aa);
    float crop=mix(n2.x,.58*hash2(fid)+.24*sw+.18*n2.b,cover);
    vec3 fields=mix(vec3(.048,.101,.03),vec3(.281,.251,.094),crop);
    fields=mix(fields,vec3(.245,.156,.085),.86*smoothstep(.72,.97,crop));
    fields*=mix(vec3(1.),vec3(1.39,1.01,.69),autumn)*mix(vec3(1.),vec3(.72,1.,.82),summer);
    float rice=wet*smoothstep(.54,.861,n2.g*.26+.37*n3.y+.53*hash2(fid+32.1));
    rice*=(1.-smoothstep(.014,.073,slope))*(1.-smoothstep(390.,1750.,h))*(1.-autumn)*(1.-summer*.81);
    fields=mix(fields,vec3(.17,.238,.205)*(.87+n4.y*.23),rice*.82);
    fields*=1.-hedge*(.18+.372*n5.y);
    float bunds=sin(farms.x*99.)*.083*(1.-smoothstep(.017,.067,aa));
    earth=mix(earth,fields*(1.+bunds),fieldwork*(.9-.73*farView));
    float grainFactor=.65+n3.a*.29+n4.r*.245+n5.r*.091+n6.z*.079;
    earth*=grainFactor;
    if(width<39.){
      vec3 dirt=texture2D(grain,q*.0091).rgb;
      vec3 soil=texture2D(grain,q*.022+dirt.bg*.00386).rgb;
      vec2 site=q+.15*dirt.gb+.029*soil.xz+.0047*n4.xy;
      vec2 parcels=east*site*vec2(3.78,5.13);
      float line=max(abs(fract(parcels.x)-.5),abs(fract(parcels.y)-.5));
      float belt=smoothstep(.411,.498,line)*smoothstep(.39,.93,soil.r+.17*dirt.x);
      earth*=1.-.226*belt*tillable*(1.-smoothstep(7.,26.,width));
    }
    if(width<82.){
      vec3 turf=texture2D(meadow,(q+n4.xy*.003)*38.).rgb;
      // Stratified rock faces are projected on the three geological axes.
      vec3 weight=pow(abs(n),vec3(4.));
      weight/=max(.001,weight.x+weight.y+weight.z);
      vec3 seam=vec3(q.x,h*.001+q.x*.19-q.y*.15,q.y);
      seam+=vec3(n3.g-.5,n3.x-.5,n3.b-.5)*.026+vec3(n4)*.007;
      vec3 stoneSample=texture2D(rockMap,seam.zy*vec2(1.17,2.21)).rgb*weight.x+
        texture2D(rockMap,seam.xz*vec2(1.41,1.73)).rgb*weight.y+
        texture2D(rockMap,seam.xy*vec2(1.58,1.82)).rgb*weight.z;
      vec3 granite=texture2D(outcrop,seam.zy*vec2(1.95,3.47)).rgb*weight.x+
        texture2D(outcrop,seam.xz*vec2(2.29,2.43)).rgb*weight.y+
        texture2D(outcrop,seam.xy*vec2(2.35,2.86)).rgb*weight.z;
      float stone=dot(granite,vec3(.29,.57,.14));
      float strata=fract(seam.y*52.+n4.z*.082);
      float band=smoothstep(.08,.27,strata)*(1.-smoothstep(.74,.95,strata));
      stoneSample*=.82+band*.21+.21*n5.r;
      float cragTex=clamp(.43+3.7*stone,.38,1.84);
      vec3 veins=(.44+stoneSample*2.85)*mix(.68+.5*cragTex,cragTex,.82);
      float exposed=smoothstep(.39,.88,strataSlope+.19*(stone-.17)+.19*(n5.y-.5));
      earth=mix(earth,vec3(.17,.179,.092)*(.74+n2.x*.36),sat(4.*cliffs*(1.-cliffs))*(1.-exposed)*.54);
      float blades=dot(turf,vec3(.21,.68,.11));
      earth*=mix(vec3(1.),mix(vec3(.53+blades*2.91),veins,exposed),1.-smoothstep(33.,79.,width));
    }
    float snowLine=mix(4940.,4020.,1.-smoothstep(500.,1590.,q.y));
    float snow=smoothstep(snowLine-620.,snowLine+630.,h+360.*(n1.z-.5)+310.*n3.g-480.*ridge);
    snow=max(snow,winter*(1.-.25*ridge)*smoothstep(0.,1.,(2450.-q.y)/590.+h*.00038));
    earth=mix(earth,vec3(.70,.754,.806)*(.73+n2.a*.19+n4.z*.08),snow);
    earth*=clamp(1.+surfaceLight*mix(.21,1.14,smoothstep(6.,102.,width)),.42,1.79);
    earth*=1.+rough*((n3.y*.48+n4.b*.3+n5.y*.22)-.5)*.92;
    // Cast relief shadows along the solar azimuth, at logarithmic intervals.
    float shade=0.;
    if(width>.41&&h>9.){
      vec2 ray=normalize(sunlight.xz);
      float rise=.0,stepSize=clamp(width*.009,.114,1.9);
      for(int j=0;j<7;j++){
        float ht=altAt(q+ray*stepSize)-h*.001;
        rise=max(rise,ht/stepSize);
        stepSize*=1.84;
      }
      shade=smoothstep(.16,.99,rise*clamp(field.w*1250.,1.65,5.33)*length(sunlight.xz)/sunlight.y);
      earth*=mix(vec3(1.),vec3(.36,.44,.59),shade*.91);
    }
    if(width<50.){
      vec4 crown=texture2D(crowns,q*2.01+.163*n3.xy+.028*n4.rg);
      vec4 stand=texture2D(crowns,q*.584+.081*n2.zy+.049*n3.yx);
      float border=smoothstep(.045,.128,net.r)*(1.-water);
      float foliage=sat(canopy*.82+.68*border+.44*rough+.34*hedge);
      foliage*=(1.-highland)*(1.-cliffs)*(1.-smoothstep(.01,.35,road))*(1.-.96*arid);
      float leafSun=dot((crown.rg-.5)*1.73,sunlight.xz);
      float tops=.37+.73*crown.b+.61*leafSun+crown.a*.33+.26*(stand.a-.53)+.29*(stand.b-.57);
      earth*=max(.37,1.+foliage*(tops-1.)*1.29*(1.-smoothstep(12.,46.,width))*smoothstep(.39,2.5,width));
      earth*=mix(vec3(1.),vec3(1.04,.98,.92),foliage*(1.-crown.a));
      earth=mix(earth,mix(vec3(.059,.084,.037),vec3(.206,.182,.116),n5.a),border*(.69+.27*n4.y));
    }
    float district=smoothstep(12.,55.,width)*settlement;
    earth=mix(earth,vec3(.124,.109,.087)*(.63+n5.r*.68),district);
    float route=road*(1.-.86*smoothstep(80.,350.,width));
    float dirt=sat(.21*net.g+.63*route+.092*n5.g+.137*n6.x);
    vec3 track=vec3(.288,.202,.122)*(.54+n4.g*.15+n5.g*.29+n6.z*.35);
    earth=mix(earth,track,sat(route*(dirt+.017)+.33*smoothstep(.03,.28,net.g)*(1.-farView)));
    if(width<3.7){
      vec2 u=(q+n5.xy*.00072)*83.;
      vec3 ground=texture2D(gravel,u).rgb;
      float coarse=dot(ground,vec3(.23,.66,.11));
      float ruts=smoothstep(.47,.91,abs(net.g-.74)*4.)*(1.-smoothstep(.88,1.,net.g));
      float path=clamp(.21+3.65*coarse,.31,1.89);
      earth*=mix(1.,path,(1.-smoothstep(.75,3.7,width))*(.37+.42*road));
      earth*=1.-ruts*.22*road;
    }
    if(width<35.&&net.r>.011){
      float exposed=smoothstep(.03,.139,net.r+.057*(n4.x-.5)+.061*(n5.g-.5)+.054*(n3.r-.61));
      vec3 gravelBed=texture2D(gravel,(q+.004*n5.yx)*13.61).rgb;
      vec3 alluvium=mix(vec3(.344,.274,.172),vec3(.151,.144,.114),.92*rough+.07*n3.b);
      alluvium*=(.63+2.06*gravelBed)*(.43+.279*n4.r+.286*n5.g+.23*n6.b);
      earth=mix(earth,alluvium,exposed*(1.-smoothstep(10.,35.,width)));
    }
    earth*=1.-.21*smoothstep(.115,.56,net.r);
    earth*=1.-smoothstep(.52,.96,.56*n0.g+.32*n1.y+.12*n2.b)*.21;
    diffuseColor.rgb=max(vec3(.006),earth);
  `;


  const reliefNormal=`
    #include <normal_fragment_maps>
    vec3 eroded=cross(dFdx(landPosition),dFdy(landPosition));
    float incidence=dot(eroded,eroded);
    if(incidence>1.e-20){
      eroded*=inversesqrt(incidence)*sign(eroded.y);
      normal=normalize(mix(normal,mat3(viewMatrix)*eroded,
        .365*rough*smoothstep(.56,2.65,width)*(1.-smoothstep(12.,31.,width))));
    }
  `;
  const lightWater=`
    // Surface colour is evaluated in linear space before the display transform.
    if(water>.004){
      float freq=max(.035,min(width*.002,2.3));
      vec2 now=q/freq;
      vec3 wind=samples(now*vec2(2.,7.7)-clock*vec2(.57,1.8)).rgb;
      vec3 cap=samples(now*vec2(4.1,15.2)+clock*vec2(.44,1.65)).rgb;
      float eddy=dot(wind+cap,vec3(.24,.13,.16));
      float deep=smoothstep(.46,.88,data.b);
      vec3 marine=mix(vec3(.046,.164,.172),vec3(.009,.052,.099),deep);
      float churn=.47*n2.a+.23*n3.g+.20*n4.b+.10*n6.r;
      float load=smoothstep(.008,.176,data.b)*(1.-smoothstep(.188,.245,data.b));
      // Change the tint of the current along its course, keeping the
      // upper catchments clear and alpine lakes cool and dark.
      vec3 current=mix(vec3(.052,.170,.163),vec3(.012,.067,.086),churn);
      vec3 shallows=mix(vec3(.099,.206,.178),vec3(.056,.125,.119),churn);
      float shoal=(1.-smoothstep(.64,1.,net.r+.14*(n4.y-.5)+.09*(n3.y-.5)))*(1.-farView);
      current=mix(current,shallows,shoal*.74+.22*(1.-smoothstep(40.,320.,h)));
      current=mix(current,vec3(.009,.059,.147)*(.63+.63*churn),smoothstep(1330.,2130.,h));
      vec3 ochre=mix(vec3(.163,.116,.057),vec3(.343,.248,.118),churn+shoal*.21);
      current=mix(current,ochre,load*(.87+.07*summer));
      current=mix(current,vec3(.071,.172,.191),farView*.76);
      vec3 pool=mix(current,marine,salt);
      float fresnel=pow(1.-abs(eye.y),3.);
      vec3 lhalf=normalize(eye+sunlight);
      float shimmer=pow(max(.0,dot(normalize(vec3((wind.g+cap.x-1.)*.165,1.,(wind.x+cap.g-1.)*.23)),lhalf)),160.);
      pool*=.77+eddy*.37+n2.x*.12;
      pool=mix(pool,pool*vec3(1.46,1.52,1.21),smoothstep(.12,.56,n4.g*.29+n3.r*.23+n2.x*.37)*.37);
      pool=mix(pool,vec3(.36,.435,.47),.77*fresnel);
      pool+=.065*smoothstep(.76,.93,eddy)+shimmer*.68;
      pool*=mix(vec3(1.),vec3(.19,.32,.59),night);
      if(mirrorPass<.5&&mirrorAmount>.001){
        vec4 mp=mirrorView*vec4(landPosition,1.);
        vec2 uv=.5+.5*mp.xy/mp.w+vec2(.005,.009)*(wind.xy+cap.xy-1.);
        vec3 reflected=texture2D(mirrorImage,clamp(uv,.001,.999)).rgb;
        float weight=(1.-smoothstep(.33,.5,cheby(uv-.5)));
        float glitter=smoothstep(.21,.87,eddy*.58+.53*n5.x);
        pool=mix(pool,reflected,mirrorAmount*weight*(.265+.371*fresnel)*(.75+.34*glitter));
      }
      pool*=mix(vec3(1.),vec3(.56,.68,.75),shade*.78);
      pool+=.041*(1.-smoothstep(.05,.79,water));
      pool+=vec3(.13,.12,.082)*shoal*(.34+n4.y*.66)*(.92-.81*night);
      outgoingLight=mix(outgoingLight,pool,water);
    }
    // Blue skylight is scattered in the distance, strongest in valleys.
    float optical=length(cameraPosition-landPosition);
    float mist=(1.-exp2(-max(0.,optical-.45*width)*.129))*(1.-smoothstep(11.,57.,width));
    mist*=.59*(1.-.59*smoothstep(2700.,4610.,h))*(.94+.13*n1.r);
    vec3 haze=mix(vec3(.243,.318,.367),vec3(.423,.309,.227),lamps*.79);
    outgoingLight=mix(outgoingLight,haze*(1.-.78*night),mist);
    if(political>.1&&water<.85){
      vec4 realm=texture2D(province,coords);
      outgoingLight=mix(outgoingLight,realm.rgb*(.13+.79*dot(outgoingLight,vec3(.25,.62,.13))),realm.a*1.13);
    }
    #include <opaque_fragment>
  `;
  const boundary=`
    #ifdef USE_FOG
      float veil=smoothstep(fogNear,fogFar,vFogDepth);
      float angle=(landPosition.y-cameraPosition.y)/max(.01,length(landPosition.xz-cameraPosition.xz));
      float high=smoothstep(.006,.134,angle)*(1.-smoothstep(3.,15.,width));
      // Even past the near haze, separate overlapping ridges by distance
      // and exposure. Do not paint the entire skyline the colour of fog.
      float lift=clamp(.23*lightGrade-.084+.073*n2.y,-.18,.1);
      float tone=exp(-.275*optical)*high*veil;
      vec3 hazeColor=fogColor*mix(vec3(1.),vec3(.74,.8,.861)+lift,tone);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeColor,veil);
    #endif
    vec2 m=max(-landPosition.xz,landPosition.xz-vec2(3840.,3456.));
    float edge=smoothstep(-39.,63.,max(m.x,m.y)+n1.z*13.);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*(.972+n0.x*.055),edge);
  `;
  root.HanLandscape={install,interpolateGrid:interpolateHeight.split('float heightAt(')[0]};

})(window,THREE);
