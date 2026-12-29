// SPDX-License-Identifier: MPL-2.0

/* Groves use true branch layers at different heights and orientations.
 * Every plant has a fixed world position and a terrain contact shadow. */
(function(root,T){
  'use strict';
  const {noise,random,clamp,smooth}=HanWorld;
  function treeShape(pine,far=false){
    const seed=random(pine?19:130),pos=[],uv=[],rgb=[],normal=[],indices=[];
    function put(x,y,z,u,v,light,nx,ny,nz){
      pos.push(x,y,z);uv.push(u,v);rgb.push(light,light,light);
      const k=1/Math.hypot(nx,ny,nz);
      normal.push(nx*k,ny*k,nz*k);
    }
    const tau=2*Math.PI;
    // A flared foot, narrower middle bole and a bent leader. Branch
    // origins use the same centreline so the forks stay joined.
    const bend=y=>pine?y*.018:Math.max(0,y-.145)*.079;
    const rings=far?[]:[[-.12,.046],[.076,.024],[.33,.019],[.915,.003]];
    for(let i=0;i<rings.length;i++){
      const [y,radius]=rings[i],n=5;
      for(let j=0;j<n;j++){
        const a=j*tau/n,k=i*n+j,l=i*n+(j+1)%n;
        const r=radius*(1+.08*Math.sin(a*2.));
        put(Math.sin(a)*r+bend(y),y,Math.cos(a)*r,-.25-.12*j,y,.7+.27*i,Math.sin(a),.12,Math.cos(a));
        if(i)indices.push(k-n,l-n,l,k-n,l,k);
      }
    }
    // Add a small set of tapered limbs beneath the leaf planes. Close views
    // should show a trunk-to-crown structure instead of a soft green cutout.
    function twig(theta,y,length,radius,lean=0){
      const sx=Math.sin(theta),cz=Math.cos(theta),total=Math.hypot(length,lean)||1;
      const hx=length/total,vy=lean/total;
      const side=[cz,0,-sx],up=[-vy*sx,hx,-vy*cz];
      const base=[bend(y),y,0],tip=[sx*length,y+lean,cz*length];
      const st=pos.length/3,n=3;
      for(let i=0;i<n;i++){
        const a=i*tau/n,ca=Math.cos(a),sa=Math.sin(a);
        const bx=ca*side[0]+sa*up[0],by=ca*side[1]+sa*up[1],bz=ca*side[2]+sa*up[2];
        const tx=tip[0]+bx*radius*.38,ty=tip[1]+by*radius*.38,tz=tip[2]+bz*radius*.38;
        put(base[0]+bx*radius,base[1]+by*radius,base[2]+bz*radius,-.5,i/n,.76,bx,by,bz);
        put(tx,ty,tz,-.5,(i+1)/n,.71,bx,by,bz);
      }
      for(let i=0;i<n;i++){
        const j=(i+1)%n;
        indices.push(st+i*2,st+j*2,st+j*2+1,st+i*2,st+j*2+1,st+i*2+1);
      }
    }
    // Inclined whorls of branches. The crown normals follow an ellipsoid,
    // avoiding a specular seam along each individual spray.
    function branch(theta,y,distance,w,h,angle,level){
      const sx=Math.sin(theta),cz=Math.cos(theta),c=Math.cos(angle),s=Math.sin(angle);
      const st=pos.length/3;
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        const r=distance-v*h*c;
        const x=r*sx+u*w*cz,z=r*cz-u*w*sx;
        const h0=y+v*h*s;
        const tint=clamp(.47+level*.73+v*.093,.35,1.34);
        put(x,h0,z,(u+1)/2,(v+1)/2,tint,x,.096+level*.33+v*.054,z);
      }
      indices.push(st,st+1,st+2,st,st+2,st+3);
    }
    if(far){
      // Two crossed tapers keep the distant crown rooted at any bearing.
      for(const angle of [0,tau/4]){
        const k=pos.length/3;
        for(const side of [-1,1])put(.029*side*Math.sin(angle),-.1,.029*side*Math.cos(angle),-.5,0,.69,1,.1,0);
        put(.017,.593,0,-.5,.5,.81,1,.1,0);
        indices.push(k,k+1,k+2);
      }
      branch(.0,.601,.045,pine?.291:.467,.389,1.32,.59);
      branch(1.55,.619,.037,pine?.267:.413,.392,1.26,.71);
      branch(2.44,.79,-.056,pine?.151:.336,.326,.51,.93);
    }else if(pine){
      // Broken whorls and a narrow leader. A pine exposes some sky between
      // sprays, particularly below the first pair of vigorous limbs.
      for(let k=0;k<6;k++){
        const n=5-Math.floor(k/2),level=k/5;
        for(let j=0;j<n;j++){
          const size=(.185-.103*level)*(.81+.37*seed());
          const a=(j+.34*seed())*tau/n+k*1.176;
          const y=.286+.119*k+.063*seed(),r=(.177-.125*level)*(.7+.6*seed());
          if(j%3===0)twig(a,y-.052,r,.010-.005*level,.062);
          branch(a,y,r,size*.97,size*1.21,.23+.54*level+.37*seed(),.16+.75*level);
        }
      }
      branch(1.73,.935,.012,.067,.124,1.28,1);
      branch(.29,.943,.01,.069,.127,1.21,1);
    }else{
      // Separate sunlit crown lobes, each with a supporting fork, a skirt
      // of leaves and smaller outward-facing terminal shoots.
      for(let i=0;i<8;i++){
        const level=i/7,theta=2.4*i+.44*seed();
        const y=.46+.385*level+.076*seed();
        const reach=(.287-.144*level)*(.74+.53*seed());
        const up=.126+seed()*.13;
        twig(theta,y-up,reach,.015-.008*level,up+.038);
        const d=.129+.056*seed();
        branch(theta,y,reach,d*1.24,d*1.08,.77+.51*seed(),.26+.57*level);
        branch(theta-.43,y+.053,reach*.84,d*1.15,d*1.37,.41+.37*seed(),.36+.56*level);
        branch(theta+.32,y+.122,reach*.88,d,d*1.23,.22+.4*seed(),.47+.51*level);
        branch(theta+.14,y+.038,reach+d*.51,d*.76,d*.81,.82+.76*seed(),.36+.49*level);
      }
      branch(.68,.813,.052,.227,.224,1.14,.89);
      branch(2.34,.864,-.026,.194,.196,.58,1.);
    }
    const g=new T.BufferGeometry();
    for(const [name,a,l] of [['position',pos,3],['color',rgb,3],['normal',normal,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(a,l));
    g.setIndex(indices);g.computeBoundingSphere();
    return g;
  }
  function canopy(map,uniforms,pine){
    const m=new T.MeshLambertMaterial({side:T.DoubleSide,map,vertexColors:true,alphaTest:.53});
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=`uniform vec2 localWind; uniform float clock,mirrorPass,mirrorRange; varying float crownY; varying float style; varying float edge;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          if(mirrorPass>.5&&-(modelViewMatrix*instanceMatrix[3]).z>mirrorRange){
            gl_Position=vec4(2.,2.,2.,1.);return;
          }
          crownY=position.y;
          vec3 base=instanceMatrix[3].xyz;
          edge=0.;
          style=fract(sin(dot(floor(base.xz*.27),vec2(27.43,31.17)))*3991.31);
          float leader=max(0.,position.y);
          float sway=sin(base.x*.067+base.z*.09+clock*1.46);
          transformed.xz+=localWind*(.011+.023*sway)*leader*leader;
          if(uv.x>=0.){
            float flutter=sin(clock*2.17+style*6.28+dot(position.xz,vec2(9.,13.)));
            transformed.xz+=localWind*.026*flutter*uv.y;
          }
        `);
      shader.fragmentShader=`uniform float winter,summer,autumn,mirrorPass,mirrorHeight,night;
        uniform vec3 sunlight,waterSun;
        uniform vec4 center;
        uniform float clock;
        uniform vec4 localAir;
        uniform sampler2D grain;
        ${HanArt.cloudLight}
        varying float crownY, style, edge;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 leaf=texture2D(map,vMapUv);
        if(vMapUv.x<0.){
          vec2 bark=vMapUv*vec2(.46,.083)+style;
          vec2 ridges=texture2D(grain,bark).rg;
          float grainLight=.62+.41*ridges.r+.28*ridges.g;
          diffuseColor=vec4(mix(vec3(.078,.05,.026),vec3(.152,.111,.079),style)*grainLight,1.);
        }else{
          float lum=dot(leaf.rgb,vec3(.24,.66,.1));
           vec3 tree=mix(leaf.rgb,leaf.rgb*vec3(.58,.65,.6),1.-smoothstep(.42,.92,leaf.a))*${pine?'vec3(.64,.89,1.08)':'vec3(.71,.84,1.1)'};
           float leafCell=fract(sin(dot(floor(vMapUv*vec2(13.,17.)),vec2(12.9898,78.233))+style*19.17)*43758.5453);
           tree*=.87+.22*leafCell+.045*sin(vMapUv.y*31.7+style*6.4);
           tree+=vec3(.018,.031,.008)*(leafCell-.35)*smoothstep(.08,.9,leaf.a);
          if(${pine?'false':'true'}){
            tree*=mix(vec3(.87,.95,1.22),vec3(1.16,1.04,.83),style);
            if(style<.019 && winter+autumn+summer<.1)tree=mix(tree,vec3(1.77,1.,.96)*lum,smoothstep(.093,.19,lum));
            tree=mix(tree,tree*vec3(.7,.84,.78),summer);
            tree=mix(tree,lum*mix(vec3(1.87,.34,.067),vec3(2.09,1.29,.201),style),autumn*(.52+.44*style));
          }
          float frost=smoothstep(.31,.93,crownY+.24*lum+leafCell*.13);
          tree=mix(tree,vec3(.81,.899,.967)*(.246+lum),winter*frost);
          tree=mix(tree,vec3(dot(tree,vec3(.26,.52,.22))),.14);
          diffuseColor*=vec4(tree,leaf.a);
        }
        `).replace('#include <color_fragment>',`
          #include <color_fragment>
          // Snow reflects the sky even on trees with warm instance colours.
          if(winter>.0&&vMapUv.x>=0.){
            float luma=dot(diffuseColor.rgb,vec3(.23,.67,.1));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.934,1.,1.02)*luma,winter*.79);
          }
        `).replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          if(vMapUv.x>=0.)normal=normalize(vNormal);
        `).replace('#include <opaque_fragment>',`
          if(vMapUv.x>=0.){
            // Translucency is strongest at the fine outer crown. Suppress
            // the diffuse lift at night so foliage does not self-illuminate.
            vec3 L=mat3(viewMatrix)*sunlight;
            float back=max(0.,dot(-normalize(vViewPosition),L));
            float edgeGlow=.23+.77*smoothstep(.23,.93,crownY);
            float phase=pow(back,5.)+.48*pow(back,16.);
            float thin=(1.-.65*localAir.x)*(1.-.84*winter)*(1.-.93*night);
            float transmit=(.084+.75*phase)*edgeGlow*thin;
            outgoingLight+=diffuseColor.rgb*(.073*(1.-night*.89)+waterSun*vec3(1.28,1.27,.64)*transmit);
          }
          vec3 toEye=vViewPosition*mat3(viewMatrix);
          outgoingLight*=cloudLight(cameraPosition.xz-toEye.xz,localAir,center.z,night,clock);
          #include <opaque_fragment>
        `).replace('#include <fog_fragment>',`
          #include <fog_fragment>
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,edge);
          if(mirrorPass>.5){
            float rise=-dot(viewMatrix[1].xyz,vViewPosition);
            gl_FragColor.a=clamp(1.-mirrorHeight/max(.00001,rise),0.,1.);
          }
        `);
    };
    m.customProgramCacheKey=()=>pine?'needles':'canopy';
    return m;
  }

  function install(ctx){
    const {tex,uniforms}=ctx;
    const types=[treeShape(false),treeShape(true),treeShape(false,true),treeShape(true,true)];
    const mats=[canopy(tex.twig,uniforms,false),canopy(tex.pine,uniforms,true)];
    const matrix=new T.Matrix4(),q=new T.Quaternion(),v=new T.Vector3(),s=new T.Vector3(),axis=new T.Vector3(0,1,0),col=new T.Color();
    function plant(group,items,seed,{shadow=true,far=false,rural=false}={}){
      const rand=random(seed),groves=[];
      for(const kind of [0,1]){
        const trees=items.filter(a=>+!!a.pine===kind);
        if(!trees.length)continue;
        // The largest cities have tens of thousands of trees in one mesh.
        // Give the main and reflected cameras separate frustum culling for
        // those groves. Fill in survey order to preserve all seeded details.
        const tile=rural?612:!far&&trees.length>6400?(trees.length>20000?768:1296):0;
        const key=o=>tile?Math.floor(o.x/tile)+Math.floor(o.z/tile)*65536:0;
        const groups=new Map();
        if(!tile)groups.set(0,{size:trees.length});
        else for(const tree of trees){
          const id=key(tree);
          if(!groups.has(id))groups.set(id,{size:0});
          groups.get(id).size++;
        }
        for(const batch of groups.values()){
          batch.mesh=new T.InstancedMesh(types[kind+(far?2:0)],mats[kind],batch.size);
          batch.mesh.count=0;
        }
        for(const o of trees){
          const mesh=groups.get(key(o)).mesh,i=mesh.count++;
          const bush=o.understory&&!kind;
          const width=o.h*(bush?1.15+rand()*.69:kind?.64+rand()*.47:.77+rand()*.6);
          matrix.compose(v.set(o.x,o.y-(bush?o.h*.34:0),o.z),q.setFromAxisAngle(axis,rand()*Math.PI*2),s.set(width,bush?o.h*1.26:o.h,width*(.72+rand()*.48)));
          // Lean the entire trunk, including its cast shadow.
          matrix.elements[4]=o.h*.13*(rand()-.5);
          matrix.elements[6]=o.h*.13*(rand()-.5);
          mesh.setMatrixAt(i,matrix);col.setRGB(.79+.43*rand(),.93+rand()*.15,.84+rand()*.29);
          if(o.arid){col.r*=1+o.arid*.51;col.g*=1-o.arid*.14;col.b*=1-o.arid*.13}
          mesh.setColorAt(i,col.multiplyScalar(o.light??(.72+rand()*.57)));
        }
        for(const {mesh} of groups.values()){
          mesh.computeBoundingSphere();mesh.castShadow=shadow;mesh.receiveShadow=true;
          mesh.userData.shared=true;group.add(mesh);
          if(tile)groves.push({mesh,kind});
        }
      }
      if(!groves.length)return;
      return (x,z)=>{
        // Do not submit a whole city to a reflection that only spans one
        // courtyard. Keep the near crowns, use the existing simpler model
        // behind them, and skip only tiles completely lost in distance fog.
        const farLimit=ctx.distance+ctx.scene.fog.far*1.5;
        const close=rural?clamp(ctx.view.width*.89,.213,.56):.73;
        for(const {mesh,kind} of groves){
          const {center,radius}=mesh.boundingSphere;
          const distance=Math.hypot(x-center.x*.001,z-center.z*.001)-radius*.001;
          mesh.visible=distance<farLimit;
          // Hysteresis prevents a distant stand from oscillating between
          // meshes at a turn in the track.
          const margin=mesh.geometry===types[kind]?.045:0;
          mesh.geometry=types[kind+(distance>close+margin?2:0)];
        }
      };
    }
    return {plant};
  }
  root.HanForests={install};

})(window,THREE);
