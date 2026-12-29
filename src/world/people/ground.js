// SPDX-License-Identifier: MPL-2.0
// Project the animated pose onto the local walking plane. A single patch
// per person takes the union of the shadows, so crossed legs don't accumulate
// black edges. This leaves the cached city and terrain shadow map untouched.
function hanFootfall(T,ctx,poses){
  'use strict';
  const geometry=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  geometry.name='足影';
  const links=`
    varying vec2 p;
    varying vec4 headBody,elbows,hands,knees,soles,shoes,coverage,softness;
    varying vec4 baggage,second;
  `;
  const material=new T.ShaderMaterial({
    name:'衣影',transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{poses,sun:ctx.uniforms.sunlight,air:ctx.uniforms.localAir,mirror:ctx.uniforms.mirrorPass,
      night:ctx.uniforms.night,...T.UniformsUtils.clone(T.UniformsLib.fog)},
    fog:true,
    vertexShader:`
      uniform vec3 sun;
      uniform float mirror;
      uniform highp sampler2D poses;
      ${links}
      vec2 slope;
      float grade;
      #include <fog_pars_vertex>
      vec3 joint(int id,vec3 point){
        ivec2 t=ivec2(3*id,int(instanceColor.x));
        return vec4(point,1.)*mat3x4(texelFetch(poses,t,0),texelFetch(poses,t+ivec2(1,0),0),texelFetch(poses,t+ivec2(2,0),0));
      }
      vec2 ground(vec3 v){return v.xz+slope*(v.y-v.z*grade);}
      vec4 load(int id,vec3 at,float r){return vec4(ground(joint(id,at)),r,.12);}
      void main(){
        mat3 basis=mat3(modelMatrix*instanceMatrix);
        vec2 solar=vec2(dot(sun,normalize(basis[0])),dot(sun,normalize(basis[2])));
        slope=-solar/max(.325,sun.y)*vec2(length(basis[1])/length(basis[0]),1.);
        grade=fract(instanceColor.y)-.5;
        slope/=max(.59,1.+slope.y*grade);
        vec2 axis=normalize(slope+vec2(.0001,.0));
        int flags=int(instanceColor.z);
        bool parasol=(flags&1)!=0;
        float end=parasol?2.25:1.81;
        float radius=(flags&8)!=0?1.53:1.13;
        p=(axis*position.z+vec2(axis.y,-axis.x)*position.x)*radius+slope*(.5+.5*position.z)*end;
        vec4 mvPosition=modelViewMatrix*instanceMatrix*vec4(p.x,.009+grade*p.y,p.y,1.);
        gl_Position=projectionMatrix*mvPosition;
        if(mirror>.5)gl_Position=vec4(2.,2.,2.,1.);
        #include <fog_vertex>
        vec3 a=joint(9,vec3(-.092,0.,.061)),b=joint(10,vec3(.092,0.,.061));
        headBody=vec4(ground(joint(2,vec3(0.,1.611,.019))),ground(joint(0,vec3(0.,.838,0.))));
        elbows=vec4(ground(joint(11,vec3(-.2,1.076,0.))),ground(joint(12,vec3(.2,1.076,0.))));
        hands=vec4(ground(joint(15,vec3(-.2,.745,0.))),ground(joint(16,vec3(.2,.745,0.))));
        knees=vec4(ground(joint(7,vec3(-.092,.466,0.))),ground(joint(8,vec3(.092,.466,0.))));
        soles=vec4(ground(a),ground(b));
        shoes=vec4(a.xz,b.xz);
        softness=vec4(a.y-grade*a.z,b.y-grade*b.z,floor(instanceColor.y),length(slope));
        coverage=vec4(ground(joint(18,vec3(0.,1.143,0.))),float(parasol),sun.y);
        baggage=second=vec4(0.);
        if((flags&2)!=0)baggage=load(17,vec3(0.,1.13,-.327),.235);
        if((flags&4)!=0)baggage=load(19,vec3(-.042,-.27,0.),.172);
        if((flags&8)!=0){
          baggage=load(20,vec3(.158,.51,-.92),.234);
          second=load(21,vec3(.158,.51,.92),.234);
        }
        if((flags&16)!=0)baggage=load(1,vec3(0.,1.19,.286),.18);
      }`,
    fragmentShader:`
      uniform vec4 air;
      uniform float night;
      ${links}
      #include <fog_pars_fragment>
      float limb(vec2 a,vec2 b,float radius,float blur){
        vec2 d=b-a;
        vec2 v=p-a-d*clamp(dot(p-a,d)/max(dot(d,d),.00001),0.,1.);
        return 1.-smoothstep(radius-blur,radius+blur,length(v));
      }
      float contact(vec2 centre,float y){
        vec2 v=(p-centre)*vec2(1.,.56);
        return exp(-dot(v,v)*63.)*(1.-smoothstep(.0,.162,y));
      }
      void main(){
        float foot=max(contact(shoes.xy,softness.x),contact(shoes.zw,softness.y));
        float under=.35*exp(-dot(p,p)*7.);
        vec2 shoulder=mix(headBody.xy,headBody.zw,.314);
        bool skirt=softness.z>.5;
        float shade=limb(headBody.xy,shoulder,.115,.145);
        shade=max(shade,limb(shoulder,headBody.zw,.187,.124));
        shade=max(shade,limb(shoulder,elbows.xy,.097,.111));
        shade=max(shade,limb(shoulder,elbows.zw,.097,.111));
        shade=max(shade,limb(elbows.xy,hands.xy,.084,.098));
        shade=max(shade,limb(elbows.zw,hands.zw,.084,.098));
        shade=max(shade,limb(headBody.zw,knees.xy,skirt?.18:.106,.084));
        shade=max(shade,limb(headBody.zw,knees.zw,skirt?.18:.106,.084));
        shade=max(shade,limb(knees.xy,soles.xy,.065,.058));
        shade=max(shade,limb(knees.zw,soles.zw,.065,.058));
        if(coverage.z>.5)shade=max(shade,1.-smoothstep(.49,.796,length(p-coverage.xy)));
        if(baggage.z>0.)shade=max(shade,1.-smoothstep(baggage.z-.091,baggage.z+.12,length(p-baggage.xy)));
        if(second.z>0.)shade=max(shade,1.-smoothstep(second.z-.091,second.z+.12,length(p-second.xy)));
        float sun=smoothstep(.02,.24,coverage.w)*(1.-.75*air.x)*(1.-.87*air.y)*(1.-.94*night);
        float opacity=1.-(1.-.64*foot)*(1.-under)*(1.-.48*shade*sun);
        if(opacity<.007)discard;
        gl_FragColor=vec4(.006,.005,.009,opacity);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  return {geometry,material};
}
