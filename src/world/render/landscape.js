// SPDX-License-Identifier: MPL-2.0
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
  function fields(geo,v){
    const {fine}=geo.raw;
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
    const outer=texture(geo.outer.pixels,geo.outer.cols,geo.outer.rows);
    // Stack the 129-row collar and the active survey in one texture.
    // The Eurasia atlas stays bound even on a western street, with no
    // increase in the number of WebGL fragment samplers.
    const {sites,read}=geo.raw.survey,sheets=new Map();
    for(const {size} of sites)if(!sheets.has(size)){
      sheets.set(size,texture(new Uint8Array(size*(size+R)*4),size,size+R));
    }
    let near=sheets.get(sites[0].size),id=-1,highId=-1;
    function update(panel,station){
      if(station&&station.id!==highId){
        highId=station.id;
        const {size}=station,values=read(station);
        near=sheets.get(size);
        const data=near.image.data;
        for(let i=0,k=4*size*R;i<values.length;i++,k+=4){
          data[k]=values[i]>>8;data[k+1]=values[i]&255;
        }
        id=-1;
        near.needsUpdate=true;
      }
      if(!panel||panel.id===id)return;
      id=panel.id;
      const {data,width}=near.image;
      for(let row=0,j=id*R*R;row<R;row++)for(let i=0,k=4*row*width;i<R;i++,j++,k+=4){
        data[k]=fine[j]>>8;data[k+1]=fine[j]&255;
      }
      near.needsUpdate=true;
    }
    return {t,outer,get near(){return near},update};
  }
  function territory(map){
    const tex=texture(map.image,map.cols,map.rows);
    const extent=new T.Vector4(map.x,map.z,map.width,map.height);
    let sig='';
    function draw(cities){
      const key=cities.map(c=>c.f).join(',');
      if(sig===key)return;
      map.draw(cities);
      sig=key;tex.needsUpdate=true;
    }
    return {tex,draw,extent};
  }
  function canvas(size){
    const c=document.createElement('canvas');c.width=c.height=size;
    const ink=c.getContext('2d',{alpha:false});
    const tex=new T.CanvasTexture(c);tex.flipY=false;tex.anisotropy=4;
    return {ink,tex,size};
  }
  // Refine long survey chords only for display. The polygons used by the
  // simulation, including all islands and the entries of tributaries, stay
  // unchanged. World coordinates give every zoom level the same shoreline.
  function lakeForms(geo,uniforms){
    const cache=new Map(),stage=new T.Vector2(),bounds=new T.Vector4();
    uniforms.lakeStage={value:stage};uniforms.lakeBounds={value:bounds};
    function refine(lake){
      if(cache.has(lake))return cache.get(lake);
      const path=new Path2D(),samples=[];
      for(let i=0;i<15;i++)for(let j=0;j<15;j++){
        const x=mix(lake.w,lake.e,(i+.5)/15),z=mix(lake.n,lake.s,(j+.5)/15);
        if(lake.inside(x,z))samples.push(geo.base(x,z));
      }
      samples.sort((a,b)=>a-b);
      const level=samples[samples.length>>1]??geo.base(...lake.pts[0]);
      const relief=1-.84*smooth(80,1400,level);
      const cells=level<780?new Map():null;
      for(const ring of lake.rings){
        const n=ring.length-1;
        if(n<3)continue;
        // Round the exposed corners but retain narrow inlets and channels.
        const control=[];
        for(let i=0;i<n;i++){
          const [x,z]=ring[i],[ax,az]=ring[(i+n-1)%n],[bx,bz]=ring[i+1];
          const u=ax-x,v=az-z,r=bx-x,s=bz-z;
          const a=Math.hypot(u,v)||1,b=Math.hypot(r,s)||1;
          const trim=Math.min(a*.22,b*.22,.33*relief)*smooth(-.03,.23,(u*s-v*r)/(a*b));
          control.push({x,z,inX:x+u*trim/a,inZ:z+v*trim/a,outX:x+r*trim/b,outZ:z+s*trim/b});
        }
        path.moveTo(control[0].inX,control[0].inZ);
        for(let i=0;i<n;i++){
          const a=control[i],b=control[(i+1)%n];
          path.quadraticCurveTo(a.x,a.z,a.outX,a.outZ);
          const dx=b.inX-a.outX,dz=b.inZ-a.outZ,len=Math.hypot(dx,dz);
          if(len<.0001)continue;
          const steps=Math.ceil(len/.017),scale=relief*smooth(.09,1.42,len);
          let px=a.outX,pz=a.outZ;
          for(let j=1;j<=steps;j++){
            const t=j/steps,x=a.outX+dx*t,z=a.outZ+dz*t;
            const detail=.068*noise(x*.64,z*.64)+.031*noise(x*2.83,z*2.83)+
              .012*noise(x*9.27,z*9.27)+.004*noise(x*27.1,z*27.1);
            const taper=smooth(0,Math.min(len*.43,.69),len*Math.min(t,1-t));
            const shift=Math.max(0,.067+detail)*scale*taper/len;
            const u=x+shift*dz,v=z-shift*dx;
            path.lineTo(u,v);
            if(cells){
              const id=Math.floor(px+u)+8192*Math.floor(pz+v);
              if(!cells.has(id))cells.set(id,[]);
              cells.get(id).push(px,pz,u,v);
            }
            px=u;pz=v;
          }
        }
        path.closePath();
      }
      const form={lake,path,level,cells};
      cache.set(lake,form);
      return form;
    }
    function draw(g,lake){
      const {path}=refine(lake);
      g.fill(path,'evenodd');
      for(const [size,alpha] of [[.142,.029],[.062,.052],[.021,.043]]){
        g.lineWidth=size;g.strokeStyle='rgba(255,0,0,'+alpha+')';g.stroke(path);
      }
    }
    let active;
    function update({x,z,width}){
      stage.y=0;active=null;
      if(width>76)return;
      const reach=Math.min(15,width*2.2+.3);
      let best=reach;
      for(const l of geo.lakes){
        if(x<l.w-reach||x>l.e+reach||z<l.n-reach||z>l.s+reach)continue;
        let gap=0;
        if(!l.inside(x,z)){
          gap=Infinity;
          for(const ring of l.rings)for(let i=1;i<ring.length;i++){
            const [u,v]=ring[i-1],dx=ring[i][0]-u,dz=ring[i][1]-v;
            const t=clamp(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1),0,1);
            gap=Math.min(gap,Math.hypot(x-u-dx*t,z-v-dz*t));
          }
        }
        if(gap>=best)continue;
        best=gap;
        const form=refine(l);
        // In a small crater the coarse height grid blends the rim into
        // the lake. Prefer the local survey at its centre if available.
        const cx=(l.w+l.e)*.5,cz=(l.n+l.s)*.5;
        const small=Math.max(l.e-l.w,l.s-l.n)<7&&l.inside(cx,cz);
        const level=small?geo.elevation(cx,cz):form.level;
        const weight=(1-smooth(32,76,width))*(1-smooth(reach*.59,reach,gap));
        stage.set(level,weight);bounds.set(l.w,l.n,l.e,l.s);
        active={form,gap,level,weight};
        if(!gap)break;
      }
    }
    return {draw,update,get active(){return active}};
  }


  // R waterways, G roads and B urban footprints, in ground coordinates.
  function layers(ctx,basins){
    const {geo,view,uniforms}=ctx,all=canvas(3072),local=canvas(innerWidth<700?1280:1792);
    let x=0,z=0,radius=0,parcelMasks;
    // The foreground survey can end well below the visible horizon at a
    // low camera pitch. Sample an intermediate catchment before the atlas
    // to keep both banks of a narrow river continuous into the distance.
    const regional=canvas(innerWidth<700?1024:1536);
    const origin=new T.Vector4(),chartRect=new T.Vector4();
    let catchment=0,rx=0,rz=0;
    Object.assign(uniforms,{chart:{value:all.tex},chartRect:{value:chartRect},sheet:{value:local.tex},frame:{value:origin},sheetOffset:{value:new T.Vector2()}});
    function paint({ink:g,size,tex},x,z,r,whole){
      const scale=size/(r*2),thin=1/scale;
      g.setTransform(1,0,0,1,0,0);g.globalCompositeOperation='source-over';
      g.fillStyle='#000';g.fillRect(0,0,size,size);
        g.setTransform(scale,0,0,scale,size*.5-x*scale,size*.5-z*scale);
        g.lineJoin=g.lineCap='round';
        function stroke(q,w){
          const v=q.pts;
          if(!whole&&r<126&&v[0].width){
            // Lay down one continuous ribbon for each depth band. Building
            // one strip from the bank vertices is important here: filling a
            // quad and a round cap for every segment makes Canvas's lighter
            // blend accumulate at each point and exposes a repeating row of
            // triangular teeth along the waterline.
            const pad=r+q.width*1.4;
            g.fillStyle=g.strokeStyle;g.beginPath();
            const half=p=>Math.max(thin*.52,.5*p.width*w/q.width);
            const flush=run=>{
              if(run.length<2)return;
              const left=[],right=[];
              for(let k=0;k<run.length;k++){
                const i=run[k],p=v[i];
                const a=v[run[Math.max(0,k-1)]],b=v[run[Math.min(run.length-1,k+1)]];
                const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1;
                const nx=-dz/len,nz=dx/len,d=half(p);
                left.push([p.x-nx*d,p.z-nz*d]);
                right.push([p.x+nx*d,p.z+nz*d]);
              }
              g.moveTo(...left[0]);
              for(let i=1;i<left.length;i++)g.lineTo(...left[i]);
              for(let i=right.length-1;i>=0;i--)g.lineTo(...right[i]);
              g.closePath();
              // Round the joins as subpaths in the same fill operation. This
              // fills a sharp turn once instead of adding a brighter cap at
              // every segment endpoint.
              for(let i=0;i<run.length;i++){
                const p=v[run[i]],d=half(p);
                g.moveTo(p.x+d,p.z);g.arc(p.x,p.z,d,0,Math.PI*2);
              }
            };
            let run=[];
            for(let i=1;i<v.length;i++){
              const a=v[i-1],b=v[i];
              const visible=!(Math.min(a.x,b.x)>x+pad||Math.max(a.x,b.x)<x-pad||
                Math.min(a.z,b.z)>z+pad||Math.max(a.z,b.z)<z-pad);
              if(visible){
                if(!run.length)run.push(i-1);
                run.push(i);
              }else if(run.length){
                flush(run);run=[];
              }
            }
            flush(run);
            g.fill();
            return;
          }
        g.lineWidth=w;g.beginPath();g.moveTo(v[0].x,v[0].z);
        for(let i=1;i<v.length;i++){
          if(q.sea&&i>q.sea.first&&i<=q.sea.last)g.moveTo(v[i].x,v[i].z);
          else g.lineTo(v[i].x,v[i].z);
        }
        g.stroke();
      }
      g.globalCompositeOperation='lighter';
      g.fillStyle='#ff0000';
      for(const l of geo.lakes){
        if(l.w>x+r||l.e<x-r||l.n>z+r||l.s<z-r)continue;
        if(!whole&&r<178){
          basins.draw(g,l);
          continue;
        }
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
          for(const [opacity,span] of [[.036,w+f],[.044,w+f*.54],[.049,w+f*.23],[.716,w]]){
            g.strokeStyle='rgba(255,0,0,'+opacity+')';
            stroke(river,span);
          }
          continue;
        }
        g.strokeStyle='rgba(255,0,0,'+strength+')';
        stroke(river,Math.max(thin*(whole?(river.width>.39?4.1:1.88):river.width>.4?1.9:1.12),river.width));
      }
      if(!whole&&r<2.8){
        // Store a 6.8 m half-width distance ramp in the road channel. Stroke
        // all segments together so a joined bend never doubles in strength.
        // Limit the path to this tile before laying down the nested strokes.
        const pad=r+.01;
        let drawing=false;
        g.beginPath();
        for(const route of geo.tracks)if(route.contains(x,z,pad)){
          const {pts,sea}=route;
          let active=false;
          for(let i=1;i<pts.length;i++){
            const a=pts[i-1],b=pts[i];
            if((sea&&i>sea.first&&i<=sea.last)||Math.min(a.x,b.x)>x+pad||
              Math.max(a.x,b.x)<x-pad||Math.min(a.z,b.z)>z+pad||Math.max(a.z,b.z)<z-pad){
              active=false;continue;
            }
            if(!active)g.moveTo(a.x,a.z);
            g.lineTo(b.x,b.z);
            active=drawing=true;
          }
        }
        for(const p of ctx.ports?.sites||[]){
          if(Math.abs(p.x-x)>pad+.7||Math.abs(p.z-z)>pad+.7)continue;
          p.path??=HanPorts.approach(geo,p,ctx.landscape.coastDistance);
          g.moveTo(p.path[0].x,p.path[0].z);
          for(let i=1;i<p.path.length;i++)g.lineTo(p.path[i].x,p.path[i].z);
          drawing=true;
        }
        if(drawing){
          g.strokeStyle='#000600';
          for(let i=0;i<34;i++){g.lineWidth=(i+.5)*.0004;g.stroke()}
        }
      }else if(!whole&&r<1370){
        for(const route of geo.tracks)if(route.contains(x,z,r+.1)){
          if(r<8){g.strokeStyle='rgba(0,255,0,.16)';stroke(route,.021)}
          g.strokeStyle='#00ff00';
          stroke(route,Math.max(.011,thin*.82));
        }
      }
      g.fillStyle='#0000ff';
      if(!whole&&r<8)for(const p of ctx.ports?.sites||[]){
        if(Math.abs(p.x-x)>r+.2||Math.abs(p.z-z)>r+.2)continue;
        g.save();g.translate(p.x,p.z);g.rotate(-p.yaw);
        g.fillRect(-.001*p.radius,-.024,p.radius*.002,.025);
        g.fillRect(-.00072*p.radius,-.055,p.radius*.00144,.031);
        g.restore();
      }
      if(!whole)ctx.history?.paint(g,x,z,r);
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

  // Visual clearance uses the same filtered sea contour as the shader.
  // It does not change the coast mask used for pathfinding or construction.
  function coastSampler(heights,grain){
    const cells=heights.image.data,random=grain.image.data,stride=(W+1)*4;
    function grainAt(x,z,k){
      x=x*256-.5;z=z*256-.5;
      const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
      const a=(i&255)*4+k,b=((i+1)&255)*4+k,c=(j&255)*1024,d=((j+1)&255)*1024;
      return mix(mix(random[c+a],random[c+b],u),mix(random[d+a],random[d+b],u),v)/255-.5;
    }
    return function coastDistance(x,z){
      if(x<0||x>=W||z<0||z>=H)return 2;
      const i=x|0,j=z|0,k=i*4+j*stride;
      if(cells[k+2]<100||cells[k+6]<100||cells[k+stride+2]<100||cells[k+stride+6]<100)return 2;
      const u=x-i,v=z-j;
      const n=mix(cells[k+3],cells[k+7],u),s=mix(cells[k+stride+3],cells[k+stride+7],u);
      const d=1.5*(.5-mix(n,s,v)/255);
      if(Math.abs(d)>.45)return d;
      return d-.099*grainAt(x*.018,z*.018,1)-.026*grainAt(x*.085,z*.085,0)
        -.0063*grainAt(x/2.048,z/2.048,2)-.00136*grainAt(x/2.048*5,z/2.048*5,0);
    };
  }

  // Fan suspended sediment out along the last reach of a lowland river.
  // Locations come from the active survey; there are no screen-space masks.
  function estuaries(geo,uniforms){
    const mouths=[],coast=geo.raw.coast;
    for(const line of geo.rivers){
      if(line.width<.24)continue;
      for(const end of [0,line.total]){
        const tip=line.sample(end);
        if(geo.base(tip.x,tip.z)>6)continue;
        const towardsSource=d=>line.sample(end===0?d:end-d);
        const wet=(x,z)=>x>=0&&x<=W&&z>=0&&z<=H&&coast[Math.round(x)+Math.round(z)*(W+1)]>1;
        // Some survey reaches extend tens of kilometres out to sea. Walk
        // back to the last land cell so the sediment stays attached to shore.
        let d=0,p=tip;
        while(wet(p.x,p.z)&&d<Math.min(84,line.total))p=towardsSource(d+=.4);
        const a=towardsSource(d+14);
        const dx=tip.x-a.x,dz=tip.z-a.z,l=Math.hypot(dx,dz);
        if(l<.2||wet(p.x,p.z))continue;
        if(!d){
          let open=false;
          for(let j=1;j<=9;j++)if(wet(p.x+dx*j/l,p.z+dz*j/l)){open=true;break}
          if(!open)continue;
        }
        const size=(19+64*line.width)*(line.name==='黄河'?1.47:1);
        mouths.push({x:p.x,z:p.z,dx:dx/l,dz:dz/l,size});
      }
    }
    mouths.sort((a,b)=>b.size-a.size);
    const data=Array.from({length:12},()=>new T.Vector4());
    uniforms.plumes={value:data};uniforms.plumeCount={value:0};
    return ({x,z,width})=>{
      let n=0;
      for(const p of mouths){
        if(n===data.length)break;
        if(Math.max(Math.abs(x-p.x),Math.abs(z-p.z))>1.45*p.size+width*7.)continue;
        data[n++].set(p.x,p.z,p.dx*p.size,p.dz*p.size);
      }
      uniforms.plumeCount.value=n;
    };
  }

  async function install(ctx,launch){
    const {geo,scene,view,tex,uniforms}=ctx;
    const outlets=estuaries(geo,uniforms);
    const basins=lakeForms(geo,uniforms);
    const raster=HanRaster.create(geo,HanRaster.instantiate(geo.raw.mapModule),Han.palette,error=>{
      ctx.canvas.dataset.map='js';
      console.warn('地图计算切换到 JavaScript',error);
    });
    const pixels=await launch.batches(raster.bands(),p=>launch.put('world',.4+p*.18));
    const relief=fields(geo,pixels);
    launch.put('world',.6);
    await launch.yieldTask();
    const borders=await launch.batches(raster.borders(),p=>launch.put('world',.6+p*.09));
    const regions=territory(borders);
    launch.put('world',.7);
    await launch.yieldTask();
    const map=layers(ctx,basins);
    ctx.canvas.dataset.map=raster.backend;
    Object.assign(uniforms,{
      meadow:{value:tex.meadow},rockMap:{value:tex.cliff},grain:{value:tex.grain},outcrop:{value:tex.rock_06},gravel:{value:tex.grass_path_2},
      heights:{value:relief.t},localHeights:{value:relief.near},province:{value:regions.tex},provinceRect:{value:regions.extent},incline:{value:tex.slope},
      yard:{value:new T.Vector4()},quayFrame:{value:new T.Vector4()},quaySize:{value:new T.Vector4()},
      survey:{value:new T.Vector4()},outerHeights:{value:relief.outer},
      outerGrid:{value:new T.Vector3(geo.outer.west,geo.outer.north,1/geo.outer.step)},
      field:{value:new T.Vector4()},center:{value:new T.Vector4()},heading:{value:new T.Vector4()},climate:{value:tex.biome},crowns:{value:crowns()},
      mirrorImage:{value:tex.grain},mirrorAmount:{value:0},mirrorView:{value:new T.Matrix4()},
      sunlight:{value:new T.Vector3()},mirrorPass:{value:0}
    });
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      // Reflections fade out by 14.3 km. The regional weather grid starts
      // at 16 km. Bind just one of the two to stay within 16 texture units
      // without changing the reflection input of boats or city canals.
      shader.uniforms.mirrorImage={get value(){
        return uniforms.useGrid.value?uniforms.weatherGrid.value:uniforms.mirrorImage.value;
      }};
      shader.vertexShader=layersV+reliefShade+shader.vertexShader
       .replace('#include <beginnormal_vertex>',placeVertex)
       .replace('#include <begin_vertex>','vec3 transformed=vec3(delta.x,land.y,delta.y);');
      shader.fragmentShader=surfaceF+shader.fragmentShader
       .replace('#include <map_fragment>',rockAndSoil)
       .replace('#include <normal_fragment_maps>',reliefNormal)
       .replace('#include <opaque_fragment>',lightWater)
       .replace('#include <fog_fragment>',boundary);
    };
    launch.put('world',.8);
    await launch.yieldTask();
    const mesh=new T.Mesh(new T.PlaneGeometry(2,2,innerWidth<720?352:612,innerWidth<720?316:486),mat);
    // Let city walls, roofs and courtyards fill depth first. The expensive
    // ground shader then runs only where the terrain can be seen.
    mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.name='实测地貌';mesh.renderOrder=1;scene.add(mesh);
    const woodland=hillside(ctx);
    function compose(){
      const c=geo.panel;
      const {aspect}=ctx.size();
      const s=geo.station;
      relief.update(c,s);
      outlets(view);basins.update(view);
      // Keep the grid in view-local kilometres through projection. Adding
      // the world origin on the GPU would snap nearby waves to a 24 cm grid.
      mesh.position.set(view.x,0,view.z);
      uniforms.localHeights.value=relief.near;
      uniforms.survey.value.set(s?.x||0,s?.z||0,s?geo.highWeight:0,s?.step||16);
      uniforms.field.value.set(c?.ix||0,c?.iz||0,c?geo.localWeight:0,geo.exaggeration*.001);
      uniforms.center.value.set(view.x,view.z,view.width,aspect);
      // Share the sheltered basin between elevation, water and the shore
      // material. Camera-relative metres keep the quay fixed when panning.
      // The three yards are hundreds of kilometres apart. A single
      // camera-relative pad is enough, even on the broadest local sheet.
      const yard=uniforms.yard.value,site=ctx.history?.pad(view.x,view.z,view.width);
      if(site)yard.set((site.x-view.x)*1000,(site.z-view.z)*1000,geo.surface(site.x,site.z),site.pad);
      else yard.w=0;
      const pier=view.width<4&&ctx.ports?.nearby(view.x,view.z,.74);
      const port=uniforms.quaySize.value;
      port.w=0;
      if(pier){
        const x=pier.x-view.x,z=pier.z-view.z;
        const weight=(1-smooth(.41,.74,Math.hypot(x,z)))*(1-smooth(1.78,4,view.width));
        uniforms.quayFrame.value.set(x*1000,z*1000,pier.co,pier.si);
        port.set(pier.radius,pier.reach+11,HanPorts.level(geo,pier),pier.sea?weight:-weight);
      }
      uniforms.heading.value.set(Math.cos(view.yaw),Math.sin(view.yaw),Math.sin(ctx.pitch),Math.cos(ctx.pitch));
    }
    function update(){
      map.update();
      // Subtract the kilometre origins in double precision. A cart rut is
      // narrower than one float step at the western end of the map.
      const f=uniforms.frame.value;
      uniforms.sheetOffset.value.set((view.x-f.x)*f.z,(view.z-f.y)*f.z);
      woodland();
      uniforms.sunlight.value.subVectors(ctx.sun.position,ctx.sun.target.position).normalize();
    }
    // Vegetation follows the same rain shadow as the terrain. Keep just
    // one byte per 8 km cell, not a second copy of the full biome map.
    let dry;
    function aridity(x,z){
      const rim=Math.min(x,z,(W-x)*4/3,H-z);
      if(rim<=0)return geo.outer.aridity(x,z);
      const w=W/8,h=H/8;
      if(!dry){
        const image=tex.biome.image;
        if(!image)return 0;
        const grid=document.createElement('canvas');
        grid.width=w;grid.height=h;
        const ink=grid.getContext('2d');
        ink.imageSmoothingQuality='high';
        ink.drawImage(image,0,0,w,h);
        const pixels=ink.getImageData(0,0,w,h).data;
        dry=Uint8Array.from({length:w*h},(_,i)=>pixels[4*i]);
      }
      const u=clamp((x+.5)/8-.5,0,w-1.001),v=clamp((z+.5)/8-.5,0,h-1.001);
      const i=Math.floor(u),j=Math.floor(v),a=j*w+i,b=a+w;
      const local=mix(mix(dry[a],dry[a+1],u-i),mix(dry[b],dry[b+1],u-i),v-j)/255;
      return rim>=96?local:mix(geo.outer.aridity(x,z),local,smooth(0,96,rim));
    }
    return {regions,mesh,compose,update,basins,aridity,coastDistance:coastSampler(relief.t,tex.grain)};
  }

  // Some drivers quantise an interpolated high byte before it is combined
  // with the low byte. Decode each grid point first, then interpolate in
  // metres, so a contour crossing 256 m cannot turn into a vertical seam.
  const interpolateGrid=`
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
  `;
  const atlasHeight=interpolateGrid+`
    uniform vec3 outerGrid;
    float coreWeight(vec2 q){
      vec2 d=min(q,(vec2(3840.,3456.)-q)*vec2(4./3.,1.));
      return smoothstep(0.,96.,min(d.x,d.y));
    }
    vec4 outerSample(vec2 q){
      vec2 uv=((q-outerGrid.xy)*outerGrid.z+.5)/vec2(textureSize(outerHeights,0));
      return textureLod(outerHeights,uv,0.);
    }
    float baseHeight(vec2 q){
      float core=coreWeight(q);
      if(core>=1.)return interpolateGrid(heights,q);
      float v=outerSample(q).r*255.;
      float h=v*v/7.;
      if(core<=0.)return h;
      return mix(h,interpolateGrid(heights,q),core);
    }
  `;
  const interpolateHeight=atlasHeight+`
    float heightAt(vec2 q){
      vec2 h=q-survey.xy;
      float blend=survey.z*(1.-smoothstep(7.4,10.91,max(abs(h.x),abs(h.y))));
      float fine=0.;
      if(blend>0.){
        fine=interpolateGrid(localHeights,(h+11.)*survey.w+vec2(0.,129.));
        if(blend>=1.)return fine;
      }
      vec2 k=q-field.xy;
      float factor=field.z*(1.-smoothstep(11.,15.5,max(abs(k.x),abs(k.y))));
      float large=factor<1.?baseHeight(q):0.;
      if(factor>0.)large=mix(large,interpolateGrid(localHeights,k*4.+64.),factor);
      return mix(large,fine,blend);
    }
  `;
  // At river level the terrain grid is much denser than the elevation
  // survey. Interpolate broad cast shadows there, while keeping the
  // original per-fragment sampling on the regional and national maps.
  const reliefShade=`
    uniform vec3 sunlight;
    varying vec3 localRelief;
    float altAt(vec2 q){return heightAt(q)*.001;}
    vec2 reliefSlope(vec2 q,float width){
      float cell=clamp(width*.00054,mix(.182,.045,survey.z),1.4);
      return vec2(altAt(q-vec2(cell,0.))-altAt(q+vec2(cell,0.)),
                  altAt(q-vec2(0.,cell))-altAt(q+vec2(0.,cell)))/(2.*cell);
    }
    float reliefShadow(vec2 q,float height,float width){
      vec2 ray=normalize(sunlight.xz);
      float rise=0.,stepSize=clamp(width*.009,.114,1.9);
      for(int j=0;j<7;j++){
        float ht=altAt(q+ray*stepSize)-height*.001;
        rise=max(rise,ht/stepSize);
        stepSize*=1.84;
      }
      return smoothstep(.16,.99,rise*clamp(field.w*1250.,1.65,5.33)*length(sunlight.xz)/sunlight.y);
    }
  `;
  const coastProfile=`
    // The swash reaches its highest point shortly after a crest has
    // arrived. Geometry, white water and wet sand share this phase.
    float swashPhase(vec2 q,float t){
      vec3 bands=textureLod(grain,q*.0109,0.).rgb;
      vec3 coves=textureLod(grain,q*.0228+.005*bands.xz,0.).rgb;
      return t*.892+3.28*bands.b+1.95*coves.x;
    }
    float breakerPhase(float t,float m){
      return t+m*.143+(sqrt(max(m,0.)+1.)-1.)*.822;
    }
    // Positive seaward, in approximate metres. The coast is sampled from
    // the kilometre grid, with enough subcell precision to resolve swash.
    // Both geometry and shading use the same world-locked contour.
    float coastMetres(vec2 delta,vec4 data,float pixel){
      if(data.b<.40)return -1600.;
      if(data.b>.59)return 1600.;
      vec2 cell=fract(waterOrigin.xy)+delta*.001;
      ivec2 a=ivec2(floor(waterOrigin.xy)+floor(cell));
      a=clamp(a,ivec2(0),ivec2(3839,3455));
      vec2 u=fract(cell);
      float n=mix(texelFetch(heights,a,0).a,texelFetch(heights,a+ivec2(1,0),0).a,u.x);
      float s=mix(texelFetch(heights,a+ivec2(0,1),0).a,texelFetch(heights,a+1,0).a,u.x);
      float beach=1500.*(mix(n,s,u.y)-.5);
      vec2 q=waterOrigin.xy+.001*delta;
      float headland=textureLod(grain,q*.018,0.).g-.5;
      float cove=textureLod(grain,q*.085,0.).r-.5;
      vec2 p=(delta+waterOrigin.zw)/2048.;
      float rock=textureLod(grain,p,clamp(log2(max(.25,pixel*.125)),0.,4.)).b-.5;
      float spit=textureLod(grain,p*5.,clamp(log2(max(.25,pixel*.62)),0.,4.)).r-.5;
      return beach+headland*99.+cove*26.+rock*6.3+spit*1.36;
    }

  `;
  const basinProfile=`
    uniform vec4 quayFrame,quaySize;
    vec3 quayAt(vec2 meters){
      if(quaySize.w==0.)return vec3(0.);
      vec2 d=meters-quayFrame.xy;
      vec2 p=vec2(d.x*quayFrame.z-d.y*quayFrame.w,d.y*quayFrame.z+d.x*quayFrame.w);
      float mask=1.-smoothstep(quaySize.x-2.,quaySize.x+11.,abs(p.x));
      mask*=1.-smoothstep(quaySize.y,quaySize.y+17.,p.y);
      return vec3(p,mask*abs(quaySize.w));
    }
    uniform vec4 lakeBounds;
    uniform vec2 lakeStage;
    float lakeWeight(vec2 q){
      vec2 d=min(q-lakeBounds.xy,lakeBounds.zw-q);
      return lakeStage.y*smoothstep(-.026,.0,min(d.x,d.y));
    }
  `;
  const layersV=`
    ${HanWeatherRender.vertex}
    uniform sampler2D heights,localHeights,outerHeights,grain,sheet;
    uniform vec4 survey;
    uniform vec4 frame;
    uniform vec4 field,center,heading,yard;
    uniform float clock;
    varying vec3 landPosition,vTop;
    varying float trueAltitude;
    ${HanWater.sampling}
    ${coastProfile}
    ${basinProfile}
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
    vec2 delta=wScene*vec2(dx*heading.x+dz*heading.y,dz*heading.x-dx*heading.y);
    vec2 ground=center.xy+delta;
    surfacePoint=delta*1000.;
    airColumn=airAt(ground,wScene);
    ${elevationGLSL()}
    // The DEM can contain sloping water and small terrain islands. Hold
    // the basin level still while preserving peaks above the waterline.
    if(lakeStage.y>.0&&features.r>.001){
      float rise=alti-lakeStage.x;
      // Project a softly sloping shelf across the landward side of the
      // shoreline. The filter radius is in km, independent of map zoom.
      float radius=.018+.064*smoothstep(1.,17.,abs(rise));
      float lod=log2(max(1.,radius*frame.z*float(textureSize(sheet,0).x)));
      float margin=textureLod(sheet,rel+.5,lod).r*nearFade;
      float grade=smoothstep(.115,.527,margin);
      float cover=lakeWeight(ground)*max(grade,smoothstep(.118,.54,features.r));
      float rim=smoothstep(23.,45.,rise);
      float y=(lakeStage.x-1.88+rim*max(0.,rise-8.))*field.w;
      land.y=mix(land.y,y,cover);
      if(wScene<5.&&cover>.002){
        float amp=.18*cover*(1.-rim)*(1.-smoothstep(2.,5.,wScene));
        land.y+=amp*.001*oceanWaves(surfacePoint+waterOrigin.zw,max(.05,wScene*2.35)).x;
      }
    }
    vec4 seaData=textureLod(heights,(ground+.5)/vec2(3841.,3457.),0.);
    float interior=coreWeight(ground);
    if(seaData.b>.4&&interior>0.){
      float gridStep=max(wScene*2.35,.05);
      float coastD=coastMetres(surfacePoint,seaData,gridStep);
      float seaLevel=smoothstep(-155.,-4.,coastD);
      float height=0.;
      if(wScene<8.&&seaLevel>0.){
        vec4 wave=oceanWaves(surfacePoint+waterOrigin.zw,gridStep);
        height=wave.x*(.88+.22*smoothstep(.55,.91,seaData.b))*
          smoothstep(.1,61.,coastD)*(1.-smoothstep(3.,8.,wScene));
        if(coastD>.0&&coastD<112.){
          float phase=breakerPhase(swashPhase(ground,clock),coastD);
          float crest=cos(phase);
          float strength=smoothstep(.8,14.,coastD)*(1.-smoothstep(38.,112.,coastD));
          height+=strength*(crest*.219+.134*pow(max(0.,crest),4.))*(1.-smoothstep(.81,3.,wScene));
        }
      }
      float foreSlope=min(land.y,max(0.,-coastD*.000039));
      float dry=mix(land.y,foreSlope,smoothstep(-55.,.0,coastD));
      land.y=mix(land.y,mix(dry,height*.001,seaLevel),interior);
    }
    // A straight working edge lies under the masonry. Fill the last
    // metres cut from the bank instead of exposing the river raster's
    // individual triangles. Keep a little swell in the lee of sea piers.
    if(quaySize.w!=0.){
      vec3 wharf=quayAt(surfacePoint);
      float wet=wharf.z*smoothstep(-2.1,-.5,wharf.y);
      land.y=mix(land.y,quaySize.w>0.?land.y*.223:quaySize.z,wet);
    }
    if(yard.w>0.){
      vec2 gap=abs(surfacePoint-yard.xy);
      float weight=(1.-smoothstep(yard.w,yard.w+33.,max(gap.x,gap.y)))*(1.-smoothstep(5.,12.,wScene));
      land.y=mix(land.y,yard.z,weight);
    }
    vTop=objectNormal;
    trueAltitude=alti;
    localRelief=vec3(0.);
    if(wScene<8.){
      localRelief.xy=reliefSlope(ground,wScene);
      if(wScene>.36)localRelief.z=reliefShadow(ground,alti,wScene);
    }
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
    float gradeM=length(vec2(hx,hz))*.0005/r;
    float mountains=smoothstep(.023,.39,gradeM);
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
    // Drainage chutes break through the ridge at several wavelengths.
    // Most of the displaced surface is on exposed grades, above the
    // homesteads. Tree instances and the land grid evaluate the same field.
    float face=smoothstep(.4,.95,gradeM)*smoothstep(45.,235.,alti);
    float ridges=.237-abs(b.r-.5);
    float gully=smoothstep(.72,.98,seams.b*.69+b.g*.31);
    float flutes=(.21-abs(seams.g-.5))*55.-gully*21.;
    float teeth=(.216-abs(shards.g-.54))*23.+(c.r-.5)*5.2;
    float detailWeight=smoothstep(.29,1.86,wScene)*(1.-smoothstep(12.,34.,wScene));
    heightDetail+=face*detailWeight*(118.*ridges+1.31*flutes+1.22*teeth*(1.-smoothstep(4.,11.,wScene)));
    heightDetail*=1.-smoothstep(.013,.42,max(features.g,features.r+features.b));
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
        vec4 shoreCell=textureLod(heights,(ground+.5)/vec2(3841.,3457.),0.);
        float core=coreWeight(ground);
        vec4 outside=vec4(0.);
        if(core<1.)outside=outerSample(ground);
        if(core>=.5?shoreCell.b>.4&&shoreCell.a>.344:outside.b>.33)return;
        if(alti>3680.||alti<6.||max(max(features.b,features.g),features.r)>.162)return;
        float grade=length(vec2(hx,hz))*.0005/r;
        if(grade>1.34)return;
        vec3 biome=texture2D(climate,(ground+.5)/vec2(3841.,3457.)).rgb;
        biome=mix(vec3(outside.g,.44+.32*outside.g-.23*outside.a,outside.a),biome,core);
        float fertility=.18+.65*biome.b+.28*a.b+.31*b.g+.19*c.g-.69*biome.r;
        // Irregular rock shelves carry pockets of pine above the continuous
        // canopy. Exposed ribs shed soil even below the usual tree line.
        float ledge=(b.r-.5)*.38+(seams.b-.5)*.47+(c.b-.5)*.41;
        float stress=grade-ledge;
        float probability=smoothstep(.023,.19,grade)*(1.-smoothstep(.316,.92,stress))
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
        float size=(.0069+stride*.426)*(.43+.94*seed.x+.24*seams.r+.16*soil.b);
        size*=1.-.41*smoothstep(.47,1.17,grade);
        float widen=.73+.41*seed.r+.22*seams.r-.31*pin;
        vec4 mvPosition=viewMatrix*vec4(land+vec3(0.,size*.255,0.),1.);
        mvPosition.xy+=position.xy*size*vec2(widen,1.02+.34*pin);
        mvPosition.x+=tc.y*(soil.g-.5)*size*.29;
        gl_Position=projectionMatrix*mvPosition;
        float exposure=clamp(dot(sunlight,objectNormal),.0,1.);
        float hidden=heightAt(ground+normalize(sunlight.xz)*.468)-alti;
        float shade=smoothstep(.04,.96,hidden*.00255*length(sunlight.xz)/sunlight.y);
        float lum=(.36+.89*exposure-.19*shade)*(.55+seed.b*.25+seams.r*.46+.29*tc.y);
        light=mix(vec3(.84,.89,.68),vec3(.50,.84,1.01),high*.68+.3*pin);
        light*=mix(vec3(.68,.88,1.13),vec3(1.17,1.02,.71),.63*b.b+.37*soil.z);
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
        float taper=max(0.,tc.y-.26)*.48*pin;
        float spray=sin(21.8*tc.y)*pin*.041;
        if(leaf.a<.468||abs(tc.x-.5)+taper+spray>.498)discard;
        vec3 col=leaf.rgb*light*vec3(.61,.64,1.03);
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
     // Keep the sampler count within the WebGL2 minimum (16). The cliff map
     // also supplies the granite triplanar branch; the separate outcrop map
     // is not worth spending a texture unit that the FFT field needs.
    uniform vec4 provinceRect;
     uniform sampler2D heights,localHeights,outerHeights,chart,sheet,meadow,rockMap,grain,province,mirrorImage,incline,climate,crowns,gravel;
    uniform vec4 survey;
    uniform vec4 center,heading,frame,field,chartRect;
    uniform vec2 sheetOffset;
    uniform mat4 mirrorView;
    uniform float clock,political,winter,autumn,summer,night,lamps,mirrorPass,mirrorAmount;
    float sat(float v){return clamp(v,0.,1.);}
    float coreWeight(vec2 q);
    vec3 country(vec2 q){
      vec2 rel=(q-frame.xy)*frame.z;
      float fade=frame.w*(1.-smoothstep(.389,.499,max(abs(rel.x),abs(rel.y))));
      if(fade>=1.)return texture2D(sheet,rel+.5).rgb;
      vec2 farCoord=(q-chartRect.xy)*chartRect.z;
      vec3 a=texture2D(chart,farCoord+.5).rgb;
      // Only the fixed national chart ends at the old boundary. The
      // local and regional masks already use the camera's signed origin.
      a*=chartRect.w<.5?coreWeight(q):1.-smoothstep(.443,.498,max(abs(farCoord.x),abs(farCoord.y)));
      if(fade>0.)a=mix(a,texture2D(sheet,rel+.5).rgb,fade);
      return a;
    }
    ${basinProfile}
    ${interpolateHeight}
    ${reliefShade}
    vec4 samples(vec2 q){return texture2D(grain,q*(1./256.));}
    ${HanWeatherRender.fragment}
    ${HanArt.cloudLight}
    float hash2(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float cheby(vec2 p){return max(abs(p.x),abs(p.y));}
    // Average the water mask over a physical footprint, instead of
    // assigning a single colour to each river ribbon. This also resolves
    // sand bars, islands and lake inlets at many different zoom levels.
    uniform vec4 plumes[12];
    uniform float plumeCount;
    // Streamlines bend with the broad tide, then break into finer swirls.
    vec4 coastalDrift(vec2 q,float pixel){
      vec4 a=textureLod(grain,q/8192.,0.);
      vec4 b=textureLod(grain,q/2469.+(a.xy-.5)*.019,0.);
      vec4 c=textureLod(grain,q/648.+(b.yz-.5)*.018,clamp(log2(max(.5,pixel*.00046)),0.,3.));
      vec4 d=textureLod(grain,q/176.+(c.bg-.5)*.017,clamp(log2(max(.5,pixel*.0015)),0.,4.));
      return (.48*a+.29*b+.16*c+.07*d)-.5;
    }
    float outflow(vec2 q,vec4 warp){
      float concentration=0.;
      for(int i=0;i<12;i++){
        if(float(i)>=plumeCount)break;
        vec4 u=plumes[i];
        vec2 p=q-u.xy;
        float r2=dot(u.zw,u.zw);
        if(dot(p,p)>r2*1.89)continue;
        float along=dot(p,u.zw)/r2;
        float away=dot(p,vec2(u.w,-u.z))/r2;
        float width=.043+sqrt(max(0.,along+.081))*.324;
        float drift=.71*warp.x+.29*warp.w;
        float v=abs(away+drift*width*1.48)/width;
        float front=along+.21*warp.y+.18*v;
        float strength=smoothstep(-.35,-.026,along)*(1.-smoothstep(.02,1.12,front));
        concentration=max(concentration,(1.-smoothstep(.01,1.,v))*strength);
      }
      return clamp(concentration,0.,1.);
    }

    float bankSample(vec2 q,float radius){
      vec2 uv=(q-frame.xy)*frame.z;
      float useNear=frame.w*(1.-smoothstep(.39,.487,cheby(uv)+radius*frame.z));
      vec2 farUv=(q-chartRect.xy)*chartRect.z;
      float broad=0.,local=0.;
      if(useNear<1.){
        float lod=log2(max(1.,radius*chartRect.z*float(textureSize(chart,0).x)));
        broad=textureLod(chart,farUv+.5,lod).r;
      }
      if(useNear>0.){
        float lod=log2(max(1.,radius*frame.z*float(textureSize(sheet,0).x)));
        local=textureLod(sheet,uv+.5,lod).r;
      }
      return mix(broad,local,useNear);
    }
    float bankDepth(vec2 q,float radius){
      vec2 v=vec2(.316,.558)*radius;
      return .5*bankSample(q,radius)+.25*(bankSample(q+v,radius)+bankSample(q-v,radius));
    }


    ${HanWater.sampling}
    ${coastProfile}
    ${HanWater.lighting}
  `;
  const rockAndSoil=`
    vec2 q=landPosition.xz;
    vec2 coords=(q+.5)/vec2(3841.,3457.);
    vec4 data=texture2D(heights,coords);
    float core=coreWeight(q);
    vec4 outer=vec4(0.);
    if(core<1.)outer=outerSample(q);
    vec3 n=normalize(vTop);
    vec3 eye=normalize(vViewPosition*mat3(viewMatrix));
    float width=center.z;
    float farView=smoothstep(55.,1150.,width);
    // The broad camera needs a stable aerial read: large basins stay warm and
    // coherent while ridges retain a cool, directional relief instead of
    // turning into a noisy patchwork when the political layer is active.
    float atlasView=smoothstep(980.,2920.,width);
    float detail=1.-smoothstep(8.,54.,width);
    vec4 n0=samples(q*.013);
    vec4 n1=samples(q*.093+n0.xy*2.47);
    vec4 n2=samples(q*.57+n1.xy*2.05);
    vec4 n3=samples(q*3.1+n2.xy*1.38);
    vec4 n4=samples(q*19.7+n3.xy*1.37);
    // Periods divide 2048 m, the origin shared with the water renderer.
    vec2 groundM=surfacePoint+waterOrigin.zw;
    vec4 n5=texture2D(grain,groundM*(1./2048.)+n4.xy*(1./256.));
    vec4 n6=texture2D(grain,groundM*(7./2048.));
    float h=trueAltitude;
    float waterPixel=max(.01,.5*(length(dFdx(surfacePoint))+length(dFdy(surfacePoint))));
    float coastD=coastMetres(surfacePoint,data,waterPixel);
    if(core<1.){
      coastD=mix((outer.b-.33)*6000.,coastD,core);
      data.ba=mix(vec2(outer.b,.49),data.ba,core);
    }
    float swellPhase=0.,tide=0.;
    if(coastD>-29.&&coastD<368.){
      swellPhase=swashPhase(q,clock);
      tide=2.07*cos(swellPhase-.84)+.69*sin(1.62*swellPhase+.94*n5.r);
    }
    vec3 quay=quayAt(surfacePoint);
    float harbor=quay.z*smoothstep(-1.8,-.5,quay.y);
    float shelter=quaySize.w>0.?harbor:0.;
    float tideD=mix(coastD+tide,max(coastD,quay.y+4.),shelter);
    float shoreAA=clamp(max(waterPixel*.74,fwidth(tideD)*.67),.24,316.);
    float sea=smoothstep(-shoreAA,shoreAA,tideD);
    float salt=sea;
    vec2 px=dFdx(surfacePoint),py=dFdy(surfacePoint);
    vec2 grad=dFdx(coastD)*py-dFdy(coastD)*px;
    vec2 beachNormal=vec2(grad.y,-grad.x)*sign(px.x*py.y-px.y*py.x)/max(.0001,length(grad));

    vec2 jitter=(n3.yx-.5)*.009+(n4.zx-.5)*.004+(n5.rg-.5)*.0027+(n6.bg-.5)*.0011;
    vec3 net=country(q+jitter*(.53+1.31*smoothstep(1.,7.,width)));
    float river=smoothstep(.137,.67-.11*farView,net.r);
    float pool=lakeWeight(q);
    float island=smoothstep(23.,29.,h-lakeStage.x);
    river*=1.-island*pool;
    if(quaySize.w<0.)river=max(river,harbor);
    float water=max(sea,river);
    if(mirrorPass>.5&&water>.02)discard;
    // On the open water the road halos, farms, cliffs and crown atlas
    // have zero contribution. Keep relief shadows and the beach gradient.
    float slope=0.,rough=0.,lightGrade=0.,microHeight=0.,paddy=0.;
    vec2 hn=vec2(0.);
    if(water<1.||(salt>.001&&tideD<365.)){
      // Multi-scale slope shading. A separate, gently exaggerated reference
      // normal keeps narrow real ridges visible even on the continental view.
      hn=localRelief.xy;
      if(width>6.)hn=mix(hn,reliefSlope(q,width),smoothstep(6.,8.,width));
      slope=length(hn);
      lightGrade=dot(normalize(vec3(hn.x*2.5,1.,hn.y*2.5)),sunlight);
    }
    // Cast relief shadows along the solar azimuth, at logarithmic intervals.
    float shade=0.;
    if(width>.36&&h>9.){
      shade=localRelief.z;
      if(width>6.)shade=mix(shade,reliefShadow(q,h,width),smoothstep(6.,8.,width));
      shade*=smoothstep(.36,.5,width);
    }
    if(water<1.){
      float settlement=smoothstep(.02,.54,net.b);
      float road=smoothstep(.051,.86,net.g);
      float laneD=8.,laneBlend=0.;
      vec2 localUV=sheetOffset+surfacePoint*(.001*frame.z);
      if(width<1.06&&frame.z>.1786){
        laneBlend=(1.-smoothstep(.38,1.06,width))*(1.-smoothstep(.36,.485,cheby(localUV)));
        float ink=texture2D(sheet,localUV+.5).g;
        laneD=max(0.,(.8-ink)*8.5);
        float edge=laneD+1.46*(n5.b-.5)+.91*(n6.g-.5)+1.34*(n4.r-.5);
        road=mix(road,(1.-smoothstep(3.62,5.82,edge))*smoothstep(.006,.118,ink),laneBlend);
        net.g=mix(net.g,ink,laneBlend);
      }
      // A low mip is a continuous neighbourhood, including through bends.
      // Sampling four fixed offsets produced parallel ghosts in the fields.
      vec2 nearby=net.gb;
      if(width<190.&&cheby(localUV)<.47){
        float lod=log2(max(1.,.096*frame.z*float(textureSize(sheet,0).x)));
        nearby=max(nearby,textureLod(sheet,localUV+.5,lod).gb);
      }
      float roadNear=nearby.x,settlementNear=nearby.y;
      vec3 fineShade=texture2D(incline,coords).rgb;
      fineShade=mix(vec3(.5)+vec3(.33*hn.x,-.33*hn.y,.0),fineShade,core);
      float surfaceLight=dot(fineShade,vec3(.29,.61,.10))-.5;
      float coarseSlope=clamp((fineShade.r-fineShade.g)*3.12,0.,1.);
      float highpass=(data.a-.49)*(1.-smoothstep(.30,.40,data.b));
      float valley=clamp(.77+highpass*.55+n1.r*.093,.36,1.06);
      rough=smoothstep(.032,.32,slope+.18*abs(highpass));
      // Use a bounded solar response at continental scale. The old one-sided
      // lift made sun-facing plateaus bleach out while shadow-facing ridges
      // stayed nearly flat; this keeps the mountain chains volumetric without
      // crushing the basin floor.
      float side=mix(1.,clamp(.75+lightGrade*.28,.56,1.08),smoothstep(6.,75.,width));
      float ridge=smoothstep(.13,.54,slope+n2.r*.095-.04);
      vec3 ecology=texture2D(climate,coords).rgb;
      ecology=mix(vec3(outer.g,.44+.32*outer.g-.23*outer.a,outer.a),ecology,core);
      float arid=smoothstep(.02,.78,ecology.r*.91+.09*ecology.g+.22*n1.z+.11*n2.x-.16);
      float highland=smoothstep(1900.,3850.,h+n1.y*400.);
      float wet=sat(.29+.48*ecology.b+mix(.09,.18*(q.y-1450.)/650.,core)+.16*n1.y-.43*arid);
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
      float strataSlope=slope+dryness+crags-.134*ecology.b+(.23*(n3.r-.5)+.15*(n4.b-.5))*detail*rough;
      float cliffs=smoothstep(.40,.865,strataSlope);
      vec3 stone=mix(vec3(.247,.234,.207),vec3(.094,.114,.113),smoothstep(.22,.79,n2.y*.68+n1.y*.32));
      stone*=mix(vec3(1.),vec3(1.48,1.16,.97),arid*.7);
      earth=mix(earth,mix(vec3(.161,.143,.091),stone,.37),highland);
      earth=mix(earth,stone,cliffs);
      earth*=p*mix(.76,1.27,valley)*side;
      if(atlasView>0.){
        // At country scale a local normal is too short to describe a whole
        // mountain system. Sample a wider, measured elevation gradient as well;
        // it supplies the long shadow and cool lee-side separation that makes the
        // western ranges read as volume instead of a bright texture patch.
        float macroRadius=mix(4.2,58.,atlasView);
        vec2 macroNormal=vec2(
          altAt(q-vec2(macroRadius,0.))-altAt(q+vec2(macroRadius,0.)),
          altAt(q-vec2(0.,macroRadius))-altAt(q+vec2(0.,macroRadius)))/(2.*macroRadius);
        float macroGrade=dot(normalize(vec3(macroNormal.x*24.,1.,macroNormal.y*24.)),sunlight);
        float macroRugged=smoothstep(.055,.39,length(macroNormal)*24.);
        vec2 sunPlanar=normalize(sunlight.xz+vec2(.0001));
        float macroRise=(altAt(q+sunPlanar*macroRadius)-altAt(q-sunPlanar*macroRadius))/(2.*macroRadius);
        // Aerial colour grading follows landform scale rather than adding a flat
        // overlay. The cool ridge / warm basin separation gives the country view
        // depth even where individual trees and buildings are intentionally LOD'd.
        float basinLight=smoothstep(.18,.82,1.-rough)*smoothstep(430.,2350.,h);
        float ridgeLight=smoothstep(.18,.82,rough+ridge*.34);
        earth=mix(earth,earth*vec3(.86,.94,1.08),atlasView*ridgeLight*.34);
        earth=mix(earth,earth*vec3(1.08,1.03,.88),atlasView*basinLight*.22);
        float broadShadow=smoothstep(.002,.027,macroRise)*smoothstep(.08,.62,macroRugged);
        earth*=mix(vec3(1.),vec3(.67,.76,.88),atlasView*broadShadow*.27);
        earth=mix(earth,earth*mix(vec3(.91,.96,1.05),vec3(.82,.89,1.04),macroRugged),
          atlasView*smoothstep(.31,.78,1.-clamp(macroGrade*.5+.5,0.,1.))*.16);
      }
      // Three scales of alluvial fan, small-holding and field margins.
      float tillable=(1.-smoothstep(.025,.147,slope))*(1.-highland)*(1.-arid*.96);
      float hedge=0.;
      mat2 east=mat2(.934,.355,-.355,.934);
      float fieldwork=tillable*smoothstep(.312,.64,.24*n2.r+.38*n3.b+.19*wet+.23*(1.-canopy)+.09*n4.a-.12*net.r);
      // Indicative agricultural regions, in projected kilometres, not
      // cadastral boundaries. Keep the DEM and water exclusions in charge.
      // The low Min fan supports bunded fields. The Ying basin favours
      // long dry ridges. In Hexi, irrigated pockets break the gravel plain.
      float shu=1.-smoothstep(.32,1.,length((q-vec2(1317.,1745.))/vec2(54.,79.)));
      float ying=1.-smoothstep(.32,1.,length((q-vec2(2249.,1397.))/vec2(64.,51.)));
      float districtFarm=smoothstep(.25,.71,.44*n2.g+.32*n3.x+.21*n4.z+.14*(1.-canopy));
      float minFan=shu*(1.-smoothstep(590.,830.,h));
      fieldwork=max(fieldwork,tillable*districtFarm*max(minFan,ying)*.94);
      if(q.y<1040.&&q.x<1350.&&q.x>465.){
        // Only four illustrative oases, not an unbroken ribbon of crops.
        float oasis=min(length((q-vec2(577.,624.))/vec2(18.,24.)),length((q-vec2(899.,710.))/vec2(31.,24.)));
        oasis=min(oasis,min(length((q-vec2(1057.,811.))/vec2(36.,29.)),length((q-vec2(1240.,941.))/vec2(30.,31.))));
        float irrigated=(1.-smoothstep(.32,1.,oasis+.41*(n1.x-.51)))*(1.-smoothstep(.03,.092,slope));
        fieldwork=max(fieldwork,irrigated*districtFarm*.92);
      }
      vec2 basin=east*(q+(.67*n2.rb+.159*n3.xy+.014*n4.zy)*.59+.39*hn+.0017*n5.yw);
      vec2 group=floor(basin*vec2(2.7,2.35));
      float sw=hash2(group);
      vec2 axis=normalize(vec2(.90,.68*(sw-.44)));
      vec2 relField=fract(basin*vec2(2.7,2.35));
      vec2 farms=mat2(axis.x,axis.y,-axis.y,axis.x)*relField*vec2(3.+sw*5.,6.+sw*7.);
      farms*=vec2(1.+.31*minFan+.25*ying,1.-.37*ying);
      farms=sw>.51?farms.yx:farms;
      farms.x+=floor(farms.y)*.124+sw*12.7+group.x;
      farms.y+=floor(farms.x*.33)*.099+group.y;
      float row=hash2(vec2(floor(farms.y),group.x));
      farms.x=mix(farms.x,farms.x*.536,step(.69,row))+.376*row;
      vec2 fid=floor(farms);
      vec2 tile=fract(farms)-.5;
      float aa=max(fwidth(farms.x),fwidth(farms.y));
      // Evaluate derivatives on complete pixel quads before branching
      // at a steep edge. Skip crop, ditch and flood shading on the rock.
      if(tillable>.003&&mirrorPass<.5){
        hedge=smoothstep(.437-min(.072,aa*.45),.494,cheby(tile))*(1.-smoothstep(.12,.77,aa));
        float cover=1.-smoothstep(.52,2.45,aa);
        float crop=mix(n2.x,.58*hash2(fid)+.24*sw+.18*n2.b,cover);
        vec3 fields=mix(vec3(.048,.101,.03),vec3(.281,.251,.094),crop);
        fields=mix(fields,vec3(.245,.156,.085),.86*smoothstep(.72,.97,crop));
        fields*=mix(vec3(1.),vec3(1.39,1.01,.69),autumn)*mix(vec3(1.),vec3(.72,1.,.82),summer);
        float rice=wet*smoothstep(.54,.861,n2.g*.26+.37*n3.y+.53*hash2(fid+32.1));
        rice=mix(rice,max(rice,.48+.43*hash2(fid+7.3)),minFan)*(1.-.92*ying);
        rice*=(1.-smoothstep(.014,.073,slope))*(1.-smoothstep(390.,1750.,h))*(1.-autumn)*(1.-summer*.81);
        rice*=1.-winter;
        fields=mix(fields,vec3(.17,.238,.205)*(.87+n4.y*.23),rice*.82);
        fields=mix(fields,vec3(.21,.158,.094)*(.83+.27*n4.r),.74*winter*max(minFan,ying));
        fields*=1.-hedge*(.18+.372*n5.y);
        if(width<23.&&fieldwork>.01){
          // The ridge, the shaded side of the bund and its damp ditch are
          // separate features, all confined to the existing cultivated plots.
          float border=.5-cheby(tile);
          float faceAA=clamp(aa*.63,.002,.13);
          float ditch=1.-smoothstep(.004,.011+faceAA,abs(border-.031));
          float dike=1.-smoothstep(.003,.016+faceAA,border);
          float falloff=(1.-smoothstep(.023,.112,aa))*(1.-smoothstep(4.,23.,width));
          float furrow=sin(farms.x*100.531+sw*4.+n5.r*.83)*(1.-smoothstep(.014,.044,aa));
          float bedding=.1+.084*n4.x+.06*crop;
          fields*=1.+falloff*(furrow*bedding*(1.-hedge)-ditch*(.19+.19*rice));
          vec3 berm=mix(vec3(.218,.179,.075),vec3(.076,.114,.031),n4.g);
          fields=mix(fields,berm,falloff*dike*.74);
          float damp=smoothstep(.34,.86,n4.b+.21*(n5.x-.5));
          fields=mix(fields,vec3(.238,.317,.306),rice*damp*falloff*(.14+.43*ditch));
        }
        // Differentiate planted paddies, bare flooded soil and dry wheat
        // strips inside the surveyed farming belts. Seed by plot, never by
        // screen pixel, so two neighbouring farms can be at different stages.
        if(width<28.&&tillable>.01){
          float small=1.-smoothstep(4.,28.,width);
          float tending=sat(.49+.65*max(minFan,ying));
          float mature=hash2(fid+vec2(51.3,27.7));
          float green=smoothstep(.16,.83,.62*mature+.27*n3.r+.11*n4.g);
          float fallow=smoothstep(.66,.89,crop);
          float standing=smoothstep(.14,.84,hash2(fid+12.08))*(1.-fallow);
          float flood=rice*(1.-standing*.94)*smoothstep(.28,.81,mature);
          vec3 young=mix(vec3(.135,.214,.039),vec3(.026,.079,.018),green);
          vec3 grainCrop=mix(vec3(.216,.197,.063),vec3(.391,.291,.081),mature);
          vec3 grown=mix(young,grainCrop,clamp(.18+.79*autumn+.12*ying-.18*summer,0.,1.));
          vec3 soil=mix(vec3(.09,.077,.047),vec3(.268,.177,.081),green);
          vec3 planting=mix(grown,soil,fallow);
          planting=mix(planting,vec3(.065,.098,.063),flood);
          planting*=.67+.43*n4.r+.24*n5.g+.26*(mature-.5);
          float rows=cos((farms.x*18.+.19*n4.g)*6.283185);
          float strips=(1.-smoothstep(.009,.035,aa))*standing;
          planting*=1.+rows*strips*.16;
          // The light lip, green verge and dark ditch should remain separate
          // at street scale but reduce to a single line from the air.
          float d=.5-cheby(tile);
          float hedgeWidth=.009+.019*n5.r;
          float line=1.-smoothstep(hedgeWidth,hedgeWidth+.015+aa*.51,d);
          float lip=1.-smoothstep(.005,.014+aa*.44,abs(d-hedgeWidth*.55));
          float bank=(1.-smoothstep(.025,.19,aa))*small;
          vec3 margin=mix(vec3(.061,.096,.031),vec3(.274,.181,.081),lip*(.36+.49*n5.g));
          planting=mix(planting,margin,line*bank);
          float summerSoil=(1.-.91*winter)*small*tending;
          float drainage=smoothstep(.43,.64,mature)*(1.-smoothstep(.68,.85,mature));
          float trench=1.-smoothstep(.006,.022+aa*.49,abs(d-.044));
          planting=mix(planting,vec3(.028,.059,.061),trench*bank*max(.12,drainage)*.86);
          float straws=1.-smoothstep(.05,.24,abs(fract(farms.x*7.5)-.5));
          planting*=1.+.13*(straws-.56)*standing*(1.-smoothstep(.027,.077,aa));
          fields=mix(fields,planting,summerSoil*.967);
          paddy=flood*fieldwork*(1.-line)*summerSoil*(1.-road)*(1.-settlement);
          microHeight+=bank*fieldwork*(.24*lip+.043*strips*rows)*(1.-road);
          fieldwork=max(fieldwork,.97*tillable*max(minFan,ying)*small*(1.-.43*canopy));
        }
        earth=mix(earth,fields,fieldwork*(.9-.73*farView));
        // The old-map palette is carried by the seams between fields rather than
        // by a uniform brown overlay. Broken loam at the bunds also softens the
        // transition from cultivated squares to grass and bare soil.
        float fieldRim=fieldwork*hedge*(1.-smoothstep(.42,.91,aa));
        vec3 rimSoil=vec3(.254,.190,.112)*(.79+.34*n4.g+.18*n5.r);
        earth=mix(earth,rimSoil,fieldRim*(.11+.08*(1.-farView)));
      }
      float exposedGround=(1.-canopy)*(1.-highland)*(.26+.66*arid+.16*rough);
      vec3 loamPatch=mix(vec3(.224,.188,.119),vec3(.365,.267,.153),
        smoothstep(.31,.77,.47*n0.r+.31*n2.b+.22*n4.g));
      earth=mix(earth,loamPatch,exposedGround*(.035+.065*detail));
      // Low-frequency alluvial fans prevent the plains from reading as a single
      // green slab at continental scale. Keep the modulation below the field
      // detail threshold so close views remain governed by the measured DEM.
      float fan=sin((q.x+q.y*.37)*.006+n2.x*2.4)*.5+.5;
      earth=mix(earth,earth*mix(vec3(.92,.97,.82),vec3(1.08,1.01,.78),fan),atlasView*(1.-highland)*.16);
      float grainFactor=.65+n3.a*.29+n4.r*.245+n5.r*.091+n6.z*.079;
      earth*=grainFactor;
      if(width<39.&&tillable>.003&&mirrorPass<.5){
        vec3 dirt=texture2D(grain,q*.0091).rgb;
        vec3 soil=texture2D(grain,q*.022+dirt.bg*.00386).rgb;
        vec2 site=q+.15*dirt.gb+.029*soil.xz+.0047*n4.xy;
        vec2 parcels=east*site*vec2(3.78,5.13);
        float line=max(abs(fract(parcels.x)-.5),abs(fract(parcels.y)-.5));
        float belt=smoothstep(.411,.498,line)*smoothstep(.39,.93,soil.r+.17*dirt.x);
        earth*=1.-.226*belt*tillable*(1.-smoothstep(7.,26.,width));
      }
      if(width<82.){
        vec3 turf=texture2D(meadow,(groundM+3.*n4.xy)*(78./2048.)).rgb;
        float blades=dot(turf,vec3(.21,.68,.11));
        float fade=1.-smoothstep(33.,79.,width);
        earth*=mix(1.,.53+blades*2.91,fade*(1.-cliffs));
        if(strataSlope>.29&&rough>.01&&mirrorPass<.5){
          // Coarse, dipping beds and smaller jointed rock share an axis but
          // not a repeat length. Project along the actual three face normals.
          vec3 weight=pow(abs(n),vec3(5.));
          weight/=max(.001,weight.x+weight.y+weight.z);
          vec3 axis=vec3(q.x,h*.001+q.x*.157-q.y*.223,q.y);
          axis+=vec3(n3.g-.5,n3.x-.5,n3.b-.5)*.052+vec3(n4)*.005;
          vec3 bed=texture2D(rockMap,axis.zy*vec2(2.83,3.31)).rgb*weight.x+
            texture2D(rockMap,axis.xz*vec2(3.27,2.73)).rgb*weight.y+
            texture2D(rockMap,axis.xy*vec2(2.13,3.52)).rgb*weight.z;
          vec3 seam=axis+vec3(n4.y,n4.b,n4.g)*.0064;
          vec3 chip=texture2D(rockMap,seam.zy*vec2(12.37,9.87)).rgb*weight.x+
            texture2D(rockMap,seam.xz*vec2(8.19,11.63)).rgb*weight.y+
            texture2D(rockMap,seam.xy*vec2(9.15,8.52)).rgb*weight.z;
          float grit=dot(chip,vec3(.31,.57,.12));
          float grainStone=dot(bed,vec3(.32,.61,.07));
          float face=smoothstep(.29,.86,strataSlope+.23*(grit-.17)+.21*(n5.y-.5))*rough*fade;
          float block=.5-abs(n4.b-.48);
          float joint=smoothstep(.34,.49,block+.12*(n5.b-.5))*(1.-smoothstep(.3,.79,n3.b));
          float lamina=abs(fract(axis.y*29.6+.065*(n5.z-.5))-.5);
          float split=(1.-smoothstep(.017,.083,lamina))*smoothstep(.18,.65,n4.a)*(1.-smoothstep(2.,12.,waterPixel));
          vec3 shelf=texture2D(grain,(q+.019*n4.bg)*.073).rgb;
          float groove=1.-smoothstep(.015,.125,abs(shelf.r-.44+.11*(n5.b-.5)));
          float rift=groove*smoothstep(.33,.76,n3.y+.19*n4.r)*(1.-smoothstep(4.,15.,waterPixel));
          float vein=.99+.27*(n4.y-.5)-.19*split-.26*joint-.23*rift;
          vec3 mineral=(.41+bed*3.36)*(.63+chip*2.09)*vein;
          mineral*=mix(vec3(.83,.96,1.16),vec3(1.14,1.02,.9),n3.y);
          earth*=mix(vec3(1.),clamp(mineral,vec3(.38),vec3(2.24)),face);
          float talus=smoothstep(.39,.85,strataSlope)*(1.-smoothstep(.66,1.19,strataSlope));
          vec3 scree=stone*(.47+2.67*grit+.27*n5.b);
          earth=mix(earth,scree,talus*.32*rough*fade);
          float pocket=.42*shelf.b+.34*n4.g+.17*n5.r+.07*n6.b;
          float scrub=smoothstep(.53,.76,pocket+.14*wet-.36*arid)*
            (1.-smoothstep(.68,1.19,strataSlope))*(1.-highland);
          earth=mix(earth,forest*(.62+.56*shelf.b+.49*n6.g),scrub*face*.79);
          // Express height in metres. Screen-space derivatives below turn
          // these changes into directional highlights and shadowed creases.
          microHeight=face*(4.84*(grainStone-.165)+1.11*(grit-.17)+3.73*(n4.y-.5)-.86*rift
            +.42*(n5.g-.5)-.44*split-1.54*joint);
        }
      }
      // Meadow, drying tussocks and patches of thin soil. Fade with the
      // actual pixel footprint, including at the horizon of a low camera.
      if(width<7.&&waterPixel<3.8&&mirrorPass<.5){
        float closeUp=(1.-smoothstep(1.8,7.,width))*(1.-smoothstep(.36,3.8,waterPixel));
        vec2 sod=mat2(5.,-3.,3.,5.)*(groundM/32.);
        vec3 lawn=texture2D(meadow,sod+.037*n5.gb).rgb;
        float patchiness=.39*n4.g+.38*n5.b+.23*n6.a;
        float lush=smoothstep(.27,.72,patchiness+.14*(wet-.5)-.36*arid);
        vec3 wetGrass=mix(vec3(.142,.193,.065),vec3(.037,.088,.044),lush);
        vec3 straw=mix(vec3(.26,.205,.096),vec3(.107,.145,.044),lush);
        vec3 sward=mix(straw,wetGrass,sat(.38+.69*wet-.63*autumn+.17*summer));
        sward*=mix(vec3(1.),vec3(1.51,.89,.67),autumn);
        float wild=(1.-arid)*(1.-cliffs)*(1.-highland)*(1.-.82*fieldwork)*(1.-settlement);
        earth=mix(earth,sward,closeUp*wild*.51);
        float fiber=dot(lawn,vec3(.32,.54,.14));
        float tuft=clamp(.34+3.05*fiber+.34*n6.g,.54,1.66);
        earth*=mix(1.,tuft,closeUp*(.36+.55*wild)*(1.-cliffs));
        earth*=1.+.39*(n5.a-.5)*closeUp*(1.-cliffs);
      }
      // Lambert parallels are circles about the cone's apex. Screen
      // north ceases to be a useful proxy for latitude west of Tibet.
      float parallel=length(q-vec2(1920.,-8758.427))-8758.427;
      float climateZ=mix(parallel,q.y,core);
      float snowLine=mix(4940.,4020.,1.-smoothstep(500.,1590.,climateZ));
      snowLine+=(1.-core)*(570.*smoothstep(700.,1700.,parallel)-1450.*(1.-smoothstep(-2450.,250.,parallel)));
      float snow=smoothstep(snowLine-620.,snowLine+630.,h+360.*(n1.z-.5)+310.*n3.g-480.*ridge);
      float frost=1.-smoothstep(-2.,5.,surfaceTemp(h));
      float white=mix(winter,frost*(.45+.55*airColumn.g),smoothstep(6.,52.,width));
      snow=max(snow,white*(1.-.25*ridge)*smoothstep(0.,1.,(2450.-climateZ)/590.+h*.00038));
      earth=mix(earth,vec3(.70,.754,.806)*(.73+n2.a*.19+n4.z*.08),snow);
      if(core<1.){
        // Recover ridge lighting at the coarser survey interval. A
        // restrained cool lee side keeps the relief legible at map scale.
        vec3 facet=normalize(vec3(hn.x*14.,1.,hn.y*14.));
        float incidence=dot(facet,sunlight)-sunlight.y;
        vec3 tone=mix(vec3(.48,.57,.72),vec3(1.),smoothstep(-.88,.02,incidence));
        tone*=1.+.86*max(incidence,0.);
        earth*=mix(tone,vec3(1.),core);
      }
      earth*=clamp(1.+surfaceLight*mix(.21,1.14,smoothstep(6.,102.,width)),.42,1.79);
      earth*=1.+rough*((n3.y*.48+n4.b*.3+n5.y*.22)-.5)*.92;
      earth*=mix(vec3(1.),vec3(.36,.44,.59),shade*.91);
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
      float damp=airColumn.g*(1.-frost)*(1.-farView);
      earth*=mix(vec3(1.),vec3(.67,.74,.79),damp);
      vec3 verge=earth;
      vec3 track=vec3(.288,.202,.122)*(.54+n4.g*.15+n5.g*.29+n6.z*.35);
      track*=1.-damp*(.27+.29*n5.g);
      track=mix(track,vec3(.445,.465,.463),snow*(.43+.29*n5.g));
      earth=mix(earth,track,sat(route*(dirt+.017)+.33*smoothstep(.03,.28,net.g)*(1.-farView)));
      float roadCore=smoothstep(.045,.72,net.g);
      float roadShoulder=smoothstep(.055,.46,roadNear)*(1.-roadCore)*(1.-farView);
      vec3 shoulder=vec3(.318,.238,.145)*(.72+.24*n4.r+.17*n5.g);
      shoulder=mix(shoulder,vec3(.238,.176,.108),smoothstep(.48,.92,n3.b+.17*n6.x));
      earth=mix(earth,shoulder,roadShoulder*(.14+.13*detail));
      // Urban edges accumulate swept dust and roof runoff. Keep the centre of
      // the footprint available to the city geometry and only tint the broken
      // margin where the mask has been filtered into the neighbouring ground.
      float cityCore=smoothstep(.045,.67,net.b);
      float cityEdge=smoothstep(.055,.53,settlementNear)*(1.-cityCore)*(1.-farView);
      vec3 cityDust=vec3(.281,.226,.157)*(.76+.25*n2.r+.16*n4.b);
      earth=mix(earth,cityDust,cityEdge*(.12+.09*detail));
      if(width<3.7&&mirrorPass<.5){
        vec2 u=(groundM+.45*n5.xy)*(1./16.);
        vec3 ground=texture2D(gravel,u).rgb;
        float coarse=dot(ground,vec3(.23,.66,.11));
        float path=clamp(.21+3.65*coarse,.31,1.89);
        earth*=mix(1.,path,(1.-smoothstep(.75,3.7,width))*(.37+.39*road));
        if(laneBlend>0.&&laneD<6.78){
          // The centre compacted by hooves is interrupted by grass. Wheel
          // furrows drift with the road and soften below pixel resolution.
          float drift=.62*(n5.r-.5)+.54*(n4.g-.5)+.19*(n6.b-.5);
          float d=laneD+drift;
          float wheel=abs(d-.88);
          float outerRut=abs(laneD+.6*(n5.g-.5)-2.42);
          float aa=clamp(waterPixel,.04,1.32);
          float rut=(1.-smoothstep(.037,.174+aa*.65,wheel))*(1.-smoothstep(.21,.84,aa));
          float scar=(1.-smoothstep(.04,.28+aa*.8,outerRut))*smoothstep(.46,.86,n5.b+.24*(n6.g-.5));
          float crown=1.-smoothstep(.12,.44+aa*.7,wheel);
          float worn=1.-smoothstep(.16,.84+aa,wheel);
          float damp=smoothstep(.28,.83,n5.g+.28*(n6.r-.5));
          float wear=smoothstep(.16,.72,n5.g+.43*(n4.a-.5)+.35*(n6.b-.5));
          vec3 clay=mix(vec3(.342,.244,.148),vec3(.207,.133,.078),damp*.82);
          clay=mix(clay,vec3(.41,.308,.191),.48*arid);
          clay*=.47+.43*n6.b+.22*n5.r+.26*path+.21*n4.g;
          clay*=1.+(.19*worn+.14*crown-.64*rut)*(.18+.76*wear)-.23*scar;
          float fringe=smoothstep(2.42,5.25,d+1.58*(n6.b-.5)+2.11*(n5.r-.5));
          float weeds=max(fringe,(1.-smoothstep(.06,.69,d))*(1.-wear)*.39);
          // Traffic clears the middle first. Snow lingers on the verge
          // and in islands between the dark, wet wheel marks.
          float slush=sat(.24+.47*n5.g+.21*(n6.r-.5)+.37*fringe-.21*worn);
          vec3 frost=vec3(.569,.597,.621)*(.67+.32*path+.18*n5.r-.38*rut);
          clay=mix(clay,frost,snow*slush);
          clay=mix(clay,verge*mix(vec3(.75,.82,.62),vec3(.91),snow),weeds*(1.-arid*.72));
          earth=mix(earth,clay,laneBlend*smoothstep(.02,.49,road));
        }
      }
      if(width<35.&&net.r>.011){
        float exposed=smoothstep(.03,.139,net.r+.057*(n4.x-.5)+.061*(n5.g-.5)+.054*(n3.r-.61));
        vec3 gravelBed=texture2D(gravel,(q+.004*n5.yx)*13.61).rgb;
        vec3 alluvium=mix(vec3(.344,.274,.172),vec3(.151,.144,.114),.92*rough+.07*n3.b);
        alluvium*=(.63+2.06*gravelBed)*(.43+.279*n4.r+.286*n5.g+.23*n6.b);
        earth=mix(earth,alluvium,exposed*(1.-smoothstep(10.,35.,width)));
      }
      if(pool>.001&&net.r>.014){
        // A damp, vegetated fringe between cultivated land and shallow water.
        float margin=pool*smoothstep(.017,.091,net.r+.041*(n5.y-.5))*(1.-island);
        float plants=smoothstep(.32,.72,.52*n4.r+.34*n5.g+.14*n3.z);
        vec3 beach=mix(vec3(.205,.17,.103),vec3(.079,.118,.036),plants*(1.-smoothstep(675.,1950.,h)));
        vec3 shingle=texture2D(gravel,(q+.003*n5.yx)*16.3).rgb;
        beach*=(.55+1.8*shingle)*(.69+.28*n5.x+.4*n6.b);
        earth=mix(earth,beach,margin*(1.-smoothstep(10.,43.,width)));
      }
      earth*=1.-.21*smoothstep(.115,.56,net.r);
      earth*=1.-smoothstep(.52,.96,.56*n0.g+.32*n1.y+.12*n2.b)*.21;
      if(coastD>-180.&&coastD<shoreAA+3.){
        float wet=smoothstep(-15.+5.*n5.b,-2.,coastD);
        float beach=smoothstep(-149.,-63.,coastD+58.*(n3.b-.46));
        float stone=smoothstep(.036,.153,slope+.085*(n3.x-.44)+.037*(n4.z-.5));
        vec3 bed=texture2D(gravel,(q+n5.xy*.001)*6.52).rgb;
        vec3 sand=mix(vec3(.357,.277,.178),vec3(.51,.418,.303),n3.b);
        vec3 rock=texture2D(rockMap,q*5.13).rgb;
        vec3 beachBed=mix(sand*(.78+.21*bed.g+.23*bed.r+.1*(n6.z-.5)),
          vec3(.106,.111,.112)*(.61+2.13*rock),stone);
        beachBed*=mix(vec3(1.),vec3(.46,.51,.56),wet);
        beachBed*=.73+.34*n4.r+.14*n5.a;
        if(waterPixel<2.8){
          // Ribbed sand, scattered gravel and a broken high-water line. Fade
          // grains before their spacing becomes smaller than one pixel.
          vec2 shore=(surfacePoint+waterOrigin.zw)/2048.;
          vec3 flecks=textureLod(grain,shore*31.,clamp(log2(max(.1,waterPixel*3.87)),0.,4.)).rgb;
          float wrinkles=6.7*coastD+4.7*n5.z+2.2*n6.x;
          float ridges=.065*cos(wrinkles)*(1.-smoothstep(.09,.53,waterPixel));
          float grit=(flecks.r-.5)*.17+(.091*(n6.b-.5));
          float deposits=coastD+10.1+3.8*(n5.g-.5)+2.1*(n6.x-.5);
          float wrack=exp(-abs(deposits)*.82)*smoothstep(.31,.68,.62*flecks.z+.38*n6.w);
          beachBed*=1.+(grit+ridges-.43*wrack)*(1.-smoothstep(.49,2.8,waterPixel));
        }
        earth=mix(earth,beachBed,beach*(1.-smoothstep(65.,270.,width))*(1.-.9*settlement));
      }

      diffuseColor.rgb=max(vec3(.006),earth);
    }
  `;


  const reliefNormal=`
    #include <normal_fragment_maps>
    vec3 pointM=vec3(surfacePoint.x,landPosition.y*1000.,surfacePoint.y);
    vec3 dxM=dFdx(pointM),dyM=dFdy(pointM);
    vec3 eroded=cross(dxM,dyM);
    float incidence=dot(eroded,eroded);
    if(incidence>1.e-20){
      eroded*=inversesqrt(incidence)*sign(eroded.y);
      normal=normalize(mix(normal,mat3(viewMatrix)*eroded,
        .54*rough*smoothstep(.36,2.19,width)*(1.-smoothstep(12.,31.,width))));
    }
    vec3 across=cross(dyM,n),along=cross(n,dxM);
    float det=dot(dxM,across);
    vec3 relief=dFdx(microHeight)*across+dFdy(microHeight)*along;
    float attenuation=sign(det)/max(.0001,abs(det)+length(relief)*.86);
    normal=normalize(normal-mat3(viewMatrix)*relief*attenuation);
    normal=normalize(mix(normal,viewMatrix[1].xyz,water));
  `;
  const lightWater=`
    float sunPool=water<1.?cloudLight(q,localAir,width,night,clock):1.;
    outgoingLight*=mix(vec3(.0,.054,.216),vec3(1.),sunPool);
    if(paddy>.002){
      // Shallow, broken patches of standing water reflect the sky. Keep
      // them out of the river mask, which drives navigation and wakes.
      float f=pow(1.-clamp(eye.y,0.,1.),3.);
      float flash=pow(max(0.,dot(eye,vec3(-sunlight.x,sunlight.y,-sunlight.z))),122.);
      vec3 sky=waterAir*vec3(.54,.69,.79)*(1.-.41*night);
      outgoingLight=mix(outgoingLight,sky,(.12+.56*f)*paddy);
      outgoingLight+=waterSun*(.16+.43*n5.b)*flash*paddy*(1.-night)*(1.-shade);
    }
    if(coastD> -21.&&coastD<4.){
      float wet=smoothstep(-21.,-1.,coastD)*(1.-smoothstep(1.5,32.,waterPixel));
      vec3 sheen=mix(waterAir,vec3(.16,.241,.288),smoothstep(.04,.74,eye.y));
      float reflectance=(.044+.62*pow(1.-clamp(eye.y,.0,1.),5.))*wet;
      float film=smoothstep(-11.,-.4,coastD+2.76*(n5.g-.5)-1.83*n6.b);
      float sunPath=max(0.,dot(eye,vec3(-sunlight.x,sunlight.y,-sunlight.z)));
      float gleam=pow(sunPath,146.)*film*(.48+.63*n6.g)*(1.-night*.92);
      outgoingLight=mix(outgoingLight,sheen,reflectance*(.68+.37*n6.x+.21*film))+waterSun*gleam*.29;
    }
    // Underwater radiance and specular reflection are separate. Only the
    // transmitted term sees the depth, bottom and suspended sediment.
    if(water>.004){
      vec2 p=surfacePoint+waterOrigin.zw;
      vec2 current=vec2(0.);
      float lake=0.,shoal=0.,waterline=0.,shelfLake=0.;
      if(salt<.999&&width<540.){
        if(waterPixel<4.)current=currentAt(surfacePoint);
        float bankPixel=max(.0001,waterPixel*.00074);
        vec2 around=q+jitter*.79;
        float shallowness=bankDepth(around+(.009*n4.zx-.0045),max(bankPixel,.042));
        float shelf=bankDepth(around+.045*(n3.xy-.5),max(bankPixel,.154));
        float closeBank=bankSample(around,max(bankPixel,.009));
        lake=max(pool,smoothstep(.852,.982,max(shallowness,shelf)));
        if(pool>.01)current*=1.-pool;
        waterline=(1.-smoothstep(.41,.81,closeBank))*(1.-smoothstep(3.5,26.,waterPixel));
        shoal=(1.-smoothstep(.39,.862,shallowness))*.67+.33*(1.-smoothstep(.31,.847,shelf));
        shoal*=1.-smoothstep(12.,97.,width);
        if(width>2.){
          vec2 warp=q+.48*(n2.xy-.5)+.17*(n3.xy-.5);
          float basin=.53*bankDepth(warp,max(.87,bankPixel))+
            .34*bankDepth(warp,max(3.4,bankPixel))+.13*bankSample(warp,9.3);
          shelfLake=smoothstep(.33,.64,basin)*(1.-smoothstep(.65,.99,basin))*smoothstep(2.,17.,width);
        }
      }
      float channel=clamp(length(current),0.,1.);
      float deep=smoothstep(.548,.927,data.b);
      float load=smoothstep(.008,.176,data.b)*(1.-smoothstep(.188,.265,data.b));
      float lift=smoothstep(1050.,2190.,h);
      float cover=1.-smoothstep(33.,96.,width);
      float exposure=mix(.46+.12*lake,1.,salt);
      float swell=mix(.19+.086*lake-.069*channel,.83+.27*deep,salt);
      WaterSurface ws=waves(p,waterPixel,current*(.83-.52*shoal),exposure*cover,swell*cover);
      // At kilometre-scale framing the footprint covers dozens of small
      // ripples. Resolve wind streaks in their place, anchored to the water.
      vec2 windCoord=mat2(.86,-.51,.51,.86)*q;
      float streaks=smoothstep(1.1,6.2,waterPixel)*(1.-smoothstep(46.,127.,width));
      if(streaks>.001){
        vec2 band=windCoord*vec2(.32,.173)+n4.xy*.007-vec2(clock*.00089,.0);
        vec4 chop=textureLod(grain,band,clamp(log2(max(.21,waterPixel*.054)),0.,4.));
        vec4 train=textureLod(grain,band*2.94+.24,clamp(log2(max(.25,waterPixel*.18)),0.,4.));
        ws.slope+=streaks*(chop.xy+train.wz-1.)*exposure*.117;
        ws.crest+=(chop.z-.5)*streaks*.4;
      }
      float brightness=.866+.169*n1.g+.059*n2.x+.027*n4.a;
      // The offshore distance is a depth proxy, not real bathymetry.
      // Modulate it by submerged shoals and the concentration of river silt.
      vec4 stirring=coastalDrift(q,waterPixel);
      float flow=0.;
      if(salt>.001||h<10.)flow=outflow(q,stirring);
      float shallow=clamp((1.-deep)*(.81+.43*stirring.y+.16*stirring.w),0.,1.);
      vec3 marine=mix(vec3(.004,.034,.079),vec3(.023,.158,.162),shallow);
      marine=mix(marine,vec3(.088,.201,.154),pow(shallow,4.)*.79);
      marine*=1.+.13*stirring.z+.06*stirring.w;
      float haze=flow*(.76+.14*summer+.14*stirring.z);
      vec3 mud=mix(vec3(.093,.15,.105),vec3(.227,.154,.072),smoothstep(.19,.85,haze));
      marine=mix(marine,mud,smoothstep(.002,.86,haze));

      if(salt>.001&&tideD<365.){
        float m=max(0.,tideD);
        float shelf=1.-smoothstep(1.,329.,m);
        float steep=smoothstep(.018,.148,slope);
        vec3 bottom=mix(vec3(.243,.213,.149),vec3(.073,.093,.092),steep);
        bottom*=.54+.44*n5.r+.26*n4.b+.24*n6.r;
        marine=mix(marine,vec3(.038,.176,.158),shelf*(.51+.34*n3.r));
        marine=mix(marine,bottom,exp(-.061*m)*.84);

        // Incoming fronts straighten offshore, roll over, then disperse in
        // streaks behind the breaker. Short wind ripples persist in the gaps.
        float detail=1.-smoothstep(1.12,10.,waterPixel);
        float nearSurf=(1.-smoothstep(7.,87.+37.*n4.x,m))*(1.-.87*shelter);
        float travel=breakerPhase(swellPhase,max(0.,coastD))+ws.crest*.44+.42*(n5.r-.5);
        float surge=.5+.5*cos(travel);
        float breaker=pow(surge,5.);
        vec2 pushed=(p+beachNormal*(3.*sin(travel)+.38*sin(clock*.65)))/2048.;
        vec4 torn=textureLod(grain,2.*pushed+vec2(.027,.01),clamp(log2(max(.21,waterPixel*.25)),0.,4.));
        vec2 drift=torn.yw*.00092+vec2(sin(clock*.73),cos(clock*.92))*.00039;
        vec4 spray=textureLod(grain,pushed*11.+drift,clamp(log2(max(.16,waterPixel*1.4)),0.,4.));
        float bubbles=.49*torn.x+.26*spray.r+.25*n6.b;
        float patches=smoothstep(.27,.75,.48*n4.r+.52*n5.g+.18*(torn.g-.5));
        float returnFlow=.5+.5*sin(swellPhase-.84);
        float edge=1.-smoothstep(.0,2.4+4.7*patches+1.27*returnFlow,m);
        float ribbon=smoothstep(.37,.84,.49*breaker+.21*surge+.61*bubbles-.2);
        float wash=clamp(edge*.87+nearSurf*(.15+.91*patches)*ribbon,0.,1.);
        float lace=smoothstep(.24,.66,bubbles+.23*wash);
        float holes=smoothstep(.12,.74,spray.b+.24*(torn.z-.5));
        float froth=wash*(.17+lace*(.46+.42*holes));
        float laceEdge=(1.-smoothstep(0.,.75+spray.x,m))*(.11+.28*holes);
        ws.foam+=mix(.102*nearSurf,froth+laceEdge,detail);
        ws.slope*=mix(.49,1.,smoothstep(.0,67.,m));
        ws.slope-=beachNormal*(.089*sin(travel+.42)*surge+.047*breaker)*nearSurf*detail;
        ws.crest+=.43*breaker*nearSurf*detail;
      }

      float basinNoise=clamp(.49*n2.y+.21*n1.a+.18*n3.r+.12*n4.y,0.,1.);
      vec3 freshwater=mix(vec3(.021,.092,.088),vec3(.045,.148,.118),basinNoise);
      freshwater=mix(freshwater,vec3(.018,.091,.117),lake*.57);
      freshwater=mix(freshwater,vec3(.007,.042,.101),lift);
      float muck=smoothstep(.03,.95,load);
      vec3 silt=mix(vec3(.169,.106,.057),vec3(.254,.169,.092),basinNoise);
      freshwater=mix(freshwater,silt,muck*(.86+.111*summer));
      vec3 sand=mix(vec3(.124,.206,.149),vec3(.313,.201,.09),muck);
      vec3 bankBed=mix(sand,vec3(.048,.163,.147),lift);
      vec3 shallows=textureLod(gravel,q*12.6+.16*n4.xz,clamp(log2(max(1.,waterPixel*6.45)),0.,7.)).rgb;
      float freshet=shoal*(.54+.22*n4.y);
      float stones=waterline*(.44+.33*n4.a)*(1.-muck*.83);
      bankBed=mix(bankBed,vec3(.157,.212,.162)*(.47+2.4*shallows),stones);
      freshwater=mix(freshwater,bankBed,freshet);
      freshwater=mix(freshwater,vec3(.108,.172,.127)*(.77+.46*n4.r),waterline*.49);
      float littoral=shelfLake*(.72+.47*stirring.g+.14*stirring.x);
      vec3 aquatic=mix(vec3(.038,.164,.146),vec3(.138,.193,.11),smoothstep(.45,.86,littoral));
      freshwater=mix(freshwater,aquatic,littoral);
      freshwater*=1.+.22*stirring.b+.18*stirring.a;
      freshwater=mix(freshwater,mud,.77*haze);
      freshwater=mix(freshwater,vec3(.041,.132,.164),farView*.51);
      ws.foam+=waterline*(.07+.24*max(0.,ws.crest))*(1.-salt);
      vec3 waterBody=mix(freshwater,marine,salt)*brightness;

      waterBody+=(.39+.61*salt)*vec3(.012,.055,.049)*max(.0,ws.crest+.17);
      waterBody*=mix(vec3(1.),vec3(.21,.34,.57),night);
      waterBody*=mix(vec3(1.),vec3(.87,.67,.48),waterGlow*.74);
      float light=smoothstep(.002,.29,reflectedLight.directDiffuse.r/max(.005,diffuseColor.r))*(1.-shade);
      waterBody*=mix(vec3(.45,.64,.77),vec3(1.),light);
      vec3 waterView=waterLight(waterBody,eye,mirrorView*vec4(-vViewPosition,1.),
        ws,exposure,waterPixel,light,salt);
      outgoingLight=mix(outgoingLight,waterView,water);
    }

    // Blue skylight is scattered in the distance, strongest in valleys.
    float optical=length(vViewPosition);
    float mist=(1.-exp2(-max(0.,optical-.45*width)*.129))*(1.-smoothstep(11.,57.,width));
    mist*=.59*(1.-.59*smoothstep(2700.,4610.,h))*(.94+.13*n1.r);
    vec3 haze=mix(vec3(.243,.318,.367),vec3(.423,.309,.227),lamps*.79);
    // Country-wide aerial perspective is a separate, gentle layer from the
    // close mountain mist. It preserves coastlines and rivers while reducing
    // contrast toward the horizon, like humid distance over a real basin.
    float aerial=atlasView*smoothstep(600.,3300.,optical)*(.132+.155*(1.-smoothstep(2600.,4700.,h)));
    outgoingLight=mix(outgoingLight,haze*(1.-.78*night),mist+aerial);
    if(political>.1&&water<.85){
      vec2 uv=(q-provinceRect.xy)/provinceRect.zw;
      vec4 realm=texture2D(province,uv);
      vec2 rim=min(uv,1.-uv)*provinceRect.zw;
      float fade=smoothstep(0.,96.,min(rim.x,rim.y));
      // The territory raster stores a full-alpha pixel only on a boundary;
      // colour distance is not stable across the faction palette.
      float boundary=smoothstep(.72,.97,realm.a)*fade;
      vec3 territory=mix(realm.rgb,realm.rgb*vec3(1.12,1.03,.86),atlasView*.48);
      float territoryWeight=realm.a*(.50+atlasView*.14)*fade;
      outgoingLight=mix(outgoingLight,territory*(.15+.76*dot(outgoingLight,vec3(.25,.62,.13))),territoryWeight);
      outgoingLight=mix(outgoingLight,vec3(.93,.69,.29)*(.32+.48*atlasView),boundary*(.16+.08*atlasView));
    }
    outgoingLight=cloudDeck(outgoingLight,q,h,width,night);
    #include <opaque_fragment>
    // Preserve the terrain water classification in the otherwise unused
    // render-target alpha. HanFinish uses it to avoid treating animated water
    // relief as contact geometry; the visible colour remains fully opaque.
    gl_FragColor.a=mirrorPass>.5?reflectedReach(vViewPosition):water;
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
      // The sky reaches the same fog colour at zero altitude. Forward
      // scattering across the land/sky seam is integrated in HanFinish.
      gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeColor,veil);
    #endif
  `;
  root.HanLandscape={install,atlasHeight};

})(window,THREE);
