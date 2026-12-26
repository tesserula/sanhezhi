// SPDX-License-Identifier: MPL-2.0

/* Low plants only resolve at inspection scale. One four-float record per
 * tuft, sorted by patch, lets the GPU cull entire valleys in a single test. */
(function(root,T){
  'use strict';
  const {noise,random,clamp,smooth}=HanWorld;
  function install(ctx){
    const {scene,geo,uniforms,view}=ctx;
    const rnd=random(1069),group=new T.Group();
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
    const visibility={value:1};
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    if(ctx.game.liveLand)mat.defines={LIVE_TOWN:1};
    mat.onBeforeCompile=sh=>{
      Object.assign(sh.uniforms,uniforms,{visibility});
      sh.vertexShader=`attribute vec4 clump;
        uniform float visibility,clock,summer,autumn,winter;
        #ifdef LIVE_TOWN
          uniform sampler2D sheet;
          uniform vec4 frame;
        #endif
        varying float tuft;
        `+sh.vertexShader.replace('#include <color_vertex>',`
          #include <color_vertex>
          vec2 p=clump.xz;
          float phase=fract(p.x*3.13+p.y*1.79);
          float s=sin(p.x*.428+p.y*.244);
          float herb=.5+.45*s;
          vec3 tint=mix(vec3(.223,.181,.066),vec3(.061,.124,.037),herb);
          tint*=vec3(1.-summer*.17,1.+summer*.21,1.);
          tint=mix(tint,vec3(.343,.198,.066),autumn*.72);
          tint=mix(tint,vec3(.384,.349,.261),winter);
          tuft=position.y;
          vColor.xyz*=tint*(.76+.64*phase);
          if(color.r>2.)vColor.xyz=phase<.137?vec3(.83,.695,.497):tint*1.62;
        `).replace('#include <begin_vertex>',`
          #include <begin_vertex>
          float a=6.283*phase;
          vec2 swing=vec2(sin(a),cos(a));
          vec2 offset=mat2(swing.y,swing.x,-swing.x,swing.y)*position.xz;
          offset.x+=.16*position.y*position.y*sin(clock*2.55+.37*p.x+.39*p.y);
          transformed.xz=clump.xz+clump.w*offset*visibility;
          transformed.y=clump.y-.085+clump.w*position.y*visibility*(1.+summer*.29-.51*winter);
          #ifdef LIVE_TOWN
            // The ground sheet changes on construction or demolition.
            // Hide only covered tufts, without rebuilding the grass chunks.
            vec2 site=((modelMatrix*vec4(clump.xyz,1.)).xz-frame.xy)*frame.z;
            if(max(abs(site.x),abs(site.y))<.499&&texture2D(sheet,site+.5).b>.5)
              transformed=clump.xyz;
          #endif
        `);
      sh.fragmentShader='varying float tuft;\n'+sh.fragmentShader.replace('#include <normal_fragment_begin>',`
          #include <normal_fragment_begin>
          normal=normalize(vNormal);
        `).replace('#include <opaque_fragment>',`
          outgoingLight+=diffuseColor.rgb*(.079+.104*tuft);
          #include <opaque_fragment>
        `);
    };
    const pos=[],norm=[],rgb=[];
    for(let i=0;i<6;i++){
      const a=i*2.3999,c=Math.cos(a),s=Math.sin(a),w=.053+rnd()*.081;
      const d=.13+rnd()*.27,h=.54+rnd()*.54,r=d*(1.25+rnd()*.85);
      pos.push(c*d-s*w,0,s*d+c*w,c*d+s*w,0,s*d-c*w,c*r,h,s*r);
      norm.push(c*.37,.84,s*.37,c*.37,.84,s*.37,c*.3,.94,s*.3);
      rgb.push(.41,.49,.51,.37,.39,.33,1.32,1.41,1.22);
    }
    pos.push(-.05,.83,0,.07,.82,0,0,.93,0);
    norm.push(.2,1,.14,.2,1,.14,.2,1,.14);
    rgb.push(3,1,1,3,1,1,3,1,1);
    const vert=new T.Float32BufferAttribute(pos,3),nrm=new T.Float32BufferAttribute(norm,3),col=new T.Float32BufferAttribute(rgb,3);

    const chunks=new Map(),stride=.12;
    function create(i,j){
      const x0=i*stride,z0=j*stride,y0=geo.surface(x0,z0);
      const t=geo.nearest(x0,z0),rng=random(37019+i*1376251+j*53017);
      if(y0<.001||geo.townDistance(t,x0+.06,z0+.06)<-.108)return null;
      const a=[];
      for(let l=0;l<1757;l++){
        const x=x0+rng()*stride,z=z0+rng()*stride;
        const edge=geo.townDistance(t,x,z);
        const moat=ctx.cities.plans[t.id].moat;
        if(edge<(moat?.029+moat*.001:.007))continue;
        const dx=(x-x0)*1000,dz=(z-z0)*1000;
        const p=geo.road(x,z,.015);
        if(p&&p.distance<.0053)continue;
        const water=geo.shore(x,z);
        if(water<.00159)continue;
        const coastGap=coastClearance(x,z);
        if(coastGap<1.08)continue;
        const herbs=noise(x*54,z*61)*.52+noise(dx*.18,dz*.17)*.29+noise(dx*.4,dz*.39)*.17;
        const margin=p?1-smooth(.006,.015,p.distance):0;
        const bank=1-smooth(.003,.016,water);
        const patch=clamp(herbs+.25+margin*.62+bank*.85+(edge<.016?.51:0),0,1);
        if(rng()>patch)continue;
        const y=(geo.surface(x,z)-y0)*1000-.033;
        for(let k=0;k<2+patch*4;k++){
          a.push(dx+(rng()-.5)*2.75,y,dz+(rng()-.5)*2.73,(.41+rng()*.53)*(.73+patch*.45+bank*.95+margin*.17));
        }
      }
      if(!a.length)return null;
      const g=new T.InstancedBufferGeometry();
      g.setAttribute('position',vert);g.setAttribute('normal',nrm);g.setAttribute('color',col);
      g.setAttribute('clump',new T.InstancedBufferAttribute(new Float32Array(a),4));
      g.instanceCount=a.length/4;
      g.boundingSphere=new T.Sphere(new T.Vector3(60,0,60),105);
      const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;
      mesh.position.set(x0,y0,z0);mesh.scale.setScalar(.001);group.add(mesh);
      return mesh;
    }
    return {tick(){
      visibility.value=1-smooth(.235,.684,view.width);
      group.visible=visibility.value>.04;
      if(!group.visible)return;
      const set=new Set(),r=clamp(view.width*.79,.183,.336);
      const x=view.x+Math.sin(view.yaw)*.19*view.width,z=view.z+Math.cos(view.yaw)*.19*view.width;
      for(let j=Math.floor((z-r)/stride);j<=Math.floor((z+r)/stride);j++){
        for(let i=Math.floor((x-r)/stride);i<=Math.floor((x+r)/stride);i++){
          if(Math.hypot((i+.5)*stride-x,(j+.5)*stride-z)>r+.06)continue;
          const key=j*36000+i;
          set.add(key);
          if(!chunks.has(key))chunks.set(key,create(i,j));
          const mesh=chunks.get(key);
          if(mesh)mesh.visible=true;
        }
      }
      for(const [key,mesh] of chunks){
        if(set.has(key))continue;
        if(mesh)mesh.visible=false;
        if(chunks.size>57){
          if(mesh){mesh.geometry.dispose();group.remove(mesh)}
          chunks.delete(key);
        }
      }
    }};
  }
  root.HanGrasses={install};
})(window,THREE);
