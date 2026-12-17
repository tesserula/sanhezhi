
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
      shader.vertexShader=`uniform float clock; varying float crownY; varying float style; varying float edge;
          `+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          crownY=position.y;
          vec3 base=instanceMatrix[3].xyz;
          edge=0.;
          style=fract(sin(dot(floor(base.xz*.27),vec2(27.43,31.17)))*3991.31);
          transformed.x+=sin(base.x*.067+base.z*.09+clock*1.46)*.008*pow(max(0.,position.y),2.);
        `);
      shader.fragmentShader=`uniform float winter,summer,autumn;
        varying float crownY, style, edge;
        `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 leaf=texture2D(map,vMapUv);
        if(vMapUv.x<0.){
          diffuseColor=vec4(.115,.055,.023,1.);
        }else{
          float lum=dot(leaf.rgb,vec3(.24,.66,.1));
          vec3 tree=mix(leaf.rgb,leaf.rgb*vec3(.58,.65,.6),1.-smoothstep(.42,.92,leaf.a))*${pine?'vec3(.64,.89,1.08)':'vec3(.71,.84,1.1)'};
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
      const rand=random(seed);
      for(const kind of [0,1]){
        const trees=items.filter(a=>+!!a.pine===kind);
        if(!trees.length)continue;
        const mesh=new T.InstancedMesh(types[kind+(far?2:0)],mats[kind],trees.length);
        for(let i=0;i<trees.length;i++){
          const o=trees[i],width=o.h*(.68+rand()*.5);
          matrix.compose(v.set(o.x,o.y,o.z),q.setFromAxisAngle(axis,rand()*Math.PI*2),s.set(width,o.h,width*(.8+rand()*.34)));
          mesh.setMatrixAt(i,matrix);col.setRGB(.79+.43*rand(),.93+rand()*.15,.84+rand()*.29);
          mesh.setColorAt(i,col.multiplyScalar(o.light??(.72+rand()*.57)));
        }
        mesh.computeBoundingSphere();mesh.castShadow=shadow;mesh.receiveShadow=true;
        mesh.userData.shared=true;group.add(mesh);
      }
    }
    return {plant};
  }
  root.HanForests={install};

})(window,THREE);
