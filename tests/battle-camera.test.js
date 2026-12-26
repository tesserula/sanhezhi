// SPDX-License-Identifier: MPL-2.0
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../vendor/three.min.js');
const {battleCamera}=require('../src/battle/camera.js');
const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`);
function field(ground=()=>0,w=1280,h=800){
  const camera=new T.PerspectiveCamera(52,w/h,.35,1500);
  const focus=new T.Vector3(),nav=battleCamera(T,camera,focus,ground);
  nav.resize(w,h);nav.home('a',true);
  const render=(n=1,fps=60)=>{
    for(let i=0;i<n;i++){nav.step(1/fps);nav.place()}
  };
  const project=p=>{
    const v=p.clone().project(camera);
    return {x:(1+v.x)*w/2,y:(1-v.y)*h/2};
  };
  return {camera,focus,nav,render,project};
}
test('全景和防守方镜头相向，竖屏展开两翼',()=>{
  const {nav,focus}=field();
  const start=focus.clone(),d=nav.dist;
  nav.home('d',true);
  close(focus.x,-start.x);close(nav.yaw,-Math.PI/2);
  nav.resize(390,844);
  assert.ok(nav.dist>d*1.8&&nav.pitch>.8);
  nav.home('a',true);
  close(nav.yaw,Math.PI/2);
  for(const [x,z] of [[-60,100],[-60,-100],[125,95],[125,-95]]){
    const p=nav.footprint();
    assert.ok(p.length>=3);
    assert.ok(p.every((v,i)=>{
      const b=p[(i+1)%p.length];
      return (b.x-v.x)*(z-v.z)-(b.z-v.z)*(x-v.x)>=-.001;
    }));
  }
});
test('屏幕拾取命中零平面以下的河床，天空和战场外无军令落点',()=>{
  const {nav,focus,camera,project}=field(()=>-8);
  nav.dist=6;nav.pitch=.18;nav.focusAt(-44,51);
  assert.ok(camera.position.y<0);
  const hit=nav.pick(640,680);
  close(hit.y,-8,.0001);close(project(hit).y,680);
  assert.equal(nav.pick(640,2),null);
  nav.focusAt(303,0);
  assert.equal(nav.pick(640,380),null);
  close(focus.x,303);
});
test('平移抓住坡面的落点，换方向后对准鼠标缩放并能反向还原',()=>{
  const surface=(x,z)=>.08*x+.035*z+Math.sin(z*.043)-4;
  const {nav,project,render,focus}=field(surface);
  nav.pitch=.6;nav.dist=138;nav.yaw=-.57;nav.focusAt(40,50);
  const a=nav.anchor(564,498);assert.ok(a);
  nav.pan(a,716,544,152,46);
  close(project(a).x,716,.05);close(project(a).y,544,.05);
  close(focus.y,surface(focus.x,focus.z)+1.8);
  nav.orbit(-208,-51);
  const b=nav.anchor(902,514),f=focus.clone();
  nav.wheel({deltaX:0,deltaY:-120,deltaMode:0,clientX:902,clientY:514});
  render(40);
  close(project(b).x,902,.05);close(project(b).y,514,.05);
  nav.wheel({deltaX:0,deltaY:120,deltaMode:0,clientX:902,clientY:514});
  render(40);
  close(nav.dist,138);close(focus.distanceTo(f),0,.002);
});
test('横向滑动只转镜，滚轮按实际位移而非事件个数变焦',()=>{
  const a=field(),b=field(),c=field();
  const d=a.nav.dist,yaw=a.nav.yaw;
  a.nav.wheel({deltaX:26,deltaY:0,deltaMode:0});a.render();
  close(a.nav.dist,d);assert.ok(a.nav.yaw<yaw);
  for(let i=0;i<48;i++){a.nav.wheel({deltaX:0,deltaY:-1,deltaMode:0});a.render()}
  b.nav.wheel({deltaX:0,deltaY:-48,deltaMode:0});
  c.nav.wheel({deltaX:0,deltaY:-3,deltaMode:1});
  for(const f of [a,b,c])f.render(60);
  close(a.nav.dist,b.nav.dist);close(a.nav.dist,c.nav.dist);
  assert.ok(a.nav.dist>d*.88);
  a.nav.wheel({ctrlKey:true,deltaX:0,deltaY:-2});
  assert.ok(a.nav.dist<b.nav.dist&&a.nav.dist>b.nav.dist*.97);
});
test('跟拍缩放和转镜保留主体，松开跟拍保留高度，点击聚焦可被输入中止',()=>{
  const {nav,focus,camera,render}=field(()=>-5);
  nav.tracking='a3';nav.dist=3.12;nav.pitch=.075;focus.y=-2.6;nav.place();
  const at=focus.clone();
  nav.orbit(-76,28);nav.zoomBy(-.1,866,474);render(50);
  close(focus.distanceTo(at),0);assert.ok(nav.manual);assert.equal(nav.tracking,'a3');
  const eye=camera.position.clone();
  nav.free();render();
  assert.equal(nav.tracking,null);close(eye.distanceTo(camera.position),0);
  nav.focusAt(84,-22,58,true);render(5);
  assert.ok(focus.x>at.x&&focus.x<84);nav.orbit(15,5);
  const here=focus.clone();render(60);close(focus.distanceTo(here),0);
});
test('移动速度与刷新率无关，斜向归一化，短按有效，失焦后停止',()=>{
  function distance(fps,keys){
    const {nav,focus,render}=field(),old=focus.clone();
    keys.forEach(k=>nav.key(k,true));render(fps/2,fps);
    return old.distanceTo(focus);
  }
  const forwards=distance(60,['KeyW']);
  close(forwards,distance(30,['ArrowUp','KeyD']));
  close(forwards,distance(144,['ArrowLeft']));
  close(forwards*2.35,distance(120,['ShiftLeft','KeyD']));
  const {nav,render,focus}=field();
  nav.key('KeyQ',true);nav.key('KeyQ',false);render();assert.ok(nav.yaw>Math.PI/2);
  nav.key('KeyS',true);nav.zoomBy(-.5);render(3);nav.cancel();
  const start=focus.clone(),d=nav.dist;render(30);
  close(focus.distanceTo(start),0);close(nav.dist,d);
});
test('双指跨过角度分界仍连续，双指靠拢不会让镜头翻转或越界',()=>{
  const {nav,render,camera}=field();
  const d=nav.dist,yaw=nav.yaw,pitch=nav.pitch;
  nav.pinch({span:120,angle:Math.PI-.01,x:530,y:410},{span:180,angle:-Math.PI+.01,x:530,y:350});
  close(nav.yaw,yaw-.02);close(nav.dist,d*2/3);assert.ok(nav.pitch>pitch);
  nav.pinch({span:16,angle:0,x:380,y:220},{span:2,angle:1.2,x:405,y:294});close(nav.dist,d*2/3);
  nav.orbit(500,-3500);nav.zoomBy(-45);render(40);
  assert.ok(nav.dist>.5&&nav.pitch<Math.PI/2&&camera.position.y>=1.2);
  nav.orbit(510,5000);nav.zoomBy(45);render(40);
  assert.ok(nav.dist<=380&&Math.abs(camera.quaternion.length()-1)<.000001);
});
test('低角度跨山脊保证视线净空，靠近地平线拖动有界',()=>{
  const terrain=x=>8*Math.exp(-((x+15)**2)/55);
  const {nav,focus,camera}=field(terrain);
  nav.pitch=-.12;nav.dist=58;nav.focusAt(10,0);
  const x=-15,t=(x-focus.x)/(camera.position.x-focus.x);
  assert.ok(focus.y+(camera.position.y-focus.y)*t>terrain(x));
  const a=nav.anchor(640,455),old=focus.clone();
  nav.pan(a,640,64,0,-391);
  const moved=focus.distanceTo(old);
  assert.ok(moved>0&&moved<80);
  nav.pan(null,0,0,1e5,1e5);
  assert.ok(Math.abs(focus.x)<=305&&Math.abs(focus.z)<=305);
});
test('小地图视野来自投影矩阵，随平移、旋转和拉近改变',()=>{
  const {nav,camera}=field();
  function area(){
    const poly=nav.footprint();assert.ok(poly.length>=3);
    for(const v of poly){
      const screen=v.clone().project(camera);
      assert.ok(Math.abs(v.x)<=310.001&&Math.abs(v.z)<=310.001);
      assert.ok(Math.abs(screen.x)<=1.00001&&Math.abs(screen.y)<=1.00001);
    }
    return Math.abs(poly.reduce((sum,p,i)=>{
      const next=poly[(i+1)%poly.length];
      return sum+p.x*next.z-p.z*next.x;
    },0))*.5;
  }
  const wide=area();nav.orbit(220,-160);nav.zoomBy(-1,null,null,true);
  assert.ok(area()<wide*.5);
});
