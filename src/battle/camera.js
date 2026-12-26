// SPDX-License-Identifier: MPL-2.0
/* Tactical view and soldier inspection share one perspective camera. Input
 * uses CSS pixels and real time, independently of the simulation clock. */
function battleCamera(T,camera,focus,heightAt){
  'use strict';
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const smooth=(lo,hi,x)=>{const t=clamp((x-lo)/(hi-lo),0,1);return t*t*(3-2*t)};
  const keys=new Set(),taps=new Set(),pointer=new T.Vector2(),caster=new T.Raycaster();
  const cam={user:false,tracking:null,slot:0,clean:false,yaw:Math.PI/2,pitch:.46,dist:168};
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let width=1,height=1,zoom=null,flight=null,lift=1.8;
  const fitWidth=()=>Math.min(780,78+245/camera.aspect);
  const maxDistance=()=>Math.max(380,fitWidth());
  const ground=()=>heightAt(focus.x,focus.z);
  const minPitch=d=>-.27+.32*smooth(2,18,d)+.2*smooth(18,176,d)+.23*smooth(305,620,d);
  function place(){
    // A low portrait can be pulled back to a useful tactical angle and
    // pushed in again without destroying the player's chosen tilt.
    const d=cam.dist,pitch=Math.max(minPitch(d),cam.pitch),arm=Math.cos(pitch)*d;
    const x=focus.x-Math.sin(cam.yaw)*arm,z=focus.z-Math.cos(cam.yaw)*arm;
    let y=Math.max(focus.y+Math.sin(pitch)*d+clamp((d-4)*.16,0,2.2),heightAt(x,z)+1.2);
    // A low-angle pan over the lip of a ford or a ridge must keep the
    // subject in sight as well as keeping the eye above ground.
    if(pitch<.6){
      let clearance=y;
      for(let r=3;r<Math.min(arm,160);r+=5){
        const t=r/arm,h=heightAt(focus.x+t*(x-focus.x),focus.z+t*(z-focus.z));
        clearance=Math.max(clearance,focus.y+(h+.38-focus.y)/t);
      }
      y+=(clearance-y)*(1-smooth(.36,.6,pitch));
    }
    camera.position.set(x,y,z);
    camera.lookAt(focus);camera.updateMatrixWorld();
  }
  function locate(x,z){
    focus.x=clamp(x,-305,305);focus.z=clamp(z,-305,305);
    focus.y=ground()+lift;
  }
  function overview(){
    // Leave both flanks and the order bar in frame on tall/short screens.
    const narrow=clamp((1.18-camera.aspect)/.75,0,1);
    const rearMargin=clamp((840-height)/460,0,1);
    cam.pitch=(cam.deploymentView?.38:.34)+.62*narrow;
    cam.dist=Math.max(cam.deploymentView?282+39*rearMargin:156,fitWidth());
  }
  function resize(w,h){
    width=Math.max(w,1);height=Math.max(h,1);
    camera.aspect=width/height;camera.updateProjectionMatrix();
    if(!cam.user)overview();
    else cam.dist=Math.min(cam.dist,maxDistance());
    place();
  }
  function cancel(){
    keys.clear();taps.clear();zoom=flight=null;cam.held=false;
  }
  function home(side,deployment){
    cancel();
    cam.tracking=null;cam.user=false;cam.deploymentView=deployment;
    cam.yaw=side==='d'?-Math.PI/2:Math.PI/2;
    lift=1.8;locate(side==='d'?62:-62,0);overview();place();
  }
  function free(){
    if(cam.tracking){
      // Start a free move at the rider's eye level, including mid-orbit.
      lift=clamp(focus.y-ground(),.7,3.5);
      cam.tracking=null;
    }
    cam.user=true;flight=null;
    if(zoom)zoom.point=null;
  }
  function focusAt(x,z,distance,animate=false){
    free();zoom=null;
    const toPitch=distance?clamp(cam.pitch,.49,1.12):cam.pitch;
    const toDist=distance?Math.min(distance,maxDistance()):cam.dist;
    if(animate&&!reduced?.matches){
      flight={x:focus.x,z:focus.z,dist:cam.dist,pitch:cam.pitch,lift,
        toX:x,toZ:z,toDist,toPitch,t:0};
    }else{
      lift=1.8;cam.dist=toDist;cam.pitch=toPitch;locate(x,z);place();
    }
  }
  function ray(x,y){
    pointer.set(2*x/width-1,1-2*y/height);
    caster.setFromCamera(pointer,camera);
    return caster.ray;
  }
  // Clip the map at the focus altitude to the actual frustum. Projecting
  // the four screen corners would fail when the horizon enters the view.
  const vp=new T.Matrix4(),frustum=new T.Frustum();
  function footprint(){
    const y=ground(),edge=310;
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    let poly=[[-edge,-edge],[edge,-edge],[edge,edge],[-edge,edge]].map(([x,z])=>new T.Vector3(x,y,z));
    for(const plane of frustum.planes){
      if(!poly.length)break;
      const clipped=[];
      let from=poly[poly.length-1],a=plane.distanceToPoint(from);
      for(const to of poly){
        const b=plane.distanceToPoint(to);
        if((a<0)!==(b<0))clipped.push(from.clone().lerp(to,a/(a-b)));
        if(b>=0)clipped.push(to);
        from=to;a=b;
      }
      poly=clipped;
    }
    return poly;
  }
  // Find the first visible bank even when the eye and the target are
  // both below the world's zero plane. Never issue an order into the sky.
  function pick(x,y){
    const {origin:o,direction:v}=ray(x,y);
    const range=Math.min(1490,Math.hypot(o.x,o.z,o.y)+460);
    if(v.y>=0&&o.y>45)return null;
    const above=t=>o.y+t*v.y-heightAt(o.x+t*v.x,o.z+t*v.z);
    let lo=camera.near,hi=lo;
    for(;hi<range;){
      const gap=above(hi);
      if(gap<=0)break;
      lo=hi;hi+=clamp(gap*.65,.75,14);
    }
    if(hi>=range)return null;
    for(let i=0;i<15;i++){
      const mid=(hi+lo)*.5;
      if(above(mid)>0)lo=mid;else hi=mid;
    }
    const p=caster.ray.at(hi,new T.Vector3());
    return Math.abs(p.x)<=310&&Math.abs(p.z)<=310?p:null;
  }
  function anchor(x,y){
    if(cam.dist<7||ray(x,y).direction.y>-.14)return null;
    const p=pick(x,y);
    return p&&p.distanceTo(camera.position)<cam.dist*2.4?p:null;
  }
  // Move only on the horizontal plane. Re-project at the hit's original
  // altitude after each change to the eye height on sloping ground.
  function pin(point,x,y){
    let previous=Infinity;
    for(let i=0;i<6;i++){
      const {origin:o,direction:v}=ray(x,y);
      if(v.y>-.085)return false;
      const t=(point.y-o.y)/v.y;
      if(t<=0||t>cam.dist*3.3)return false;
      const dx=point.x-o.x-v.x*t,dz=point.z-o.z-v.z*t;
      const error=Math.hypot(dx,dz);
      if(error<.0002||error>=previous)break;
      previous=error;
      locate(focus.x+dx,focus.z+dz);place();
    }
    return true;
  }
  function pan(start,x,y,dx,dy){
    free();
    const ox=focus.x,oz=focus.z;
    if(start&&pin(start,x,y)){
      const limit=Math.hypot(dx,dy*2)*cam.dist*4/height;
      if(Math.hypot(focus.x-ox,focus.z-oz)<=limit)return start;
    }
    // Sky, horizon or ground-level inspection: use a bounded screen delta
    // so a near-horizontal ray cannot fling the camera across the field.
    const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),k=Math.max(4,cam.dist)*.98/height;
    const forward=dy/clamp(Math.sin(cam.pitch),.47,1);
    locate(ox+(c*dx+s*forward)*k,oz+(c*forward-s*dx)*k);place();
    return null;
  }
  function rotate(yaw,pitch){
    if(!yaw&&!pitch)return;
    cam.user=cam.manual=true;flight=null;
    if(zoom)zoom.point=null;
    cam.yaw+=yaw;
    if(pitch){
      const low=minPitch(cam.dist);
      cam.pitch=clamp(Math.max(low,cam.pitch)+pitch,low,1.48);
    }
    place();
  }
  function orbit(dx,dy){
    const rate=clamp(4.5/Math.min(width,height),.0032,.0095);
    rotate(-dx*rate,-dy*rate*.64);
  }
  function dolly(d,lock){
    const next=clamp(d,.82,maxDistance());
    if(next===cam.dist)return;
    cam.user=cam.manual=true;flight=null;
    cam.dist=next;place();
    if(lock?.point&&!cam.tracking)pin(lock.point,lock.x,lock.y);
  }
  function zoomBy(logDelta,x,y,instant=false){
    if(!logDelta)return;
    const locked=!cam.tracking&&x!=null&&y!=null;
    if(!zoom||zoom.tracking!==cam.tracking||locked!==zoom.locked||
      (locked&&Math.hypot(x-zoom.x,y-zoom.y)>2)){
      zoom={x,y,locked,point:locked?anchor(x,y):null,dist:zoom?.dist??cam.dist,tracking:cam.tracking};
    }
    zoom.dist=clamp(zoom.dist*Math.exp(logDelta),.82,maxDistance());
    if(instant||reduced?.matches){dolly(zoom.dist,zoom);zoom=null}
  }
  function wheel(e){
    const factor=e.deltaMode===1?16:e.deltaMode===2?height:1;
    const x=e.deltaX*factor,y=e.deltaY*factor;
    if(!e.ctrlKey&&(e.shiftKey||e.altKey||Math.abs(x)>Math.abs(y)*1.45)){
      orbit(clamp(e.shiftKey&&!x?y:x,-120,120),e.altKey?clamp(y,-120,120):0);
    }else{
      zoomBy(clamp(y*(e.ctrlKey?.0095:.0022),-.47,.47),e.clientX,e.clientY,e.ctrlKey);
    }
  }
  function pinch(a,b){
    if(a.span<18||b.span<18)return;
    const turn=a.angle-b.angle;
    rotate(Math.atan2(Math.sin(turn),Math.cos(turn)),(a.y-b.y)*clamp(2.4/height,.002,.005));
    zoomBy(Math.log(a.span/b.span),b.x,b.y,true);
  }
  const down=(...list)=>list.some(k=>keys.has(k)||taps.has(k))?1:0;
  function step(dt){
    if(cam.held&&cam.held!=='orbit')return;
    const rate=dt*(down('ShiftLeft','ShiftRight')?2.35:1);
    const dx=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
    const dz=down('KeyW','ArrowUp')-down('KeyS','ArrowDown');
    const spin=down('KeyQ')-down('KeyE'),tilt=down('PageUp')-down('PageDown');
    const pull=down('Minus','NumpadSubtract')-down('Equal','NumpadAdd');
    taps.clear();
    if(spin||tilt)rotate(spin*1.64*rate,tilt*1.02*rate);
    if(dx||dz){
      free();
      const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw);
      const k=rate*Math.max(1.9*Math.sqrt(cam.dist),.78*cam.dist)/Math.hypot(dx,dz);
      locate(focus.x+(s*dz-c*dx)*k,focus.z+(c*dz+s*dx)*k);
    }
    if(pull)zoomBy(rate*pull*1.78,null,null,true);
    if(zoom){
      const offset=Math.log(zoom.dist/cam.dist);
      if(Math.abs(offset)<.0004){dolly(zoom.dist,zoom);zoom=null}
      else dolly(cam.dist*Math.exp(offset*(1-Math.exp(-dt*27))),zoom);
    }
    if(flight){
      const f=flight;
      f.t=Math.min(1,f.t+dt/.27);
      const t=smooth(0,1,f.t);
      lift=f.lift+(1.8-f.lift)*t;
      cam.pitch=f.pitch+(f.toPitch-f.pitch)*t;
      cam.dist=f.dist+(f.toDist-f.dist)*t;
      locate(f.x+(f.toX-f.x)*t,f.z+(f.toZ-f.z)*t);
      if(f.t===1)flight=null;
    }
    if(!cam.tracking)focus.y=ground()+lift;
  }
  return Object.assign(cam,{place,resize,home,overview,cancel,pick,footprint,anchor,pan,orbit,pinch,wheel,zoomBy,focusAt,step,free,
    key(code,pressed){
      if(pressed){
        // A quick tap at low frame rates can begin and end between draws.
        if(!keys.has(code))taps.add(code);
        keys.add(code);
      }else keys.delete(code);
    },
    hold(value){cam.held=value;if(value){flight=zoom=null;taps.clear()}}
  });
}
if(typeof module!=='undefined')module.exports={battleCamera};
