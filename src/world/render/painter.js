// SPDX-License-Identifier: MPL-2.0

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
      // Water needs a stable 0..1 edge coordinate for shoreline foam. Keep
      // the physical distance in `spot` for wave animation, but do not let a
      // long canal stretch the edge mask into a stripe.
      const u0=mat===11?0:offset,u1=mat===11?1:offset+width;
      const v0=mat===11?0:row,v1=mat===11?1:height+row;
      this.vertex(a,tint,u0,v0,mat);this.vertex(b,tint,u1,v0,mat);
      this.vertex(c,top??tint,u1,v1,mat);this.vertex(d,top??tint,u0,v1,mat);
      this.indices.push(start,start+1,start+2);
      this.indices.push(start,start+2,start+3);
    }
    tri(a,b,c,col,mat=0){
      const i=this.xyz.length/3;
      this.vertex(a,col,0,0,mat);this.vertex(b,col,d3(a,b),0,mat);this.vertex(c,col,d3(a,b)*.5,d3(a,c),mat);
      this.indices.push(i,i+1,i+2);
    }
    // Pond water is triangulated from its centre to an irregular rim. The
    // generic triangle UVs above are physical distances, which is useful for
    // stone and soil but makes every water triangle look like a shoreline.
    // Keep a normalized pond coordinate so the water shader can distinguish
    // deep body colour from the narrow shallow/foam band at the rim.
    triWater(a,b,c,col,rx,rz){
      const i=this.xyz.length/3;
      const uv=p=>[.5+p[0]/(2*Math.max(.001,rx)),.5+p[2]/(2*Math.max(.001,rz))];
      const A=uv(a),B=uv(b),C=uv(c);
      this.vertex(a,col,A[0],A[1],11);this.vertex(b,col,B[0],B[1],11);this.vertex(c,col,C[0],C[1],11);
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
  // A common moving penumbra in projected kilometres. Roads, trees and
  // houses sample the same layer on both the main and reflected cameras.
  // Two taps from the existing noise map leave the terrain at 16 samplers.
  const cloudLight=`
    float cloudLight(vec2 km,vec4 air,float span,float dark,float seconds){
      float cover=(1.-smoothstep(9.,31.,span))*(1.-.91*dark)*(1.-.93*air.y);
      if(cover<.002)return 1.;
      vec2 uv=km*vec2(.0049,.0078)-vec2(.00004,-.000018)*mod(seconds,500000.);
      vec4 mass=textureLod(grain,uv,0.);
      vec4 flank=textureLod(grain,uv*3.+mass.rg*.002,0.);
      float cloud=.55*mass.r+.24*flank.g+.21*mass.b;
      float shade=smoothstep(.395,.73,cloud+.16*air.x);
      return 1.+cover*(.14-shade*(.41+.21*air.x));
    }
  `;
  function crafts(textures,uniforms){
    uniforms.contact={value:null};
    uniforms.contactCenter={value:new T.Vector4()};
    uniforms.contactScale={value:new T.Vector4()};
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{blocks:{value:textures.stone},tiles:{value:textures.roof},grain:{value:textures.grain},
        loam:{value:textures.aerial_ground_rock},oak:{value:textures.rough_wood},winter:uniforms.winter,lamps:uniforms.lamps,clock:uniforms.clock});
      shader.uniforms.rockFace={value:textures.rock_06};
      for(const k of ['center','mirrorView','mirrorRays','mirrorHeight','mirrorImage','mirrorAmount','mirrorPass','contact','contactCenter','contactScale',
        'waterBoatData','waterBoatDetailData','waterBoatCount','waterHitData','waterHitDetailData','waterHitCount',
        'waterFlowData','waterFlowCount','waterFft','analyticTime','waterOrigin','waterEye','waterAir','waterSun','waterGlow','sunlight','night','localAir','localWind'])shader.uniforms[k]=uniforms[k];
      shader.vertexShader='attribute vec3 surface; varying vec3 skin; varying float topLight,household; varying vec3 spot; varying vec2 surfacePoint; uniform vec2 waterEye; uniform float mirrorPass; varying vec3 footprint; uniform vec4 contactCenter,contactScale;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        skin=surface;
        spot=position;
        vec4 pointInTown=vec4(position,1.);
        #ifdef USE_INSTANCING
          spot.xz+=instanceMatrix[3].xz;
          pointInTown=instanceMatrix*pointInTown;
        #endif
        // Reverse the view rotation on a camera-local position to keep
        // the canal wake registered with the hull, even while panning.
        vec3 fromEye=(modelViewMatrix*pointInTown).xyz*mat3(viewMatrix);
        surfacePoint=(fromEye.xz+waterEye)*1000.;
        pointInTown=modelMatrix*pointInTown;
        vec2 offsetInTown=pointInTown.xz-contactCenter.xy;
        vec2 axisInTown=contactCenter.zw;
        footprint=vec3(vec2(dot(offsetInTown,axisInTown*vec2(1.,-1.)),dot(offsetInTown,axisInTown.yx))*contactScale.xy+.5,
          (pointInTown.y-contactScale.z)*1000.);
        topLight=normal.y;
        household=1.;
        #ifdef USE_INSTANCING_COLOR
          household=smoothstep(.792,.834,instanceColor.r)*(.47+.56*instanceColor.r);
        #endif
      `).replace('#include <project_vertex>',`
        #include <project_vertex>
        // All three vertices share the water material ID. Cull these
        // triangles here so opaque buildings retain early depth testing.
        if(mirrorPass>.5&&surface.z>10.5&&surface.z<11.5)gl_Position=vec4(2.,2.,2.,1.);
      `);
      shader.fragmentShader=`varying vec3 skin,spot;
         varying float topLight,household;
         uniform sampler2D blocks, tiles, grain, loam, oak, rockFace;
        uniform vec3 sunlight;
        uniform float night;
        uniform sampler2D contact;
        uniform vec4 contactScale;
        varying vec3 footprint;
        uniform float winter,lamps,clock,mirrorAmount,mirrorPass;
        uniform vec4 center;
        ${cloudLight}
         uniform sampler2D mirrorImage;
         uniform mat4 mirrorView;
         float cityWaterHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
         float cityWaterNoise(vec2 p){
           vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
           return mix(mix(cityWaterHash(i),cityWaterHash(i+vec2(1.,0.)),f.x),
             mix(cityWaterHash(i+vec2(0.,1.)),cityWaterHash(i+vec2(1.,1.)),f.x),f.y);
         }
        ${HanWater.sampling}
        ${HanWater.lighting}
       `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float waterPixel=.5*(length(dFdx(surfacePoint))+length(dFdy(surfacePoint)));
        float groundFilm=0.,hollow=0.;
        bool marketGround=abs(skin.z-18.)<.5;
        float relief=0.,polish=0.;
        // Roof slopes, including the back half of a double-sided gable,
        // have different winding. Wetness follows the visible normal.
        float up=gl_FrontFacing?topLight:-topLight;
        vec2 faceWidth=fwidth(skin.xy);
        float rainWater=max(.0,localAir.y-localAir.w);
        vec2 face=skin.xy;
         vec2 ageUV=(spot.xz+spot.y*vec2(.197,.241));
         vec4 dirt=texture2D(grain,ageUV*.0037);
         vec4 stain=texture2D(grain,vec2(spot.x-spot.z*.837,spot.y*.165)*.0087);
         float dry=smoothstep(2.42,5.,spot.y+.86*dirt.r-.77*stain.r);
         float dust=.84+.21*dirt.g+.076*stain.b;
         // The same local coordinates are shared by walls, gatehouses and
         // instanced houses. These broad fields keep the finish irregular at
         // both inspection and regional scale instead of adding another
         // texture just for masonry.
         float broadAge=cityWaterNoise(ageUV*.027+vec2(.37,-.19));
         float fineAge=cityWaterNoise(ageUV*.119+vec2(-.71,.43));
         float upright=1.-smoothstep(.58,.96,abs(topLight));
         float footDust=1.-smoothstep(.20,2.45,max(0.,spot.y+.39));
         float rainNoise=cityWaterNoise(vec2(spot.x*.13+spot.z*.047,
           spot.y*.29+spot.x*.021));
        if(skin.z>0.5 && skin.z<1.5) {
          vec3 brick=texture2D(blocks, face*.106).rgb;
          relief=dot(brick,vec3(.019,.044,.012));
          polish=.32;
          vec3 luma=vec3(dot(brick,vec3(.22,.65,.13)));
          diffuseColor.rgb *= mix(luma,brick,.29)*3.28;
          float standing=1.-smoothstep(.62,.97,abs(topLight));
          float shade=((1.-dry)*.8+.33*stain.b+.18*dirt.b)*standing;
          diffuseColor.rgb*=mix(vec3(1.),vec3(.56,.61,.53),min(1.,shade));
          float moss=smoothstep(.61,.96,.5*dirt.g+.31*stain.r+.27*(1.-dry));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.36,.56,.41),moss*standing);
         }else if(skin.z>1.5 && skin.z<2.5){
           vec3 tile=texture2D(tiles,face*vec2(.173,.21)).rgb;
           // Convex cover tiles over shallow channels, with overlapping
           // courses. Fade out each frequency before it undersamples.
           vec2 cycle=face*vec2(3.82,3.04);
           vec2 sharp=1.-smoothstep(vec2(.19),vec2(.56),faceWidth*vec2(3.82,3.04));
           float cap=.5+.5*cos(cycle.x*6.283185);
           float crown=cap*cap;
           float lap=fract(cycle.y);
           relief=(.032*crown-.007*cos(cycle.x*6.283185+3.14159))*sharp.x+
             (.009*(1.-lap)-.004*smoothstep(.82,1.,lap))*sharp.y;
           polish=(.63+.18*dirt.r)*(1.-.81*winter);
           diffuseColor.rgb*=1.+(.27*crown-.12)*sharp.x-.19*sharp.y*smoothstep(.86,1.,lap);
           diffuseColor.rgb *= mix(tile,vec3(dot(tile,vec3(.22,.65,.13))),.29)*11.37;
           diffuseColor.rgb *= .78+.22*dirt.r+.14*stain.g;
           diffuseColor.rgb += vec3(.032,.037,.015)*smoothstep(.63,.91,.51*dirt.g+.49*stain.b);
           float tileWear=smoothstep(.48,.91,broadAge+.24*fineAge)*(.48+.52*topLight);
           float tileSoot=smoothstep(.64,.92,rainNoise+.18*stain.r)*(1.-topLight*.52);
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.71,.68,.62),tileWear*.24+tileSoot*.18);
           diffuseColor.rgb+=vec3(.047,.041,.028)*smoothstep(.69,.94,fineAge)*(.24+.76*topLight);
           diffuseColor.rgb += vec3(.58,.61,.65)*winter*(.65+.35*texture2D(grain,face*.043).x);
        }else if(skin.z>2.5 && skin.z<3.5){
          diffuseColor.rgb *= .79+texture2D(grain,face*vec2(.073,.005)).r*.46;
          vec3 wood=texture2D(oak,face*vec2(.57,.13)).rgb;
          relief=.024*wood.g;
          polish=.28;
          diffuseColor.rgb*=.46+3.5*dot(wood,vec3(.26,.62,.12));
         }else if(skin.z>3.5 && skin.z<4.5){
           vec3 patina=texture2D(loam,ageUV*.078+spot.y*vec2(0.,.079)).rgb;
           float age=dot(patina,vec3(.26,.62,.12));
           diffuseColor.rgb *= (.64+.29*texture2D(grain,face*.07).g+.11*stain.r+.89*age)*mix(.67,1.,dry);
           diffuseColor.rgb *= .83+.15*smoothstep(.17,1.28,face.y)+dirt.r*.052;
           diffuseColor.rgb*=mix(vec3(.62,.67,.51),vec3(1.),smoothstep(.044,1.07,spot.y-1.31*stain.b+.46*dirt.r));
           float plasterDamp=upright*(footDust*.72+smoothstep(.61,.94,rainNoise)*.18);
           float limeLoss=smoothstep(.57,.91,broadAge+.19*stain.b);
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.64,.56,.46),plasterDamp*.30);
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.76,.73,.65),limeLoss*.16*upright);
           diffuseColor.rgb+=vec3(.053,.045,.029)*smoothstep(.67,.94,fineAge)*upright*.22;
         }else if(skin.z>8.5&&skin.z<9.5){
           float strata=spot.y*6.3+.34*stain.g+.25*dirt.r;
           vec3 clay=texture2D(blocks,face*.051+.13*stain.rg).rgb;
           float marks=texture2D(grain,vec2(face.x*.48,floor(strata))*.003906).r;
           float lifts=1.-smoothstep(.013,.11,abs(fract(strata)-.5));
           float damage=texture2D(grain,face*vec2(.035,.015)).a;
           float rain=smoothstep(.52,.89,rainNoise+.18*marks)*upright;
           float splash=smoothstep(.38,.87,fineAge+.21*stain.b)*footDust*upright;
           float weather=.68+.17*marks+.18*stain.r+.17*damage+.12*dirt.r;
           weather-=lifts*.17*(1.-smoothstep(.43,1.,fwidth(strata)));
           weather-=rain*.12;
           float baseMoss=smoothstep(.36,.89,.52*stain.r+.30*dirt.r+.23*damage);
           vec3 rammed=diffuseColor.rgb*weather*(.73+dot(clay,vec3(.24,.64,.12))*.85);
           // Horizontal lifts catch dust and rain differently. The warm
           // lower band is deliberately broken by noise so a long wall does
           // not read as a single clean colour strip.
           rammed=mix(rammed,rammed*vec3(.57,.48,.37),splash*.42);
           rammed=mix(rammed,rammed*vec3(.72,.68,.58),rain*.31);
           rammed+=vec3(.071,.058,.037)*smoothstep(.61,.91,broadAge)*lifts*.19;
           diffuseColor.rgb=rammed;
           float coarse=dot(texture2D(loam,spot.xy*.039+spot.z*vec2(.039,.003)).rgb,vec3(.26,.62,.12));
           diffuseColor.rgb*=max(.38,.58+2.81*coarse);
           diffuseColor.rgb*=mix(vec3(1.),vec3(.37,.44,.32),baseMoss*(1.-dry));
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.59,.52,.42),footDust*upright*.24);
        }else if(skin.z>16.5&&skin.z<17.5){
          vec2 yarn=face*vec2(13.,24.);
          vec2 resolve=1.-smoothstep(vec2(.16),vec2(.51),faceWidth*vec2(13.,24.));
          diffuseColor.rgb*=.884+.16*dirt.g+.067*stain.r+.054*dot(cos(yarn*6.283185),resolve);
        }else if(skin.z>15.5&&skin.z<16.5){
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.474,.248,.125),.74);
        }else if(abs(skin.z-7.)<.5){
          // Garments have a dark fold under the sash and vertical pleats.
          float fabric=cos(spot.y*4.1+face.x*29.);
          float seam=1.-smoothstep(.02,.138,abs(.871-spot.y));
          diffuseColor.rgb*=.94-.17*seam+.074*fabric*(1.-smoothstep(.025,.11,faceWidth.x));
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
          // Wear follows each street's own UV direction through the gate.
          float d=abs(face.x-.5+.036*(dirt.g-.5)+.013*(stain.r-.5)+.024*(broadAge-.5));
          float rut=(1.-smoothstep(.003,.027,abs(d-.122)))*(1.-smoothstep(.01,.11,fwidth(d)));
          float edge=smoothstep(.37,.51,d+.057*(dirt.r-.5));
          float compression=1.-smoothstep(.05,.19,abs(d-.122));
          float damp=smoothstep(.28,.77,broadAge+.38*(dirt.b-.5));
          float trench=rut*(.12+.29*damp);
          vec3 clay=diffuseColor.rgb*(.32+.21*stain.r+.24*dirt.g+3.43*gravel);
          clay*=1.+.115*compression-trench-.21*edge-.14*damp;
          float sleet=winter*clamp(.19+.42*damp+.37*edge-.18*compression,0.,1.);
          diffuseColor.rgb=mix(clay,vec3(.443,.477,.506)*(.83+.39*dirt.g-trench),sleet);
        }else if(skin.z>12.5&&skin.z<13.5){
          float thatch=texture2D(oak,face*vec2(.55,.054)).g;
          float straw=texture2D(grain,face*vec2(.096,.0067)).a;
          float bundles=1.-smoothstep(.015,.09,abs(fract(face.y*1.6+.061*dirt.r)-.06));
          diffuseColor.rgb*=.31+.62*straw+2.6*thatch+.19*dirt.g-.19*bundles;
          diffuseColor.rgb+=vec3(.52,.55,.61)*winter;
         }else if((skin.z>9.5&&skin.z<10.5)||(skin.z>11.5&&skin.z<12.5)||marketGround){
           vec2 earth=spot.xz*.048;
           float wear=texture2D(grain,earth*.0083).r;
           float wet=texture2D(grain,earth*.067).g;
           float sand=texture2D(grain,earth*.68).r;
           vec3 soilFine=texture2D(loam,spot.xz*.13+vec2(dirt.b,-stain.r)*.041).rgb;
           vec3 pebbles=texture2D(grain,spot.xz*1.17+stain.gb*.13).rgb;
           float clods=cityWaterNoise(spot.xz*.31+vec2(dirt.r*2.3,stain.g*1.7));
           float pebble=dot(pebbles,vec3(.26,.59,.15));
           float loamValue=dot(soilFine,vec3(.25,.61,.14));
           diffuseColor.rgb*=.51+.21*wear+.27*wet+.23*sand+.13*dirt.g;
           diffuseColor.rgb*=.39+2.31*loamValue+1.08*dot(soilFine.bgr,vec3(.19,.54,.21));
           diffuseColor.rgb*=.86+.22*pebble+.12*clods;
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.68,.61,.47),
             smoothstep(.63,.93,clods+.2*stain.r)*(.12+.22*footDust));
           diffuseColor.rgb+=vec3(.033,.026,.014)*smoothstep(.68,.93,pebble)*(.31+.69*footDust);
           diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.63,.46),smoothstep(.57,.95,.6*wet+.4*stain.r));
          if(marketGround){
            // Each route has two wheel marks separated by an axle.
            // The ruts wander together and collect water before the
            // surrounding earth. Suppress subpixel grooves in the atlas.
            vec2 track=face+.165*sin(face.yx*.23)+.044*sin(face.yx*.51)+
              .17*(broadAge-.5)+.081*(clods-.5)+vec2(-.58,.91);
            vec2 dist=abs(abs(track)-.737);
            float d=min(dist.x,dist.y),span=min(abs(face.x),abs(face.y));
            float close=1.-smoothstep(.089,.38,waterPixel);
            float press=(1.-smoothstep(1.17,5.87,span+clods*.82))*close;
            float rut=(1.-smoothstep(.032,.118+.38*waterPixel,d))*(.53+.43*stain.g)*close;
            float bank=(1.-smoothstep(.01,.089,abs(d-.152)))*close;
            float grit=smoothstep(.57,.83,pebble+.09*dirt.r);
            float scratch=smoothstep(.6,.87,sand+.117*clods);
            diffuseColor.rgb*=1.+.083*press-.35*rut+.12*bank-.077*scratch;
            diffuseColor.rgb*=mix(vec3(1.),vec3(1.21,1.09,.88),close*grit*.75);
            hollow=.151*rut+.04*press-.057*bank+.11*(clods-.46);
            relief=close*(.021*loamValue+.012*pebble-.033*rut+.011*bank+.019*clods);
            polish=.114+rainWater*.24;
          }else if(skin.z>11.5){
            float border=smoothstep(.26,.53,max(abs(face.x-.5),abs(face.y-.5))+.19*stain.b+.083*wet-.11);
            float trail=(1.-smoothstep(.011,.088,abs(face.x-.5+stain.g*.047-.023)))*smoothstep(.29,.48,face.y);
            float yard=smoothstep(.18,.91,border*.76+dirt.g*.27+.49*wet-.15);
             float moss=cityWaterNoise(spot.xz*.22+vec2(.7,-.4));
             diffuseColor.rgb*=mix(vec3(1.11,1.06,.97),vec3(.56,.79,.49),yard*(1.-trail));
             diffuseColor.rgb*=.91+.13*moss+.08*pebble;
            diffuseColor.rgb*=1.-.18*border+.19*trail;
          }
         }else if(skin.z>5.5&&skin.z<6.5){
           // Give each paving slab a slightly different aggregate, edge wear
           // and joint tone so the close court reads as stone rather than a
           // perfectly repeated grey grid.
           vec2 p=spot.xz*vec2(1.4,2.61);
           p.x+=.5*mod(floor(p.y),2.);
           vec2 tile=floor(p),tileUV=fract(p)-.5;
           float gap=smoothstep(.411,.5,max(abs(tileUV.x),abs(tileUV.y)));
           float tileSeed=cityWaterHash(tile+vec2(17.3,4.1));
           vec3 stone=texture2D(blocks,spot.xz*.083+p*.013+tileSeed*.017).rgb;
           vec3 grit=texture2D(grain,spot.xz*.91+tile*.037).rgb;
           float aggregate=dot(stone,vec3(.25,.61,.14));
           float fleck=dot(grit,vec3(.24,.59,.17));
           relief=(.009*tileSeed-.018*gap+.006*aggregate)*(1.-smoothstep(.09,.27,waterPixel));
           polish=.43;
           float chip=smoothstep(.36,.51,max(abs(tileUV.x),abs(tileUV.y))) *
             smoothstep(.48,.83,tileSeed+.24*grit.r);
           diffuseColor.rgb*=.69+.19*tileSeed+.24*aggregate+.13*fleck-gap*.27;
           diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.225,.194),gap*(.22+.18*grit.g));
           diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.68,.58),chip*.16);
           float hairline=1.-smoothstep(.0,.035,abs(fract(dot(tileUV,vec2(1.73,-2.31))+tileSeed*1.7)-.5));
           diffuseColor.rgb*=1.-hairline*.055*(1.-gap);
        }else if(skin.z>4.5&&skin.z<5.5){
          vec2 grid=abs(fract(face*vec2(3.,2.1))-.5);
          diffuseColor.rgb *= .45+.8*smoothstep(.36,.46,max(grid.x,grid.y));
        }
        diffuseColor.rgb*=dust;
        float lanternSpill=0.;
        if(contactScale.w>0.&&footprint.z<19.&&max(abs(footprint.x-.5),abs(footprint.y-.5))<.499){
          vec3 contactField=textureLod(contact,footprint.xy,contactScale.w).rgb;
          float canopy=textureLod(contact,footprint.xy,contactScale.w+2.26).r;
          float shadow=(.46*contactField.r+.39*canopy)*(1.-smoothstep(.16,7.7,footprint.z));
          diffuseColor.rgb*=1.-shadow*vec3(.97,.94,.88);
          if(lamps>.002){
            // Pool and window spill illuminate the same street atlas that
            // receives contact shadows. Weight upper galleries separately.
            vec2 radiance=textureLod(contact,footprint.xy,0.).gb;
            float high=1.-smoothstep(2.,10.,abs(footprint.z-9.));
            float low=1.-smoothstep(2.8,5.9,abs(footprint.z-1.1));
            lanternSpill=dot(mix(radiance,contactField.gb,.31),vec2(low,high))*
              lamps*(.86+.48*night)*(1.-.47*shadow);
          }
        }
        float washed=rainWater*max(up,0.);
        bool path=marketGround||abs(skin.z-14.)<.5||abs(skin.z-10.)<.5;
        bool stoneSurface=abs(skin.z-6.)<.5||abs(skin.z-1.)<.5;
        if(washed>.05&&(path||stoneSurface)&&abs(footprint.z)<1.41&&contactScale.w>0.){
          // The field is continuous across the individual slabs and street
          // sections. Low spots fill first, then merge in a downpour.
          float basin=.46*broadAge+.27*fineAge+.16*dirt.r+.11*dirt.b;
          float level=.672-.235*washed-hollow;
          groundFilm=smoothstep(level-.073,level+.019,basin)*smoothstep(.11,.56,washed);
          if(stoneSurface)groundFilm=mix(groundFilm,1.,.22*washed);
        }
        diffuseColor.rgb*=1.-vec3(.32,.264,.22)*washed*(.7+.42*dirt.g);
        diffuseColor.rgb*=1.-.29*groundFilm;
        diffuseColor.rgb+=max(up,0.)*winter*.07;
      `).replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Surface gradient in view-space metres. Unlike a tangent baked
        // into a shared house, this also follows non-uniform instances.
        vec3 dx=-1000.*dFdx(vViewPosition),dy=-1000.*dFdy(vViewPosition);
        vec3 rx=cross(dy,normal),ry=cross(normal,dx);
        float area=dot(dx,rx);
        vec3 slope=(rx*dFdx(relief)+ry*dFdy(relief))*sign(area)/max(.000001,abs(area));
        if(polish>0.){
          normal=normalize(normal-slope*inversesqrt(1.+3.2*dot(slope,slope)));
        }
      `).replace('#include <opaque_fragment>',`
        vec3 toEye=vViewPosition*mat3(viewMatrix);
        float lightPool=cloudLight(cameraPosition.xz-toEye.xz,localAir,center.z,night,clock);
        outgoingLight*=mix(vec3(.19,.15,.064),vec3(1.),lightPool);
        if(skin.z>10.5&&skin.z<11.5){
          vec3 eye=normalize(vViewPosition*mat3(viewMatrix));
          vec2 p=surfacePoint+waterOrigin.zw;
          WaterSurface ws=waves(p,waterPixel,vec2(0.),.247,.021);
          float lit=smoothstep(.002,.28,reflectedLight.directDiffuse.r/max(.003,diffuseColor.r));
          vec3 body=mix(vec3(.025,.071,.060),vec3(.022,.109,.113),ws.gustField*.65);
          body*=mix(vec3(.54,.73,.81),vec3(1.),lit);
          body*=mix(vec3(1.),vec3(.18,.34,.54),night);
          body*=mix(vec3(1.),vec3(.91,.64,.47),waterGlow*.72);
          outgoingLight=waterLight(body,eye,mirrorView*vec4(-vViewPosition,1.),ws,.25,waterPixel,lit,0.);
        }

        else if(lanternSpill>.001&&abs(skin.z-2.)>.5&&abs(skin.z-13.)>.5){
          // A red silk shade casts a more amber light than a paper window.
          float facing=.78+.18*up;
          outgoingLight+=lanternSpill*vec3(1.,.355,.087)*facing*(diffuseColor.rgb*1.24+vec3(.058,.056,.046));
        }
        if(polish>0.&&mirrorPass<.5){
          vec3 V=normalize(vViewPosition);
          vec3 L=mat3(viewMatrix)*sunlight;
          float nv=clamp(dot(normal,V),0.,1.);
          float facing=max(.0,dot(normal,L));
          float halfCos=clamp(dot(normal,normalize(V+L)),0.,1.);
          float spec=pow(halfCos,mix(24.,92.,polish)+washed*49.);
          // Use the same directional visibility as the Lambert response.
          float direct=min(1.,reflectedLight.directDiffuse.g/max(.001,diffuseColor.g));
          float fresnel=.052+.56*pow(1.-nv,4.);
          float shine=polish*(.58+.96*washed)*(1.-groundFilm);
          float skyward=smoothstep(-.27,.78,up);
          outgoingLight+=shine*(waterSun*(.26+fresnel)*spec*direct*sqrt(facing)
            +waterAir*(.16+.49*washed)*fresnel*skyward*(1.-night*.63));
        }
        if(groundFilm>.002&&mirrorAmount>.001&&mirrorPass<.5){
          vec3 incident=normalize(vViewPosition*mat3(viewMatrix));
          vec4 projection=mirrorView*vec4(-vViewPosition,1.);
          vec2 uv=.5+.5*projection.xy/max(.00001,projection.w);
          vec2 margin=min(uv,1.-uv);
          float visible=mirrorAmount*smoothstep(.0,.028,min(margin.x,margin.y));
          float verticalError=abs(mirrorHeight-dot(vViewPosition,viewMatrix[1].xyz));
          visible*=1.-smoothstep(.00047,.0012,verticalError);
          // Scatter reflected light around the actual mirrored ray. Ripples
          // are driven by the same rainfall as those on the canals.
          vec2 ripples=rainRing(spot.xz,waterPixel,clock*1.31)*rainWater;
          vec2 distortion=.0036*(dirt.rg-.5)+.002*stain.xy-.001+clamp(ripples*.028,-.004,.004);
          vec4 hit=texture2D(mirrorImage,uv);
          vec2 spread=distortion*hit.a;
          vec3 glaze=texture2D(mirrorImage,uv+spread).rgb*.52+
            texture2D(mirrorImage,uv+spread.yx*1.8).rgb*.24+hit.rgb*.24;
          float grazing=pow(1.-clamp(incident.y,.0,1.),4.);
          outgoingLight=mix(outgoingLight,glaze,groundFilm*visible*(.105+.54*grazing));
        }
        if(skin.z>16.5&&skin.z<17.5){
          // Forward scatter through the woven cloth on a stall or parasol.
          float through=max(0.,-dot(normal,mat3(viewMatrix)*sunlight));
          outgoingLight+=diffuseColor.rgb*waterSun*through*(.22-.16*night)*(1.-.73*localAir.x);
        }
        if(skin.z>7.5&&skin.z<8.5){
          float pulse=.94+.046*sin(4.7*clock+spot.x*.51+spot.z*.26)+.014*sin(12.1*clock);
          float ribs=smoothstep(.4,.49,abs(fract(spot.y*9.)-.5))*(1.-smoothstep(.08,.6,fwidth(spot.y)*9.));
          float shade=abs(dot(normal,normalize(vViewPosition)));
          float wick=smoothstep(.12,.49,diffuseColor.r)*(.31+.69*shade);
          vec3 paper=mix(vec3(.74,.056,.014),vec3(1.56,.421,.074),wick);
          outgoingLight+=paper*lamps*(pulse-.34*ribs);
        }
        if(skin.z>4.5&&skin.z<5.5){
          vec2 cuts=abs(fract(skin.xy*vec2(3.,2.1))-.5);
          float glow=1.-smoothstep(.26,.48,max(cuts.x,cuts.y));
          // An oil lamp lights the lower paper panels strongest. Keep
          // reflected lantern colour on the upper lattice, with dark bays.
          float paper=.24+.76*smoothstep(.13,.71,.69*dirt.g+.31*stain.r);
          float falloff=1.-.43*smoothstep(.42,3.4,skin.y);
          float light=lamps*household*glow*(.63+.34*dirt.b)*paper*falloff;
          outgoingLight+=vec3(1.09,.412,.078)*light;
        }
        #include <opaque_fragment>
        if(mirrorPass>.5)gl_FragColor.a=reflectedReach(vViewPosition);
      `);
    };
    return mat;
  }
  async function bitmap(blob,texture,limit){
    // WebGL ignores UNPACK_FLIP_Y for ImageBitmap. Preserve the material
    // orientation when decoding, including the north-up survey rasters.
    const options={imageOrientation:texture.flipY?'flipY':'none',premultiplyAlpha:'none'};
    if(limit)Object.assign(options,{resizeWidth:limit,resizeHeight:limit,resizeQuality:'high'});
    if(root.createImageBitmap){
      try{
        const image=await createImageBitmap(blob,options);
        texture.flipY=false;
        return image;
      }catch{/* Older browsers may not support WebP bitmaps. */}
    }
    const url=URL.createObjectURL(blob);
    try{
      const image=await new T.ImageLoader().loadAsync(url);
      await image.decode?.();
      if(limit&&image.width>limit){
        const tile=document.createElement('canvas');
        tile.width=tile.height=limit;
        tile.getContext('2d').drawImage(image,0,0,limit,limit);
        return tile;
      }
      return image;
    }finally{URL.revokeObjectURL(url)}
  }
  function assets(renderer,launch,signal){
    const tex={grain:makeNoise()};
    const surfaces=['meadow','stone','cliff','twig','pine','roof','cumulus','horizon',
      'rock_06','grass_path_2','aerial_ground_rock','rough_wood','town_cloth',...HanTownsfolk.maps];
    const keys=['slope','biome',...surfaces];
    const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    // Keep the first image and its mip chain within the mobile budget.
    // No new request or material switch is needed when the lens moves in.
    const compact=matchMedia('(pointer: coarse)').matches||navigator.deviceMemory<=4;
    let received=0,uploaded=0,uploads=Promise.resolve();
    const ready=Promise.all(keys.map(async key=>{
      const grid=key==='slope'||key==='biome';
      const t=tex[key]=new T.Texture();
      if(grid){t.flipY=false;t.anisotropy=4}
      else{
        t.colorSpace=T.SRGBColorSpace;
        t.wrapS=t.wrapT=key.includes('_')||['stone','cumulus','horizon'].includes(key)?T.RepeatWrapping:T.MirroredRepeatWrapping;
        // Three planar projections already discard the edge-on face.
        // Avoid eight anisotropic taps along its near-degenerate axis.
        t.anisotropy=key==='cliff'||key==='rock_06'?Math.min(2,anisotropy):anisotropy;
        if(key.startsWith('town_')){
          t.wrapS=t.wrapT=T.ClampToEdgeWrapping;
          t.anisotropy=Math.min(2,anisotropy);
          if(key!=='town_cloth')t.flipY=false;
          if(key.endsWith('_surface'))t.colorSpace=T.NoColorSpace;
        }
      }
      const path=(grid?'data/':'assets/')+key+'.webp',inline=root.HanAssets?.[key];
      const stream=await launch.stream(path,grid?key:null,inline?.slice(inline.indexOf(',')+1),signal);
      const blob=new Blob([await new Response(stream).arrayBuffer()],{type:'image/webp'});
      if(!grid)launch.put('materials',++received/surfaces.length);
      const limit=compact&&HanTownsfolk.maps.includes(key)?key.endsWith('_surface')?512:1024:0;
      t.image=await bitmap(blob,t,limit);
      t.needsUpdate=true;
      // Decode in parallel, but don't put all uploads in a single draw.
      // Keep the source for WebGL context restoration.
      uploads=uploads.then(async()=>{
        await launch.yieldTask();
        if(signal.aborted){t.image.close?.();return}
        renderer.initTexture(t);
        launch.put('textures',++uploaded/keys.length);
      });
      return uploads;
    }));
    return {tex,ready};
  }
  root.HanArt={Batch,paint,tone,gradient,painted,assets,crafts,cloudLight};
})(window,THREE);

