/* River works. All lengths in the construction routines are metres.
 * Landing points are computed from road / river intersections. */
(function(root,T){
  'use strict';
  const {Batch,tone}=HanArt;
  const {random,noise,clamp,mix}=HanWorld;
  const timber=0x725039,beam=0x523b2a,baseStone=0x918475;

  function crossing(ctx,o,index,boats){
    const rand=random(6311*index+182),group=new T.Group(),b=new Batch(),geo=ctx.geo;
    const baseline=geo.surface(o.x,o.z);
    group.position.set(o.x,baseline,o.z);group.scale.setScalar(.001);group.name=o.ferry?'津渡':'梁桥';
    const span=o.span*1000,ux=Math.sin(o.angle),uz=Math.cos(o.angle);
    const high=d=>1000*geo.surface(o.x+ux*d*.001,o.z+uz*d*.001)-1000*baseline;
    const plank=(z,y,d,w)=>{
      b.box(0,y-.37,z,w,.39,d,tone(0x977353,.87+rand()*.23),3);
      for(const k of [-1,1]){
        const u=(w*.5-.28)*k;
        b.box(u,y-.68,z,.36,.43,d+.082,beam,3);
        b.box(u,y+.99,z,.16,.17,d+.117,timber,3);
        b.box(u,y+.47,z,.12,.14,d+.117,0x775539,3);
        for(const h of [-1,0,1])b.post(u,y-.23,z+h*d*.33,.145,1.52,beam,6,.11,3);
      }
    };
    if(!o.ferry){
      const half=span*.5+9.5,n=Math.ceil(half*2/7.1),step=half*2/n,w=span>70?8.53:6.77;
      b.place(0,0,0,o.angle);
      for(let i=0;i<n;i++){
        const z=-half+step*(i+.5),rel=1-Math.pow(z/half,2.);
        const h=.39+high(z)+rel*3.16;
        plank(z,h,step+.085,w);
        b.box(0,h-.73,z,w+.53,.51,.62,beam,3);
        for(const sign of [-1,1]){
          const x=sign*w*.39;
          b.post(x,-4.94+high(z),z,.394,4.93+h-high(z),timber,8,.312,3);
          b.beam([x,h-.74,z],[x*.47,h-2.67,z],.16,beam,3);
          if(i%3===0)b.box(sign*(w/2-.27),h+1.11,z,.36,.33,.36,0xb48650);
        }
      }
      for(const side of [-1,1]){
        const end=side*(half+2.6);
        b.box(0,high(end)-.46,end,w+.32,.95,5.32,baseStone,1);
        for(const c of [-1,1]){
          b.post(c*(w*.5-.2),high(end),end,.39,1.76,0x746d5a,7,.29,1);
          b.box(c*(w*.5-.2),high(end)+1.68,end,.75,.26,.72,0xa08b71,1);
        }
      }
    }else{
      for(const side of [-1,1]){
        const d=side*span*.5,ang=side===-1?o.angle:o.angle+Math.PI;
        const p=o.x+d*ux*.001,q=o.z+d*uz*.001,h=high(d);
        b.place(d*ux,h,d*uz,ang);
        b.box(0,.25,8.64,7.21,.61,28.22,0x886443,3);
        b.box(0,.24,22,26.71,.64,6.63,0xa57e59,3);
        for(const j of [-1,1]){
          for(let i=0;i<6;i++)b.post(j*3.17,-4,i*4.11-1,.29,5.44,timber,7,.22);
          for(let i=0;i<4;i++)b.post(j*(3+i*3.17),-4,23.46,.27,5.27,beam,7,.21);
        }
        b.box(-14.4,.36,-16.6,18.4,4.6,8.3,0xc3a588,4);
        HanCities.roof(b,-14.4,4.94,-16.6,21,10.48,3.43,0x454542,1);
        for(let k=0;k<8;k++)b.box(-18+k*1.6,.07,-12.32,1.2,2.45,.18,0x553d27,3);
        const ship=new T.Mesh(boats[side>0?1:0],ctx.mat);
        ship.castShadow=true;ship.receiveShadow=true;ship.userData.shared=true;
        const x=ux*(d-29*side),z=uz*(d-29*side);
        ship.rotation.y=o.bearing;
        ship.position.set(x,high(d-29*side)-2.11,z);ship.scale.setScalar(1.29);
        group.add(ship);
      }
    }
    b.mesh(group,ctx.mat);ctx.scene.add(group);
    return group;
  }

  function install(ctx){
    const {scene,geo,view}=ctx;
    const boats=[false,true].map(large=>{const b=new Batch();HanTraffic.junk(b,large);return b.geometry()});
    const cache=new Map();
    const flotilla=new T.Group();scene.add(flotilla);
    const ships=[];
    let last='';
    function shipping(time){
      const {x,z,width}=view;
      flotilla.visible=width<10.9;
      if(!flotilla.visible)return;
      const near=geo.river(x,z,2.01);
      if(!near){flotilla.visible=false;return}
      const line=near.line;
      const key=line.id+'-'+Math.round(near.s*1.72);
      if(last!==key){
        last=key;
        for(const ship of ships)flotilla.remove(ship);
        ships.length=0;
        for(let i=Math.max(0,Math.floor(near.s*4)-13);i<=Math.ceil(near.s*4)+13;i++){
          const rand=random(i*7937+line.id*1039);
          if(rand()<.36)continue;
          const n=rand()>.64?3:1;
          const side=rand()<.5?-1:1,offset=side*(.16+.15*rand());
          const s=i/4+rand()*.15,speed=side*(.0011+rand()*.00084);
          for(let j=0;j<n;j++){
            const ship=new T.Mesh(boats[j===0?1:0],ctx.mat);
            ship.castShadow=true;ship.receiveShadow=true;
            ship.userData={s:s+j*.048,offset:offset+(rand()-.5)*.047,speed};
            ship.scale.setScalar(j?.00104:.00155);
            flotilla.add(ship);ships.push(ship);
          }
        }
      }
      for(const ship of ships){
        const {s,offset,speed}=ship.userData,v=line.sample(s+speed*(time%127-63.5));
        const px=v.x+Math.cos(v.angle)*offset*v.width,pz=v.z-Math.sin(v.angle)*offset*v.width;
        const close=Math.hypot(px-x,pz-z)<Math.max(1.3,width*1.67);
        ship.visible=close&&v.s>.043&&v.s<line.total-.043;
        if(!ship.visible)continue;
        for(const w of geo.crossings)if(w.riverId===line.id&&!w.ferry&&Math.abs(w.at-v.s)<.023){ship.visible=false;break}
        ship.rotation.y=v.angle+(speed<0?Math.PI:0);ship.rotation.z=.029*Math.sin(time*.97+s*1.33);
        ship.position.set(px,geo.surface(px,pz)-geo.exaggeration*.00188+.00024+.000082*Math.sin(time*1.41+s*24),pz);
      }
    }
    function update(time){
      const {x,z,width}=view;
      const visible=new Set();
      if(width<16)for(let i=0;i<geo.crossings.length;i++){
        const o=geo.crossings[i];
        if(Math.hypot(o.x-x,o.z-z)>width*1.86+.7*o.span)continue;
        if(!cache.has(i)){
          cache.set(i,crossing(ctx,o,i,boats));ctx.renderer.shadowMap.needsUpdate=true;
        }
        const g=cache.get(i);
        g.position.y=geo.surface(o.x,o.z);g.visible=true;visible.add(i);
      }
      for(const [id,g] of cache)if(!visible.has(id)){
        g.visible=false;
        if(cache.size>16){HanCities.clearGroup(g);cache.delete(id)}
      }
      shipping(time);
    }
    return {update,boats};
  }
  root.HanBanks={install};

})(window,THREE);
