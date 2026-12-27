// SPDX-License-Identifier: MPL-2.0

/* Metre-scale meadow patches and loose scree. Keep positions local to
 * small tiles for precision, with repeatable seeds on either side of zero. */
(function(root,T){
  'use strict';
  const {noise,random,clamp,smooth}=HanWorld;
  function install(ctx){
    const {scene,geo,uniforms,view}=ctx;
    const group=new T.Group();
    scene.add(group);group.name='野草';
    const coast=geo.raw.coast,coastWidth=geo.W+1;
    // `geo.shore()` intentionally returns a fixed dry-land value on the land
    // side of the ocean boundary. That is useful for roads and settlements,
    // but it lets inspection-scale grass clusters grow right up to the
    // anti-aliased coastal band. Their warm blade tint then reads as brown
    // speckles over the moving water in a low shore view. Keep a small CPU
    // clearance from the source coastline; the raw grid is already resident,
    // so this does not add a sampler or another texture budget entry.
    function coastClearance(x,z,limit=1.08){
      const ix=Math.round(x),iz=Math.round(z),radius=Math.ceil(limit);
      let best=Infinity;
      for(let dz=-radius;dz<=radius;dz++)for(let dx=-radius;dx<=radius;dx++){
        const xx=Math.max(0,Math.min(geo.W,ix+dx)),zz=Math.max(0,Math.min(geo.H,iz+dz));
        const n=coast[zz*coastWidth+xx];
        if(n>1||n===1&&geo.lakes.length<2)best=Math.min(best,Math.hypot(x-xx,z-zz));
      }
      return best;
    }
    const visibility={value:1},focus={value:new T.Vector4()},patchUV={value:new T.Vector2()};
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,uniforms,{visibility,focus,patchUV});
      sh.vertexShader=`attribute vec4 clump;
        attribute vec4 habitat;
        uniform vec4 focus;
        uniform vec2 patchUV,localWind;
        uniform float visibility,clock,summer,autumn,winter;
        uniform sampler2D sheet;
        uniform vec4 frame;
        varying float tuft;
        `+sh.vertexShader.replace('#include <color_vertex>',`
          #include <color_vertex>
          vec2 p=clump.xz;
          float phase=habitat.r;
          float herb=habitat.g;
          bool rock=clump.w<0.;
          vec3 tint=mix(vec3(.272,.186,.069),vec3(.052,.142,.028),herb);
          tint*=vec3(1.-summer*.19,1.+summer*.16,1.);
          tint=mix(tint,vec3(.321,.181,.061),autumn*(.59+.26*phase));
          tint=mix(tint,vec3(.318,.295,.216),winter);
          tuft=rock?0.:max(0.,position.y);
          if(rock)tint=mix(vec3(.106,.101,.087),vec3(.351,.293,.212),herb);
          vColor.xyz*=tint*(.68+.62*habitat.b);
          if(color.r>2.){
            vec3 head=mix(tint*1.29,vec3(.64,.473,.191),.13+.59*autumn);
            vColor.xyz=(phase<.064&&herb>.49&&winter<.2)?vec3(.94,.79,.53):head;
          }
        `).replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float a=6.283*phase;
          vec2 swing=vec2(sin(a),cos(a));
          mat2 turn=mat2(swing.y,swing.x,-swing.x,swing.y);
          vec2 offset=turn*position.xz;
          // Whole gusts cross the tile border continuously (64 m period).
          if(!rock){
            float gust=sin(clock*1.81+dot(p,vec2(.19635,.098175)));
            float flutter=sin(clock*3.24+dot(p,vec2(.58905,.3927))+phase);
            offset+=localWind*tuft*tuft*(.29+.28*gust+.09*flutter);
          }
          // Fade the next subset before it leaves the uploaded tile.
          // The outer fade uses each root rather than the tile centre.
          vec2 cell=floor(p/64.)*64.+32.;
          float density=(1.-.78*smoothstep(77.,216.,distance(cell,focus.xy)))*focus.z;
          float growth=smoothstep(-.001,.087,density-habitat.a);
          float fade=1.-smoothstep(.64*focus.w,focus.w-13.,distance(p,focus.xy));
          float sz=abs(clump.w)*visibility*growth*fade;
          transformed.xz=clump.xz+sz*offset;
          transformed.y=clump.y+sz*position.y*(rock?.39+.43*phase:1.+summer*.21-.55*winter);
          // New construction, gates, roads and river edges share one mask.
          vec2 site=patchUV+p*(.001*frame.z);
          if(max(abs(site.x),abs(site.y))<.499){
            vec3 cover=texture2D(sheet,site+.5).rgb;
            if(cover.b>.45||cover.r>.125||cover.g>(rock?.43:.25))transformed=clump.xyz;
          }
        `);
      sh.fragmentShader='varying float tuft;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          normal=normalize(vNormal);
        `).replace('#include <opaque_fragment>',`
          outgoingLight+=diffuseColor.rgb*(.034+.12*tuft);
          #include <opaque_fragment>
        `);
    };
    // Curved ribbons at the centre of the tussock, single outward blades
    // on the perimeter and a fine stalk supporting the seed head.
    const pos=[],norm=[],rgb=[],ids=[];
    function vertex(x,y,z,c,s,light){
      pos.push(x,y,z);norm.push(c*.46,.88,s*.46);
      rgb.push(light,light,light*.86);
    }
    for(let i=0;i<9;i++){
      const a=i*2.39996,c=Math.cos(a),s=Math.sin(a);
      const w=.034+.027*(i%3)*.5,d=.045+.027*i,h=1.03-.062*i+.14*Math.sin(i*4);
      const lean=.14+.038*i,k=pos.length/3;
      const blade=(r,y,b,v)=>vertex(c*r-s*b,y,s*r+c*b,c,s,v);
      blade(d,-.19,w,.26);blade(d,-.19,-w,.32);
      if(i<3){
        blade(d+lean*.28,h*.63,w*.59,.91);blade(d+lean*.28,h*.63,-w*.59,.85);
        ids.push(k,k+1,k+2,k+2,k+1,k+3,k+2,k+3,k+4);
      }else ids.push(k,k+1,k+2);
      blade(d+lean,h,0,1.52);
    }
    const stem=pos.length/3;
    vertex(-.019,-.13,0,.2,.3,.41);vertex(.019,-.13,0,.2,.3,.41);vertex(.06,1.22,0,.2,.3,1.5);
    vertex(.016,1.08,0,.2,.3,3);vertex(.102,1.09,0,.2,.3,3);vertex(.088,1.29,0,.2,.3,3);
    ids.push(stem,stem+1,stem+2,stem+3,stem+4,stem+5);
    const meadow=new T.BufferGeometry();
    meadow.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    meadow.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
    meadow.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    meadow.setIndex(ids);
    const scree=new T.IcosahedronGeometry(1,0);
    const rocks=scree.attributes.position,tones=[];
    for(let i=0;i<rocks.count;i++){
      const x=rocks.getX(i),y=rocks.getY(i),z=rocks.getZ(i);
      rocks.setXYZ(i,x+.16*y,.87*y+.19*x,.73*z+.17*y);
      const shade=.63+.46*y;
      tones.push(shade,shade,shade);
    }
    scree.computeVertexNormals();
    scree.setAttribute('color',new T.Float32BufferAttribute(tones,3));

    const chunks=new Map(),stride=.064;
    function create(i,j){
      const x0=i*stride,z0=j*stride,cx=x0+stride*.5,cz=z0+stride*.5;
      const y0=geo.surface(cx,cz),t=geo.nearest(cx,cz);
      if(y0<.001||geo.townDistance(t,cx,cz)<-.051)return null;
      const dry=smooth(.12,.91,ctx.landscape.aridity(cx,cz));
      const alpine=smooth(2350,4050,y0*1000/geo.exaggeration);
      const coastGap=coastClearance(cx,cz,1.14);
      if(coastGap<1.025)return null;
      const slope=Math.hypot(geo.surface(cx+.02,cz)-geo.surface(cx-.02,cz),
        geo.surface(cx,cz+.02)-geo.surface(cx,cz-.02))/.04;
      const broken=smooth(.06,.69,slope);
      const rng=random(37019+Math.imul(i,1376251)+Math.imul(j,53017));
      const blades=[],herbs=[],stones=[],minerals=[];
      const moat=ctx.cities.plans[t.id].moat,limit=moat?.029+moat*.001:.007;
      const landing=ctx.ports.nearby(cx,cz);
      const samples=innerWidth<720?542:955;
      for(let l=0;l<samples;l++){
        const x=x0+rng()*stride,z=z0+rng()*stride;
        const edge=geo.townDistance(t,x,z);
        if(landing&&HanPorts.occupies(landing,x,z))continue;
        if(edge<limit||coastGap<1.14&&coastClearance(x,z)<1.08)continue;
        const p=geo.road(x,z,.017);
        if(p&&p.distance<.0032)continue;
        const water=geo.shore(x,z);
        if(water<.0021)continue;
        const margin=p?1-smooth(.005,.015,p.distance):0;
        const bank=1-smooth(.003,.019,water);
        const cover=.55*noise(x*62,z*61)+.32*noise(x*172,z*149)+.24*noise(x*461,z*394);
        const lush=clamp(.62+.57*cover+.26*bank-.61*dry-.31*alpine,0,1);
        const patch=clamp(.49+.83*cover+margin*.44+bank*.73-.4*dry-.32*alpine-.39*broken,0,1);
        const dx=(x-x0)*1000,dz=(z-z0)*1000;
        if(rng()<.012+.154*margin+.23*bank+.18*broken+.055*dry){
          const n=1+Math.floor(3*rng());
          for(let k=0;k<n;k++){
            const u=x+(rng()-.5)*.0016,v=z+(rng()-.5)*.0016;
            const radius=(.077+Math.pow(rng(),3)*(.234+.36*bank+.84*broken+.09*margin))*(k?.64:1);
            stones.push((u-x0)*1000,(geo.surface(u,v)-y0)*1000-.034,(v-z0)*1000,-radius);
            minerals.push(255*rng(),255*clamp(rng()*.72+dry*.29,0,1),255*rng());
          }
        }
        if((p&&p.distance<.0052)||rng()>patch)continue;
        const count=2+Math.floor(4*patch);
        const height=(.54+.54*patch+.8*bank+.127*margin)*(1.-dry*.38-alpine*.38);
        for(let k=0;k<count;k++){
          const u=dx+(rng()-.5)*2.38,v=dz+(rng()-.5)*2.37;
          // Never reuse a neighbour's elevation across a slope.
          const y=1000*(geo.surface(x0+u*.001,z0+v*.001)-y0)-.035;
          blades.push(u,y,v,(.34+rng()*.71)*height);
          herbs.push(255*rng(),255*clamp(lush+(rng()-.5)*.34,0,1),255*rng());
        }
      }
      if(!blades.length&&!stones.length)return null;
      const pack=(points,tints)=>{
        const data=new Uint8Array(points.length);
        for(let i=0,j=0;i<data.length;i+=4,j+=3){
          data[i]=tints[j];data[i+1]=tints[j+1];data[i+2]=tints[j+2];
          data[i+3]=Math.floor(255*i/data.length);
        }
        return {points:new Float32Array(points),tints:data};
      };
      return {x0,y0,z0,grass:pack(blades,herbs),stone:pack(stones,minerals),
        bounds:new T.Sphere(new T.Vector3(cx,y0,cz),.057*(1+slope))};
    }

    // Chunks are CPU caches, not separate draws. Stream the visible subset
    // into two reusable buffers, anchored on the nearest 64 m origin. Keep
    // positions small even when the camera is thousands of km west.
    function batch(shape,kind){
      let mesh,positions,tones;
      return (tiles,ox,oy,oz)=>{
        let count=0;
        for(const tile of tiles){
          const data=tile[kind];
          data.count=Math.ceil(data.points.length*.25*tile.fraction);
          count+=data.count;
        }
        if(!count){if(mesh)mesh.visible=false;return}
        if(!mesh||positions.count<count){
          if(mesh){group.remove(mesh);mesh.geometry.dispose()}
          const g=new T.InstancedBufferGeometry(),size=2**Math.ceil(Math.log2(Math.max(2048,count)));
          for(const attr of ['position','normal','color'])g.setAttribute(attr,shape.attributes[attr]);
          if(shape.index)g.setIndex(shape.index);
          positions=new T.InstancedBufferAttribute(new Float32Array(size*4),4).setUsage(T.DynamicDrawUsage);
          tones=new T.InstancedBufferAttribute(new Uint8Array(size*4),4,true).setUsage(T.DynamicDrawUsage);
          g.setAttribute('clump',positions);g.setAttribute('habitat',tones);
          mesh=new T.Mesh(g,mat);
          mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.name=kind;
          mesh.scale.setScalar(.001);group.add(mesh);
        }
        const target=positions.array;
        let offset=0;
        for(const tile of tiles){
          const {points,tints,count}=tile[kind];
          const x=1000*(tile.x0-ox),y=1000*(tile.y0-oy),z=1000*(tile.z0-oz);
          for(let k=0,j=offset*4;k<4*count;k+=4,j+=4){
            target[j]=points[k]+x;target[j+1]=points[k+1]+y;
            target[j+2]=points[k+2]+z;target[j+3]=points[k+3];
          }
          tones.array.set(tints.subarray(0,count*4),offset*4);
          offset+=count;
        }
        for(const a of [positions,tones]){
          a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true;
        }
        mesh.geometry.instanceCount=count;
        mesh.position.set(ox,oy,oz);mesh.visible=true;
      };
    }
    const grass=batch(meadow,'grass'),stone=batch(scree,'stone');
    const frustum=new T.Frustum(),matrix=new T.Matrix4();
    let last='',ox=0,oz=0;
    return {tick(){
      visibility.value=1-smooth(.2,.57,view.width);
      group.visible=visibility.value>.025;
      if(!group.visible)return;
      // A change of survey panel can alter the height of a cached root.
      const survey=(geo.station?.id??-1)+':'+(geo.panel?.id??-1);
      if(last!==survey){chunks.clear();last=survey}
      const tiles=[],r=clamp(view.width*.74,.149,.239);
      const weight=1-.55*smooth(.19,.5,view.width);
      const x=view.x+Math.sin(view.yaw)*.20*view.width,z=view.z+Math.cos(view.yaw)*.20*view.width;
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(ctx.cam.projectionMatrix,ctx.cam.matrixWorldInverse));
      let changed=false;
      for(let j=Math.floor((z-r)/stride);j<=Math.floor((z+r)/stride);j++){
        for(let i=Math.floor((x-r)/stride);i<=Math.floor((x+r)/stride);i++){
          const distance=Math.hypot((i+.5)*stride-x,(j+.5)*stride-z);
          if(distance>r+.035)continue;
          const key=i+524288*j;
          if(!chunks.has(key))chunks.set(key,create(i,j));
          const tile=chunks.get(key);
          if(!tile||!frustum.intersectsSphere(tile.bounds))continue;
          const density=(1-.78*smooth(.077,.216,distance))*weight;
          const fraction=Math.ceil(density*16)/16;
          if(tile.fraction!==fraction||tile.order!==tiles.length)changed=true;
          tile.order=tiles.length;tile.fraction=fraction;
          tiles.push(tile);
        }
      }
      for(const [key,tile] of chunks){
        if(tile&&tiles[tile.order]===tile)continue;
        if(tile&&tile.order!=null){tile.order=null;changed=true}
        if(chunks.size>73)chunks.delete(key);
      }
      if(changed||!tiles.length){
        ox=Math.round(x/stride)*stride;oz=Math.round(z/stride)*stride;
        const oy=geo.surface(ox,oz);
        grass(tiles,ox,oy,oz);stone(tiles,ox,oy,oz);
      }
      const f=uniforms.frame.value;
      patchUV.value.set((ox-f.x)*f.z,(oz-f.y)*f.z);
      focus.value.set((x-ox)*1000,(z-oz)*1000,weight,r*1000);
    }};
  }
  root.HanGrasses={install};
})(window,THREE);
