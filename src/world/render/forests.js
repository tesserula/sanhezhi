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
    if(!far)for(let i=0;i<5;i++){
      const l=i*tau/5,r=(i+1)*tau/5,st=pos.length/3;
      for(const [angle,y,radius] of [[l,-.17,.037],[r,-.17,.037],[r,.84,.009],[l,.84,.009]]){
        put(Math.sin(angle)*radius,y,Math.cos(angle)*radius,-.5,.5,1,Math.sin(angle),.12,Math.cos(angle));
      }
      indices.push(st,st+1,st+2,st,st+2,st+3);
    }
    // Add a small set of tapered limbs beneath the leaf planes. Close views
    // should show a trunk-to-crown structure instead of a soft green cutout.
    function twig(theta,y,length,radius,lean=0){
      const sx=Math.sin(theta),cz=Math.cos(theta),total=Math.hypot(length,lean)||1;
      const hx=length/total,vy=lean/total;
      const side=[cz,0,-sx],up=[-vy*sx,hx,-vy*cz];
      const base=[sx*.018,y,cz*.018],tip=[sx*length,y+lean,cz*length];
      const st=pos.length/3,n=5;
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
    if(!far){
      const limbs=pine?5:6;
      for(let i=0;i<limbs;i++){
        const theta=i*tau/limbs+(pine?.18:.07),level=pine?i/limbs:.22+i*.085;
        twig(theta,.22+level*.61,.13+(pine?.055:.11)*(1-level),.014-(pine?.004:.005)*level,
          (pine?.035:.075)*Math.sin(theta*1.7));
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
        const tint=clamp(.56+level*.63+v*.07,.4,1.35);
        put(x,h0,z,(u+1)/2,(v+1)/2,tint,x*.96,.15+level*.42,z*.96);
      }
      indices.push(st,st+1,st+2,st,st+2,st+3);
    }
    if(far){
      branch(.0,.49,.055,pine?.351:.52,.53,1.30,.7);
      branch(1.55,.52,.027,pine?.336:.51,.54,1.28,.78);
      branch(2.44,.76,-.09,.35,.41,.46,1.);
    }else if(pine){
      for(let k=0;k<5;k++){
        const n=k<2?5:k<4?4:3;
        for(let j=0;j<n;j++){
          const size=.26-k*.029,theta=(j+seed()*.2)*tau/n+k*1.16;
          branch(theta,.34+.142*k+seed()*.018,.127-.017*k,size*.83,size,.49+k*.135+seed()*.25,k/5+.1);
        }
      }
      branch(1.73,.921,.023,.067,.134,1.29,1);
      branch(.29,.932,.02,.069,.135,1.23,1);
    }else{
      for(let k=0;k<3;k++){
        const n=6-k;
        for(let j=0;j<n;j++){
          const angle=(j+seed()*.15)*tau/n+k*.85;
          branch(angle,.45+k*.147+.05*seed(),.246-.064*k,.242+seed()*.036,.28+.04*seed(),1.18-k*.32+seed()*.15,.27+.26*k);
        }
      }
      branch(.4,.90,-.05,.26,.29,.36,1);
      branch(2.76,.902,.066,.225,.31,.28,.96);
      // Short inner sprays overlap the outer crown and break up large gaps
      // between the broadleaf tiers at inspection scale.
      for(let k=0;k<2;k++)for(let j=0;j<5-k;j++){
        const angle=(j+seed()*.2)*tau/(5-k)+k*.47;
        branch(angle,.54+k*.16,.135-k*.018,.18-k*.018,.22-k*.015,.92+k*.11,.42+k*.18);
      }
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
      shader.vertexShader=`uniform float clock,mirrorPass,mirrorRange; varying float crownY; varying float style; varying float edge;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          if(mirrorPass>.5&&-(modelViewMatrix*instanceMatrix[3]).z>mirrorRange){
            gl_Position=vec4(2.,2.,2.,1.);return;
          }
          crownY=position.y;
          vec3 base=instanceMatrix[3].xyz;
          edge=0.;
          style=fract(sin(dot(floor(base.xz*.27),vec2(27.43,31.17)))*3991.31);
          transformed.x+=sin(base.x*.067+base.z*.09+clock*1.46)*.008*pow(max(0.,position.y),2.);
        `);
      shader.fragmentShader=`uniform float winter,summer,autumn,mirrorPass,mirrorHeight;
        varying float crownY, style, edge;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 leaf=texture2D(map,vMapUv);
        if(vMapUv.x<0.){
          diffuseColor=vec4(.115,.055,.023,1.);
        }else{
          float lum=dot(leaf.rgb,vec3(.24,.66,.1));
           vec3 tree=mix(leaf.rgb,leaf.rgb*vec3(.58,.65,.6),1.-smoothstep(.42,.92,leaf.a))*${pine?'vec3(.64,.89,1.08)':'vec3(.71,.84,1.1)'};
           float leafCell=fract(sin(dot(floor(vMapUv*vec2(13.,17.)),vec2(12.9898,78.233))+style*19.17)*43758.5453);
           tree*=.87+.22*leafCell+.045*sin(vMapUv.y*31.7+style*6.4);
           tree+=vec3(.018,.031,.008)*(leafCell-.35)*smoothstep(.08,.9,leaf.a);
          if(${pine?'false':'true'}){
            if(style<.047 && winter+autumn+summer<.1)tree=mix(tree,vec3(2.08,.92,1.10)*lum,smoothstep(.065,.15,lum));
            tree=mix(tree,tree*vec3(.7,.84,.78),summer);
            tree=mix(tree,lum*mix(vec3(2.18,.39,.09),vec3(2.51,1.29,.16),style),autumn*.95);
          }
          tree=mix(tree,vec3(1.37,1.45,1.49)*(.19+lum),winter*smoothstep(.14,.83,crownY+lum*.65));
          tree=mix(tree,vec3(dot(tree,vec3(.26,.52,.22))),.14);
          diffuseColor*=vec4(tree,leaf.a);
        }
        `).replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          if(vMapUv.x>=0.)normal=normalize(vNormal);
        `).replace('#include <opaque_fragment>',`
          if(vMapUv.x>=0.)outgoingLight+=diffuseColor.rgb*.12;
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
    function plant(group,items,seed,shadow=true,far=false){
      const rand=random(seed),groves=[];
      for(const kind of [0,1]){
        const trees=items.filter(a=>+!!a.pine===kind);
        if(!trees.length)continue;
        // The largest cities have tens of thousands of trees in one mesh.
        // Give the main and reflected cameras separate frustum culling for
        // those groves. Fill in survey order to preserve all seeded details.
        const tile=!far&&trees.length>6400?(trees.length>20000?768:1296):0;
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
          const width=o.h*(.68+rand()*.5);
          matrix.compose(v.set(o.x,o.y,o.z),q.setFromAxisAngle(axis,rand()*Math.PI*2),s.set(width,o.h,width*(.8+rand()*.34)));
          mesh.setMatrixAt(i,matrix);col.setRGB(.79+.43*rand(),.93+rand()*.15,.84+rand()*.29);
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
        for(const {mesh,kind} of groves){
          const {center,radius}=mesh.boundingSphere;
          const distance=Math.hypot(x-center.x*.001,z-center.z*.001)-radius*.001;
          mesh.visible=distance<farLimit;
          mesh.geometry=types[kind+(distance>.73?2:0)];
        }
      };
    }
    return {plant};
  }
  root.HanForests={install};

})(window,THREE);
