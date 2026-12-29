// SPDX-License-Identifier: MPL-2.0
(function(root,T){
  'use strict';
  const {cast,extras}=HanTownsfolk;
  const B=HanGait.bone,columns=HanGait.count*3;
  const pack=cast.length,umbrella=pack+4,cash=pack+7;
  const wares={};
  extras.forEach((prop,i)=>{if(prop.goods)wares[prop.goods]=pack+i});
  function fit(who){
    const {look,width,height,speed,seed}=who,{task}=look;
    if(task==='cart'||task==='plough'){
      const [x,y,z]=HanGait.handles[task];
      look.handle=[x/width,y/height,z/height];
    }
    who.stride=HanGait.stride(speed,height,look,seed);
    return who;
  }
  function resident(...args){return fit(HanTownsfolk.resident(...args))}
  function traveller(...args){return fit(HanTownsfolk.traveller(...args))}
  function wardrobe(ctx){
    const {fabric,Accessory}=hanBaskets(T);
    const gear=hanCargo(B,fabric,HanGait.grips),cache=new Map();
    function geometry(id,level){
      if(id<pack)return ctx.models[id].meshes[level];
      const key=id*5+level;
      if(cache.has(key))return cache.get(key);
      const d=new Accessory(level),look=extras[id-pack];
      if(look.umbrella)gear.umbrella(d);
      else gear.props(d,look);
      const mesh=d.finish();mesh.name=look.name+' · '+level;
      cache.set(key,mesh);return mesh;
    }
    return {geometry,material:hanDyes(T,ctx),rig:HanGait.rig(T)};
  }
  function texture(rows){
    const t=new T.DataTexture(new Float32Array(columns*4*rows),columns,rows,T.RGBAFormat,T.FloatType);
    t.name='行人关节';t.needsUpdate=true;return t;
  }
  function walkers(ctx,group,capacity,street=false){
    const kit=ctx.townsfolk??=wardrobe(ctx);
    const actors=new Map(),poses={value:null};
    const materials=new Map();
    function material(id,level){
      const mode=id>=pack?'prop':level>1?'far':cast[id].key;
      if(!materials.has(mode))materials.set(mode,kit.material(poses,mode));
      return materials.get(mode);
    }
    const dummy=new T.Object3D(),eye=new T.Matrix4(),v=new T.Vector3(),data=new T.Color();
    let rows=0,shadow,owner,enabled=false,focal,ratioX,ratioY,vertical;
    function release(){poses.value?.dispose();for(const m of materials.values())m.dispose()}
    function batch(geometry,mat,n){
      const mesh=new T.InstancedMesh(geometry,mat,Math.max(n,1));
      mesh.name='行人 · '+geometry.name;
      mesh.userData.shared=true;mesh.frustumCulled=false;mesh.count=0;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      if(mat.isMeshStandardMaterial){
        ctx.mirror.moving?.(mesh);mesh.receiveShadow=true;
        // A group owns the pose texture and material. Geometry is shared by
        // all towns, docks and countryside sites until the world is retired.
        if(!owner){owner=mesh;mesh.addEventListener('dispose',release)}
      }
      group.add(mesh);
      return mesh;
    }
    function draw(id,level,who,row){
      const key=id*5+level;
      let mesh=actors.get(key);
      if(!mesh){
        // Allocate small near batches, reserving the full capacity only at
        // the last level where the entire district may enter the frame.
        mesh=batch(kit.geometry(id,level),material(id,level),Math.min(capacity,[8,16,32,64,128][level]));
        actors.set(key,mesh);
      }
      if(mesh.count===mesh.instanceMatrix.count){
        const prev=mesh;
        mesh=batch(prev.geometry,prev.material,prev.count*2);
        mesh.instanceMatrix.array.set(prev.instanceMatrix.array);
        mesh.setColorAt(0,data);mesh.instanceColor.array.set(prev.instanceColor.array);
        mesh.count=prev.count;
        actors.set(key,mesh);
        if(prev===owner){
          prev.removeEventListener('dispose',release);
          owner=mesh;owner.addEventListener('dispose',release);
        }
        prev.removeFromParent();prev.dispose();
      }
      mesh.setMatrixAt(mesh.count,dummy.matrix);
      // One per-instance triplet is enough for the animation row, fabric
      // swatch, eye closure, jaw motion and grip bits, including a parasol.
      const dye=id>=pack&&extras[id-pack].goods?who.look.ware.dye:who.dye;
      data.r=row;data.g=dye+who.blink*.5;
      data.b=who.grip+(level===0?(who.look.social?.speak||0)*.5:0);
      mesh.setColorAt(mesh.count++,data);
    }
    function begin(visible){
      enabled=visible;
      for(const m of actors.values()){m.visible=false;m.count=0}
      if(shadow){shadow.visible=false;shadow.count=0}
      rows=0;
      if(!visible)return;
      group.updateWorldMatrix(true,false);
      eye.multiplyMatrices(ctx.cam.matrixWorldInverse,group.matrixWorld);
      vertical=Math.hypot(...eye.elements.slice(4,7));
      const p=ctx.cam.projectionMatrix.elements;
      ratioX=1.22/p[0];ratioY=1.44/p[5];
      focal=.5*ctx.canvas.height*p[5]*1.73*vertical;
    }
    function person(who,x,y,z,yaw,cycle,time,activity=1,covered=false,boards=false){
      if(!enabled)return;
      v.set(x,y+.86*who.height,z).applyMatrix4(eye);
      // Include the puddle reflection's guard band and the height of a pole.
      const depth=-v.z,pad=vertical*1.95;
      if(depth+pad<ctx.cam.near||depth-pad>ctx.scene.fog.far||
        Math.abs(v.x)>depth*ratioX+pad||Math.abs(v.y)>depth*ratioY+pad*2)return;
      if(street&&ctx.streetSound.active)ctx.streetSound.person(who,cycle,activity,
        v.x/vertical,v.y/vertical,depth/vertical,boards);
      const px=focal*who.height/Math.max(depth,.0001);
      const level=px>232?0:px>88?1:px>34?2:px>11?3:4;
      if(!poses.value||rows>=poses.value.image.height){
        const old=poses.value;
        poses.value=texture(old?old.image.height*2:Math.min(32,Math.max(1,capacity)));
        if(old){poses.value.image.data.set(old.image.data);old.dispose()}
      }
      who.blink=level===0?HanGait.blink(time,who.seed):0;
      // Five bits per hand allow the fingers to close around a cord over
      // several frames. Reserve the next bit for shade under a parasol.
      const look=who.look,both=look.porter||look.handle;
      const left=both||look.market?31:Math.round(31*(look.social?.left.curl||0));
      const right=both||covered||look.yoke?31:Math.round(31*(look.social?.right.curl||0));
      who.grip=left+(right<<5)+(covered?1024:0);
      kit.rig.pose(who.look,cycle,who.stride,time,who.seed,covered,activity,ctx.models[who.kind].contact);
      kit.rig.pack(poses.value.image.data,rows*columns*4);
      // The step length is measured in body heights. Vary only the lateral
      // build or the planted foot will slide on taller or broader people.
      dummy.position.set(x,y,z);dummy.rotation.y=yaw;dummy.scale.set(who.width,who.height,who.height);
      dummy.updateMatrix();
      draw(who.kind,level,who,rows);
      if(who.gear!=null&&px>7)draw(who.gear,Math.min(3,level),who,rows);
      if(covered)draw(umbrella,Math.min(3,level),who,rows);
      if(px>44&&who.look.social?.goods)draw(wares[who.look.ware.item],level,who,rows);
      if(px>70&&who.look.social?.cash)draw(cash,level,who,rows);
      if(px>21){
        if(!shadow){
          const patch=hanFootfall(T,ctx,poses);
          shadow=batch(patch.geometry,patch.material,capacity);
          shadow.userData.shared=false;shadow.userData.privateMaterial=true;
        }
        shadow.setMatrixAt(shadow.count,dummy.matrix);
        data.r=rows;
        data.g=(who.look.female||who.look.long?1.5:.5)+(who.look.grade||0);
        data.b=(covered?1:0)+(who.look.market?4:who.gear==null?0:2<<(who.gear-pack));
        shadow.setColorAt(shadow.count++,data);
      }
      rows++;
    }
    function finish(){
      if(rows)poses.value.needsUpdate=true;
      for(const m of actors.values()){
        m.visible=m.count>0;
        if(!m.visible)continue;
        m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;
      }
      if(shadow?.count){shadow.visible=true;shadow.instanceMatrix.needsUpdate=true;shadow.instanceColor.needsUpdate=true}
    }
    return {begin,person,finish};
  }
  root.HanPeople={resident,traveller,walkers};
})(window,THREE);
