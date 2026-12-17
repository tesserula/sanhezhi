
/* Small, batched construction primitives for the landscape. Quads that
 * belong to the same wall, grove or city share one draw call. */
(function(root,T){
  'use strict';
  const {random,clamp}=HanWorld;
  const colors=new Map();
  function paint(hex){
    if(typeof hex==='object')return hex;
    if(!colors.has(hex))colors.set(hex,new T.Color(hex));
    return colors.get(hex);
  }
  function tone(hex,f){return paint(hex).clone().multiplyScalar(f)}
  function gradient(a,b,t){return paint(a).clone().lerp(paint(b),t)}
  const d3=(a,b)=>Math.sqrt((b[0]-a[0])**2+(b[1]-a[1])**2+(b[2]-a[2])**2);
  // Building a capital produces millions of numbers in one frame. Store
  // vertices as floats from the start instead of growing arrays of doubles.
  // All writes are triples. The temporary pages are released at upload.
  class Triples{
    constructor(Type=Float32Array){
      this.Type=Type;
      this.length=0;
      this.pages=[];
      this.cursor=0;
      this.block=new Type(768);
    }
    push(x,y,z){
      if(this.cursor===this.block.length){
        this.pages.push(this.block);
        this.block=new this.Type(Math.min(49152,this.block.length*4));
        this.cursor=0;
      }
      const i=this.cursor,p=this.block;
      p[i]=x;p[i+1]=y;p[i+2]=z;this.cursor+=3;this.length+=3;
    }
    finish(size,Type=this.Type){
      let result;
      if(!this.pages.length&&Type===this.Type&&this.cursor>=this.block.length*.61){
        result=this.block.subarray(0,this.cursor);
      }else{
        result=new Type(this.length);
        let offset=0;
        for(const a of this.pages){result.set(a,offset);offset+=a.length}
        result.set(this.block.subarray(0,this.cursor),offset);
      }
      this.pages=[];this.block=null;
      return new T.BufferAttribute(result,size);
    }
  }
  class Batch{
    constructor(){
      this.xyz=new Triples();this.rgb=new Triples();this.uv=new Triples();this.indices=new Triples(Uint32Array);
      this.place(0,0,0,0);
    }
    place(x,y,z,yaw=0,scale=1){
      this.x=x;this.y=y;this.z=z;this.k=scale;this.a=Math.cos(yaw)*scale;this.b=Math.sin(yaw)*scale;
      return this;
    }
    transform(x,y,z){return [this.x+x*this.a+z*this.b,this.y+y*this.k,this.z+z*this.a-x*this.b]}
    vertex(p,c,u,v,mat){
      const x=p[0],z=p[2],col=paint(c);
      this.xyz.push(this.x+x*this.a+z*this.b,this.y+p[1]*this.k,this.z+z*this.a-x*this.b);
      this.rgb.push(col.r,col.g,col.b);this.uv.push(u,v,mat);
    }
    quad(a,b,c,d,tint,mat=0,width=0,height=0,offset=0,top=null,row=0){
      const start=this.xyz.length/3;
      if(mat){width=width||d3(a,b);height=height||d3(a,d)}
      this.vertex(a,tint,offset,row,mat);this.vertex(b,tint,offset+width,row,mat);
      this.vertex(c,top??tint,offset+width,height+row,mat);this.vertex(d,top??tint,offset,height+row,mat);
      this.indices.push(start,start+1,start+2);
      this.indices.push(start,start+2,start+3);
    }
    tri(a,b,c,col,mat=0){
      const i=this.xyz.length/3;
      this.vertex(a,col,0,0,mat);this.vertex(b,col,d3(a,b),0,mat);this.vertex(c,col,d3(a,b)*.5,d3(a,c),mat);
      this.indices.push(i,i+1,i+2);
    }
    // Boxes are specified by the centre of the footprint and ground level.
    box(x,y,z,w,h,d,col,mat=0,taper=1,bottom=false){
      if(this.ground&&this.y+y*this.k<1.28&&h*this.k>.73){
        const [u,,v]=this.transform(x,y,z);
        this.ground.rect(u,v,w*this.k,d*this.k,this.a/this.k,this.b/this.k,Math.min(1,h*.217+.28));
      }
      const x1=x-w/2,x2=x+w/2,z1=z-d/2,z2=z+d/2;
      const a=[x1,y,z2],b=[x2,y,z2],c=[x2,y,z1],e=[x1,y,z1],y2=y+h;
      const u=taper*w/2,v=taper*d/2;
      const A=[x-u,y2,z+v],B=[x+u,y2,z+v],C=[x+u,y2,z-v],E=[x-u,y2,z-v];
      this.quad(a,b,B,A,col,mat,w,h);this.quad(b,c,C,B,col,mat,d,h,w);
      this.quad(c,e,E,C,col,mat,w,h);this.quad(e,a,A,E,col,mat,d,h,w);
      this.quad(A,B,C,E,col,mat,w,d);
      if(bottom)this.quad(a,e,c,b,col,mat,w,d);
    }
    post(x,y,z,r,h,col,segments=7,rt=r,mat=0){
      const n=segments,step=2*Math.PI/n;
      for(let i=0;i<n;i++){
        const u=Math.sin(i*step),v=Math.cos(i*step),a=Math.sin((i+1)*step),b=Math.cos((i+1)*step);
        const P=[x+r*u,y,z+r*v],Q=[x+r*a,y,z+r*b],A=[x+rt*u,y+h,z+rt*v],B=[x+rt*a,y+h,z+rt*b];
        if(rt>0){this.quad(P,Q,B,A,col,mat);this.tri(A,B,[x,y+h,z],col)}
        else this.tri(P,Q,A,col,mat);
      }
    }
    beam(a,b,r,col,mat=0,rt=r){
      const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      const m=new T.Vector3(Math.abs(v.y)>.96?1:0,Math.abs(v.y)>.96?0:1,0).cross(v).normalize();
      const n=new T.Vector3().crossVectors(v,m);
      const ring=(p,t)=>[[1,1],[-1,1],[-1,-1],[1,-1]].map(([u,w])=>[p[0]+t*(u*m.x+w*n.x),p[1]+t*(u*m.y+w*n.y),p[2]+t*(u*m.z+w*n.z)]);
      const aa=ring(a,r),bb=ring(b,rt);
      for(let i=0;i<4;i++){const j=(i+1)%4;this.quad(aa[i],aa[j],bb[j],bb[i],col,mat)}
      this.quad(...bb,col);this.quad(...aa.reverse(),col);
    }
    geometry(){
      const g=new T.BufferGeometry();
      g.setIndex(this.indices.finish(1,this.xyz.length/3<65535?Uint16Array:Uint32Array));
      g.setAttribute('position',this.xyz.finish(3));
      g.setAttribute('color',this.rgb.finish(3));
      g.setAttribute('surface',this.uv.finish(3));
      g.computeVertexNormals();g.computeBoundingSphere();
      return g;
    }
    mesh(parent,material,shadow=true,receive=true){
      const mesh=new T.Mesh(this.geometry(),material);
      mesh.castShadow=shadow;mesh.receiveShadow=receive;parent.add(mesh);return mesh;
    }
  }
  function painted(size,draw,srgb=true){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    draw(canvas.getContext('2d'),size);
    const tex=new T.CanvasTexture(canvas);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4;
    if(srgb)tex.colorSpace=T.SRGBColorSpace;
    return tex;
  }
  function makeNoise(){
    const rand=random(92184);
    const data=new Uint8Array(256*256*4);
    for(let i=0;i<data.length;i++)data[i]=rand()*256;
    const tex=new T.DataTexture(data,256,256,T.RGBAFormat);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
    return tex;
  }
  function crafts(textures,uniforms){
    uniforms.contact={value:null};
    uniforms.contactCenter={value:new T.Vector4()};
    uniforms.contactScale={value:new T.Vector4()};
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{blocks:{value:textures.stone},tiles:{value:textures.roof},grain:{value:textures.grain},
        loam:{value:textures.aerial_ground_rock},oak:{value:textures.rough_wood},winter:uniforms.winter,lamps:uniforms.lamps,clock:uniforms.clock});
      shader.uniforms.rockFace={value:textures.rock_06};
      for(const k of ['mirrorView','mirrorImage','mirrorAmount','mirrorPass','contact','contactCenter','contactScale'])shader.uniforms[k]=uniforms[k];
      shader.vertexShader='attribute vec3 surface; varying vec3 skin; varying float topLight; varying vec3 spot; uniform mat4 mirrorView; varying vec4 reflected; varying vec3 footprint; uniform vec4 contactCenter,contactScale;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        skin=surface;
        spot=position;
        vec4 pointInTown=vec4(position,1.);
        #ifdef USE_INSTANCING
          spot.xz+=instanceMatrix[3].xz;
          pointInTown=instanceMatrix*pointInTown;
        #endif
        pointInTown=modelMatrix*pointInTown;
        vec2 offsetInTown=pointInTown.xz-contactCenter.xy;
        vec2 axisInTown=contactCenter.zw;
        footprint=vec3(vec2(dot(offsetInTown,axisInTown*vec2(1.,-1.)),dot(offsetInTown,axisInTown.yx))*contactScale.xy+.5,
          (pointInTown.y-contactScale.z)*1000.);
        topLight=normal.y;
        reflected=mirrorView*pointInTown;
      `);
      shader.fragmentShader=`varying vec3 skin,spot;
        varying float topLight;
        uniform sampler2D blocks, tiles, grain, loam, oak, rockFace;
        uniform sampler2D contact;
        uniform vec4 contactScale;
        varying vec3 footprint;
        uniform float winter,lamps,clock,mirrorAmount,mirrorPass;
        uniform sampler2D mirrorImage;
        varying vec4 reflected;
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 face=skin.xy;
        vec2 ageUV=(spot.xz+spot.y*vec2(.197,.241));
        vec4 dirt=texture2D(grain,ageUV*.0037);
        vec4 stain=texture2D(grain,vec2(spot.x-spot.z*.837,spot.y*.165)*.0087);
        float dry=smoothstep(2.42,5.,spot.y+.86*dirt.r-.77*stain.r);
        float dust=.84+.21*dirt.g+.076*stain.b;
        if(skin.z>0.5 && skin.z<1.5) {
          vec3 brick=texture2D(blocks, face*.106).rgb;
          vec3 luma=vec3(dot(brick,vec3(.22,.65,.13)));
          diffuseColor.rgb *= mix(luma,brick,.29)*3.28;
          float standing=1.-smoothstep(.62,.97,abs(topLight));
          float shade=((1.-dry)*.8+.33*stain.b+.18*dirt.b)*standing;
          diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.61,.53),min(1.,shade));
          float moss=smoothstep(.61,.96,.5*dirt.g+.31*stain.r+.27*(1.-dry));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.36,.56,.41),moss*standing);
        }else if(skin.z>1.5 && skin.z<2.5){
          vec3 tile=texture2D(tiles,face*vec2(.173,.21)).rgb;
          diffuseColor.rgb *= mix(tile,vec3(dot(tile,vec3(.22,.65,.13))),.29)*11.37;
          diffuseColor.rgb *= .78+.22*dirt.r+.14*stain.g;
          diffuseColor.rgb += vec3(.032,.037,.015)*smoothstep(.63,.91,.51*dirt.g+.49*stain.b);
          diffuseColor.rgb += vec3(.58,.61,.65)*winter*(.65+.35*texture2D(grain,face*.043).x);
        }else if(skin.z>2.5 && skin.z<3.5){
          diffuseColor.rgb *= .79+texture2D(grain,face*vec2(.073,.005)).r*.46;
          vec3 wood=texture2D(oak,face*vec2(.57,.13)).rgb;
          diffuseColor.rgb*=.46+3.5*dot(wood,vec3(.26,.62,.12));
        }else if(skin.z>3.5 && skin.z<4.5){
          vec3 patina=texture2D(loam,ageUV*.078+spot.y*vec2(0.,.079)).rgb;
          float age=dot(patina,vec3(.26,.62,.12));
          diffuseColor.rgb *= (.64+.29*texture2D(grain,face*.07).g+.11*stain.r+.89*age)*mix(.67,1.,dry);
          diffuseColor.rgb *= .83+.15*smoothstep(.17,1.28,face.y)+dirt.r*.052;
          diffuseColor.rgb*=mix(vec3(.62,.67,.51),vec3(1.),smoothstep(.044,1.07,spot.y-1.31*stain.b+.46*dirt.r));
        }else if(skin.z>8.5&&skin.z<9.5){
          float strata=spot.y*6.3+.34*stain.g+.25*dirt.r;
          vec3 clay=texture2D(blocks,face*.051+.13*stain.rg).rgb;
          float marks=texture2D(grain,vec2(face.x*.48,floor(strata))*.003906).r;
          float lifts=1.-smoothstep(.013,.11,abs(fract(strata)-.5));
          float damage=texture2D(grain,face*vec2(.035,.015)).a;
          float weather=.71+.16*marks+.20*stain.r+.145*damage+.10*dirt.r;
          weather-=lifts*.12*(1.-smoothstep(.43,1.,fwidth(strata)));
          float baseMoss=smoothstep(.36,.89,.52*stain.r+.30*dirt.r+.23*damage);
          diffuseColor.rgb*=weather*(.73+dot(clay,vec3(.24,.64,.12))*.85);
          float coarse=dot(texture2D(loam,spot.xy*.039+spot.z*vec2(.039,.003)).rgb,vec3(.26,.62,.12));
          diffuseColor.rgb*=max(.38,.58+2.81*coarse);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.44,.32),baseMoss*(1.-dry));
        }else if(skin.z>15.5&&skin.z<16.5){
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.536,.302,.152),.85);
        }else if(skin.z>14.5&&skin.z<15.5){
          vec2 fractures=vec2(spot.z+spot.x*.579,spot.y-spot.z*.36)+.43*dirt.rg;
          vec3 breccia=texture2D(rockFace,fractures/vec2(17.1,11.7)).rgb;
          vec3 blocks=texture2D(loam,fractures*.221+stain.xy*.103).rgb;
          vec3 stratum=mix(breccia*3.21,blocks*2.47,.264);
          stratum=mix(vec3(dot(stratum,vec3(.22,.65,.13))),stratum,.164);
          diffuseColor.rgb*=stratum*vec3(1.35,1.31,1.237)*(.68+dirt.r*.213+.314*stain.g);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.69,.26),smoothstep(.55,.83,stain.r*.68+dirt.y*.32));
        }else if(skin.z>13.5&&skin.z<14.5){
          float gravel=dot(texture2D(loam,spot.xz*.126).rgb,vec3(.26,.62,.12));
          float d=abs(face.x-.5+.034*(dirt.g-.5)+.011*(stain.r-.5));
          float rut=(1.-smoothstep(.003,.027,abs(d-.122)))*(1.-smoothstep(.01,.11,fwidth(d)));
          float edge=smoothstep(.37,.51,d+.057*(dirt.r-.5));
          diffuseColor.rgb*=(.27+.21*stain.r+.24*dirt.g+3.62*gravel)*(1.-.33*rut-.21*edge);
        }else if(skin.z>12.5&&skin.z<13.5){
          float thatch=texture2D(oak,face*vec2(.55,.054)).g;
          float straw=texture2D(grain,face*vec2(.096,.0067)).a;
          float bundles=1.-smoothstep(.015,.09,abs(fract(face.y*1.6+.061*dirt.r)-.06));
          diffuseColor.rgb*=.31+.62*straw+2.6*thatch+.19*dirt.g-.19*bundles;
          diffuseColor.rgb+=vec3(.52,.55,.61)*winter;
        }else if((skin.z>9.5&&skin.z<10.5)||(skin.z>11.5&&skin.z<12.5)){
          vec2 earth=spot.xz*.048;
          float wear=texture2D(grain,earth*.0083).r;
          float wet=texture2D(grain,earth*.067).g;
          float sand=texture2D(grain,earth*.68).r;
          diffuseColor.rgb*=.55+.24*wear+.31*wet+.25*sand+.13*dirt.g;
          float coarse=dot(texture2D(loam,spot.xz*.061+stain.rb*.038).rgb,vec3(.26,.62,.12));
          float rough=dot(texture2D(loam,spot.xz*.22+vec2(.156,.096)).rgb,vec3(.26,.62,.12));
          diffuseColor.rgb*=.34+2.85*coarse+1.25*rough;
          diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.63,.46),smoothstep(.57,.95,.6*wet+.4*stain.r));
          if(skin.z>11.5){
            float border=smoothstep(.26,.53,max(abs(face.x-.5),abs(face.y-.5))+.19*stain.b+.083*wet-.11);
            float trail=(1.-smoothstep(.011,.088,abs(face.x-.5+stain.g*.047-.023)))*smoothstep(.29,.48,face.y);
            float yard=smoothstep(.18,.91,border*.76+dirt.g*.27+.49*wet-.15);
            diffuseColor.rgb*=mix(vec3(1.11,1.06,.97),vec3(.56,.79,.49),yard*(1.-trail));
            diffuseColor.rgb*=1.-.18*border+.19*trail;
          }
        }else if(skin.z>10.5&&skin.z<11.5){
          if(mirrorPass>.5)discard;
          vec2 wave=spot.xz*vec2(.008,.033);
          vec2 flow=vec2(.0009,-.0038)*clock;
          float rip=.55*texture2D(grain,wave+flow).r+.45*texture2D(grain,wave*.56-flow.yx).g;
          diffuseColor.rgb*=.84+.22*stain.r+.47*rip;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.29,.38,.39),winter*.58);
        }else if(skin.z>5.5&&skin.z<6.5){
          vec2 p=spot.xz*vec2(1.4,2.61);
          p.x+=.5*mod(floor(p.y),2.);
          float gap=smoothstep(.411,.5,max(abs(fract(p.x)-.5),abs(fract(p.y)-.5)));
          diffuseColor.rgb*=.78+.39*texture2D(grain,floor(p)/256.).g-gap*.33;
        }else if(skin.z>4.5&&skin.z<5.5){
          vec2 grid=abs(fract(face*vec2(3.,2.1))-.5);
          diffuseColor.rgb *= .45+.8*smoothstep(.36,.46,max(grid.x,grid.y));
        }
        diffuseColor.rgb*=dust;
        if(contactScale.w>0.&&footprint.z<7.7&&max(abs(footprint.x-.5),abs(footprint.y-.5))<.499){
          float base=textureLod(contact,footprint.xy,contactScale.w).r;
          float canopy=textureLod(contact,footprint.xy,contactScale.w+2.26).r;
          float shadow=(.46*base+.39*canopy)*(1.-smoothstep(.16,7.7,footprint.z));
          diffuseColor.rgb*=1.-shadow*vec3(.97,.94,.88);
        }
        diffuseColor.rgb+=max(topLight,0.)*winter*.07;
      `).replace('#include <opaque_fragment>',`
        if(skin.z>10.5&&skin.z<11.5){
          float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
          float light=texture2D(grain,spot.xz*vec2(.004,.018)+vec2(.001,.0037)*clock).r;
          vec3 reflection=mix(vec3(.29,.42,.52),vec3(.14,.095,.063),lamps);
          outgoingLight=mix(outgoingLight,reflection,(.13+fresnel*.62)*(.54+.71*light));
          if(mirrorPass<.5&&mirrorAmount>.001&&reflected.w>0.){
            vec2 uv=reflected.xy/reflected.w*.5+.5;
            vec2 ripples=texture2D(grain,spot.xz*vec2(.006,.026)-vec2(.0012,.0048)*clock).rg-.5;
            uv+=ripples*.009;
            float edge=max(abs(uv.x-.5),abs(uv.y-.5));
            vec3 photo=texture2D(mirrorImage,clamp(uv,.001,.999)).rgb;
            outgoingLight=mix(outgoingLight,photo,(.36+fresnel*.45)*(1.-smoothstep(.42,.5,edge))*mirrorAmount);
          }
        }
        if(skin.z>7.5&&skin.z<8.5)outgoingLight+=vec3(1.05,.217,.035)*lamps;
        if(skin.z>4.5&&skin.z<5.5){
          vec2 cuts=abs(fract(skin.xy*vec2(3.,2.1))-.5);
          float glow=1.-smoothstep(.26,.48,max(cuts.x,cuts.y));
          outgoingLight+=vec3(.96,.406,.076)*glow*lamps;
        }
        #include <opaque_fragment>
      `);
    };
    return mat;
  }
  function assets(renderer){
    const tex={grain:makeNoise()},loader=new T.TextureLoader();
    const promises=['meadow','stone','cliff','twig','pine','roof','cumulus','horizon','rock_06','grass_path_2','aerial_ground_rock','rough_wood'].map(key=>new Promise((resolve,reject)=>{
      const url=root.HanAssets?.[key]||'assets/'+key+'.webp';
      const t=loader.load(url,resolve,undefined,()=>reject(new Error('无法载入材质 '+key)));
      t.colorSpace=T.SRGBColorSpace;
      t.wrapS=t.wrapT=key.includes('_')||['stone','cumulus','horizon'].includes(key)?T.RepeatWrapping:T.MirroredRepeatWrapping;
      t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      tex[key]=t;
    }));
    for(const key of ['slope','biome'])promises.push(new Promise((resolve,reject)=>{
      tex[key]=loader.load(root.HanAssets?.[key]||'data/'+key+'.webp',resolve,undefined,()=>reject(Error('地貌网格载入失败 '+key)));
      tex[key].flipY=false;tex[key].anisotropy=4;
    }));
    return {tex,ready:Promise.all(promises)};
  }
  root.HanArt={Batch,paint,tone,gradient,painted,assets,crafts};
})(window,THREE);

