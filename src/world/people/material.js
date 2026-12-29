// SPDX-License-Identifier: MPL-2.0
// One pose texture drives the person, what they carry and the reflection.
// The two textured levels share a program across all eight inhabitants.
function hanDyes(T,ctx){
  'use strict';
  // Eye centres on the registered surfaces and sampled colour of each lid.
  // Faces are not necessarily centred on the mesh's sagittal plane.
  const eyes={
    commoner:[-.0185,1.582,.042,1.5825,0xcba08b],
    weaver:[-.034,1.593,.033,1.593,0xc69682],
    porter:[-.0335,1.587,.034,1.5875,0xd8a38e],
    merchant:[-.0315,1.6025,.032,1.6035,0xd0a399],
    vendor:[-.0185,1.602,.0485,1.602,0xd29d87],
    elder:[-.032,1.5845,.031,1.5845,0xdaaa96],
    matron:[-.0345,1.6295,.037,1.6295,0xd1a08a],
    silk:[-.0245,1.5925,.038,1.592,0xe1b1a7]
  };
  // Centre of the lip seam and half-width on each registered face.
  const mouths={
    commoner:[.012,1.513,.019],weaver:[0,1.523,.018],
    porter:[0,1.5165,.022],merchant:[0,1.5355,.021],
    vendor:[.0135,1.526,.021],elder:[-.0005,1.511,.02],
    matron:[.001,1.5555,.024],silk:[.0075,1.522,.018]
  };
  // Only the tagged areas of tunics and skirts take dye. Keep the colour
  // changes local so skin, shoes, belts and embroidery remain recognisable.
  const colors=[
    [0x6c8188,0x4c5057,0x383c42,0x79452d],[0xc9ad7c,0x807362,0x705338,0x613929],
    [0x8b5943,0x4a4742,0x3e3027,0x9b6946],[0x56645a,0x353c36,0x282d2a,0x985134],
    [0x884537,0x4e3b39,0x3b2b24,0xb4834b],[0xb9a989,0x696356,0x434743,0x795233],
    [0x474655,0x52433b,0x30282a,0x825638],[0x817959,0x494443,0x5b4330,0x602f25],
    [0x756456,0x545046,0x4a342c,0x352b24],[0xabada0,0x5f6660,0x3b4b4c,0x6e4835],
    [0xa85b44,0x633428,0x5b3531,0xcd9567],[0xd4b793,0x853f35,0x6e422e,0x944733],
    [0x709087,0x314b4d,0x263639,0x926146],[0x887071,0x4f4046,0x432a27,0x9e7252],
    [0x53657b,0x353d50,0x303035,0x99643a],[0xc39969,0x545347,0x6e4832,0x863e2c]
  ];
  const pigments=new Float32Array(colors.length*16),swatch=new T.Color();
  colors.flat().forEach((hex,i)=>swatch.setHex(hex).toArray(pigments,4*i));
  const dyes=new T.DataTexture(pigments,4,colors.length,T.RGBAFormat,T.FloatType);
  dyes.needsUpdate=true;
  const vs=`
    #ifdef CARGO
      attribute float joint;
      attribute vec2 tailor;
      varying vec3 weave;
    #else
      varying vec4 fabricTone;
      attribute vec4 joint;
      attribute float occlusion;
      #ifdef DISTANT
        attribute vec4 pigment;
      #else
        varying vec4 skin;
        varying float speech;
        uniform vec3 mouth;
      #endif
    #endif
    uniform highp sampler2D poses,dyes;
    uniform vec4 contactCenter,contactScale;
    varying vec3 street;
    mat3x4 jointMatrix(float id,int row){
      ivec2 t=ivec2(3*int(id),row);
      return mat3x4(texelFetch(poses,t,0),texelFetch(poses,t+ivec2(1,0),0),texelFetch(poses,t+ivec2(2,0),0));
    }
    // A cross-section is supported by BOTH legs. Follow the outer envelope,
    // rounding the transition from thigh to shin so a knee cannot make a
    // sharp point, or drag the entire front of a skirt forward.
    float support(vec3 p,float x,int row,int shin,mat3x4 pelvis){
      mat3x4 calf=jointMatrix(float(shin),row);
      vec3 hip=vec4(x,.884,0.,1.)*pelvis;
      vec3 knee=vec4(x,.466,0.,1.)*calf;
      vec3 foot=vec4(x,.072,0.,1.)*calf;
      float top=(knee.z-hip.z)/max(.18,hip.y-knee.y);
      float base=(foot.z-knee.z)/max(.18,knee.y-foot.y);
      float u=knee.y-p.y;
      float transition=.5*(u+sqrt(u*u+.012));
      // When climbing, the thigh pushes the tunic out above the knee.
      float fold=.087*smoothstep(.65,1.06,top)*smoothstep(.37,.673,p.y);
      return knee.z+top*u+(base-top)*transition+fold;
    }
  `;
  const colorVertex=`
    int row=int(instanceColor.r);
    int dye=int(instanceColor.g);
    #ifdef CARGO
      mat3x4 pose=jointMatrix(joint,row);
      vColor=color;
      if(tailor.y>=0.)vColor*=texelFetch(dyes,ivec2(int(tailor.y),dye),0).rgb;
      weave=vec3(uv,tailor.x);
    #else
      mat3x4 primaryJoint=jointMatrix(joint.x,row);
      mat3x4 pose=primaryJoint;
      float weight=joint.z/255.;
      if(weight>0.)pose=pose*(1.-weight)+jointMatrix(joint.y,row)*weight;
      vColor=vec3(occlusion);
      fabricTone=vec4(0.);
      if(joint.w>0.&&dye>2){
        bool lower=joint.w>=128.;
        vec3 tone=texelFetch(dyes,ivec2(lower?1:0,dye),0).rgb;
        float gray=dot(tone,vec3(.27,.60,.13));
        float blend=mod(joint.w,128.)/127.;
        fabricTone=vec4(tone/max(gray,.035)*(.74+gray*.98),blend*(lower?.64:.83));
      }
      if(instanceColor.b>=1024.)vColor*=1.-.24*smoothstep(1.16,1.64,position.y);
      #ifdef DISTANT
        vColor*=pow(pigment.rgb*.948+.052,vec3(2.4));
      #else
        skin=vec4(position,fract(instanceColor.g)*2.);
        speech=fract(instanceColor.b)*2.;
      #endif
    #endif
  `;
  const normalVertex=`
    vec3 bindPoint=position;
    vec3 bindNormal=normal;
    #ifndef CARGO
      #ifndef DISTANT
        if(speech>.001&&position.z>.0&&position.y>1.44){
          vec2 d=position.xy-mouth.xy;
          float jaw=smoothstep(-.009,.007,-d.y)*(1.-smoothstep(.021,.074,abs(d.x)));
          jaw*=smoothstep(1.44,1.489,position.y)*smoothstep(.0,.049,position.z);
          bindPoint.yz-=vec2(.0074,.0024)*jaw*speech;
        }
      #endif
      if(joint.y==15.||joint.y==16.){
        float grasp=float((int(instanceColor.b)>>(joint.y==15.?0:5))&31)/31.;
        // Bend by arc length rather than translating the fingertips. The
        // inner and outer surfaces remain separated even at a closed grip.
        float s=sign(position.x);
        float thumb=smoothstep(.039,.066,position.z)*smoothstep(.677,.721,position.y);
        float start=.732+.13*position.z;
        float along=max(.0,start-position.y);
        float bend=mix(14.,34.,grasp)*(1.-.77*thumb);
        float radius=1./bend;
        float angle=min(3.47,bend*along);
        float c=cos(angle),sn=sin(angle);
        float r=radius+abs(position.x)-.201;
        bindPoint.x=s*(.201-radius+r*c);
        bindPoint.y+=along-r*sn-max(.0,along-3.47*radius)*c;
        bindNormal.xy=mat2(c,-s*sn,s*sn,c)*bindNormal.xy;
        if(grasp>0.){
          float reach=smoothstep(.0,.067,.805-position.y)*thumb*grasp;
          bindPoint+=reach*vec3(-s*.033,.014,-.02);
        }
      }
    #endif
    vec3 objectNormal=vec4(bindNormal,0.)*pose;
  `;
  const beginVertex=`
    vec3 transformed=vec4(bindPoint,1.)*pose;
    #ifndef CARGO
      if(joint.x==0.&&(joint.y==3.||joint.y==4.)){
        float side=position.z>0.?1.:-1.;
        vec3 base=vec4(position,1.)*primaryJoint;
        base.y=transformed.y;
        float left=side*support(base,-.092,row,7,primaryJoint);
        float right=side*support(base,.092,row,8,primaryJoint);
        float crossSection=smoothstep(-.17,.17,position.x);
        float nearLeg=mix(left,right,crossSection);
        float spread=left-right;
        float reach=max(0.,.5*(left+right+sqrt(spread*spread+.0016)));
        float freeEdge=1.-smoothstep(.843,.96,position.y);
        float t=smoothstep(0.,.105,abs(position.z));
        // Cloth spanning both legs is taut over a knee and falls away
        // from it towards the belt. Round the lifted edge of short coats.
        float high=smoothstep(.45,.73,position.y);
        float taper=1.-.105*high*(1.-smoothstep(.62,.741,position.y));
        float shift=(.91*reach+.23*nearLeg)*(.825+.175*smoothstep(.18,.49,position.y))*taper;
        // Gathered folds have room before the cloth pulls taut.
        shift*=1.-.265*smoothstep(.093,.182,abs(position.z))*(1.-smoothstep(.246,.412,reach));
        float flutter=(transformed.z-base.z)*.38;
        transformed.z=base.z+side*shift*t*freeEdge+flutter;
        transformed.y+=max(0.,shift)*(.065+.144*high)*t*freeEdge;
      }
    #endif
    vec4 point=modelMatrix*instanceMatrix*vec4(transformed,1.);
    vec2 off=point.xz-contactCenter.xy,axis=contactCenter.zw;
    street=vec3(vec2(dot(off,axis*vec2(1.,-1.)),dot(off,axis.yx))*contactScale.xy+.5,
      (point.y-contactScale.z)*1000.);
  `;
  const fs=`
    #ifndef CARGO
      varying vec4 fabricTone;
    #endif
    uniform sampler2D contact,grain;
    uniform vec4 contactScale,localAir,center;
    uniform float lamps,night,mirrorPass,mirrorHeight,clock;
    varying vec3 street;
    ${HanArt.cloudLight}
    #ifdef CARGO
      uniform sampler2D linen;
      varying vec3 weave;
      float lineAA(float v){return cos(v)*clamp(1.-.32*fwidth(v),0.,1.);}
    #elif !defined(DISTANT)
      uniform vec4 eyes;
      uniform vec3 lid;
      varying vec4 skin;
      varying float speech;
      uniform vec3 mouth;
    #endif
  `;
  const colorFragment=`
    #include <color_fragment>
    float wet=clamp(localAir.y-localAir.w,0.,1.);
    #ifdef CARGO
      vec2 coord=weave.xy;
      float kind=weave.z,relief=0.;
      if(kind==1.){
        vec2 st=.5-abs(fract(coord*vec2(.95,1.18))-.5);
        vec3 surface=texture2D(linen,vec2(.016,.516)+.936*st).rgb;
        float thread=dot(surface,vec3(.21,.63,.16));
        diffuseColor.rgb*=.295+1.5*thread;
        relief=.0018*(thread-.472);
      }else if(kind==4.){
        float fibre=lineAA(coord.x*418.),warp=lineAA(coord.y*553.);
        float basket=lineAA(coord.x*209.)*lineAA(coord.y*276.);
        float strands=.16*warp-.091*fibre+.14*basket;
        diffuseColor.rgb*=.93+strands;
        relief=.0011*strands;
      }else if(kind==8.)diffuseColor.rgb*=texture2D(grain,coord*.43).rgb*.35+vec3(.814);
    #else
      // Exchange chroma, preserving the fabric's own weave and folds.
      // Leave the darkest trim and the white lining close to the source.
      float value=dot(diffuseColor.rgb,vec3(.27,.60,.13));
      float take=fabricTone.a*smoothstep(.004,.031,value)*(1.-smoothstep(.47,.78,value));
      diffuseColor.rgb=mix(diffuseColor.rgb,fabricTone.rgb*value,take);
    #endif
    #if !defined(DISTANT) && !defined(CARGO)
      if(speech>.001&&skin.z>.026){
        vec2 d=skin.xy-mouth.xy;
        float span=max(0.,1.-pow(abs(d.x)/mouth.z,2.));
        float edge=abs(d.y+.0012*(1.-span)+.00045);
        float gap=.0028*speech*span;
        float aperture=1.-smoothstep(gap*.55,gap+.00063,edge);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.039,.009,.008)*vColor,aperture*min(span*3.,speech*1.74));
      }
      if(skin.w>.001&&skin.z>.012&&skin.y>1.55){
        vec2 d=skin.xy-(skin.x<(eyes.x+eyes.z)*.5?eyes.xy:eyes.zw);
        float edge=1.-dot(d*vec2(51.,101.),d*vec2(51.,101.));
        float line=(.0058-.0092*skin.w)*(1.-pow(min(1.,abs(d.x)*54.),2.));
        float mask=skin.w*smoothstep(.0,.36,edge);
        float fold=1.-smoothstep(.0006,.002,abs(d.y-line));
        vec3 cover=lid*(.78+.15*smoothstep(-.004,.006,d.y))*vColor;
        diffuseColor.rgb=mix(diffuseColor.rgb,cover,mask*smoothstep(line-.003,line,d.y));
        diffuseColor.rgb*=1.-mask*fold*.69;
      }
    #endif
    diffuseColor.rgb*=1.-.17*wet;
    float spill=0.;
    if(contactScale.w>0.&&max(abs(street.x-.5),abs(street.y-.5))<.498){
      vec3 field=textureLod(contact,street.xy,contactScale.w).rgb;
      diffuseColor.rgb*=1.-vec3(.49,.44,.39)*field.r;
      if(lamps>.002){
        vec2 halo=textureLod(contact,street.xy,0.).gb;
        spill=dot(mix(halo,field.gb,.31),vec2(1.,.23))*lamps*(.86+.48*night);
      }
    }
  `;
  const normalFragment=`
    #include <normal_fragment_begin>
    // Surface gradient in view space. Relief is in metres, positions in km.
    vec3 u=-dFdx(vViewPosition)*1000.,v=-dFdy(vViewPosition)*1000.;
    vec3 s=cross(v,normal),t=cross(normal,u);
    float det=dot(u,s);
    vec3 detail=(dFdx(relief)*s+dFdy(relief)*t)*sign(det)/max(1.e-9,abs(det));
    normal=normalize(normal-detail*min(1.,.32/max(.0001,length(detail))));
  `;
  const finish=`
    vec3 toEye=vViewPosition*mat3(viewMatrix);
    outgoingLight*=cloudLight(cameraPosition.xz-toEye.xz,localAir,center.z,night,clock);
    if(spill>.001){
      float facing=.67+.33*max(0.,dot(normal,normalize(vViewPosition)));
      outgoingLight+=vec3(1.,.39,.123)*spill*facing*(1.37*diffuseColor.rgb+vec3(.047,.042,.035));
    }
    #include <opaque_fragment>
    if(mirrorPass>.5){
      float h=-dot(vViewPosition,viewMatrix[1].xyz);
      gl_FragColor.a=clamp(1.-mirrorHeight/max(.00001,h),0.,1.);
    }
  `;
  return (poses,mode)=>{
    const prop=mode==='prop',far=mode==='far',textured=!prop&&!far;
    const {tex,uniforms}=ctx;
    const m=new T.MeshStandardMaterial({vertexColors:prop,roughness:.82,side:T.DoubleSide});
    if(prop)m.defines.CARGO=1;
    else if(far)m.defines.DISTANT=1;
    else{
      m.map=tex['town_'+mode];
      m.normalMap=tex['town_'+mode+'_surface'];
      m.normalScale.setScalar(.79);
    }
    m.name='市井 · '+mode;
    m.onBeforeCompile=shader=>{
      for(const k of ['lamps','night','center','clock','localAir','contact','contactCenter','contactScale','mirrorPass','mirrorHeight'])
        shader.uniforms[k]=uniforms[k];
      Object.assign(shader.uniforms,{poses,dyes:{value:dyes},grain:{value:tex.grain}});
      if(prop)shader.uniforms.linen={value:tex.town_cloth};
      if(textured){
        const measure=eyes[mode];
        shader.uniforms.eyes={value:new T.Vector4().fromArray(measure)};
        shader.uniforms.lid={value:new T.Color(measure[4])};
        shader.uniforms.mouth={value:new T.Vector3().fromArray(mouths[mode])};
      }
      shader.vertexShader=vs+shader.vertexShader
        .replace('#include <color_vertex>',colorVertex)
        .replace('#include <beginnormal_vertex>',normalVertex)
        .replace('#include <begin_vertex>',beginVertex);
      shader.fragmentShader=fs+shader.fragmentShader
        .replace('#include <color_fragment>',colorFragment)
        .replace('#include <roughnessmap_fragment>',`
          #ifdef USE_NORMALMAP
            vec3 packedSurface=texture2D(normalMap,vNormalMapUv).rgb;
            float roughnessFactor=clamp(packedSurface.b,.42,.96)-.14*wet;
          #else
            float roughnessFactor=roughness-.14*wet;
          #endif
        `)
        .replace('#include <normal_fragment_begin>',prop?normalFragment:'#include <normal_fragment_begin>')
        .replace('#include <normal_fragment_maps>',`
          #ifdef USE_NORMALMAP
            vec2 tilt=packedSurface.rg*2.-1.;
            vec3 detailN=vec3(tilt*normalScale,sqrt(max(.01,1.-dot(tilt,tilt))));
            normal=normalize(tbn*detailN);
          #endif
        `)
        .replace('#include <opaque_fragment>',finish);
    };
    return m;
  };
}
