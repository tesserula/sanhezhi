/* A column leaving its gate, an overview of the projected route, and
 * arrival in front of the second gate. Replays are presentation-only. */
(function(root){
  'use strict';
  const {mix,clamp,smooth}=HanWorld;
  function begin(ctx,report){
    if(!ctx.army)HanLife.install(ctx);
    const {geo,view,army}=ctx;
    if(!army.deploy(report))return;
    const saved={...view};
    const track=geo.track(report.from,report.to),reverse=track.b===report.from;
    const at=d=>track.point(reverse?track.total-d:d);
    const A=at(0),B=at(track.total),span=track.total;
    const duration=clamp(5300+span*4.8,5370,6850);
    const overview=document.createElement('canvas');
    overview.className='route-progress';ctx.container.append(overview);
    const g=overview.getContext('2d');
    const name=i=>ctx.game.cities[i].name;
    const tint=['#85edb5','#a0c9ff','#ff9170'][report.att];
    const drawRoute=progress=>{
      const {w,h}=ctx.size(),q=Math.min(devicePixelRatio||1,2);
      if(overview.width!==Math.round(w*q)||overview.height!==Math.round(h*q)){
        overview.width=Math.round(w*q);overview.height=Math.round(h*q);
      }
      g.setTransform(q,0,0,q,0,0);g.clearRect(0,0,w,h);
      const project=p=>ctx.project(p.x,geo.surface(p.x,p.z),p.z);
      const route=(to,width,color,dashes)=>{
        g.beginPath();g.setLineDash(dashes);
        const segments=Math.max(2,Math.ceil(to*192));
        for(let i=0;i<=segments;i++){
          const p=project(at(span*to*i/segments));g.lineTo(p.x,p.y);
        }
        g.strokeStyle=color;g.lineWidth=width;g.stroke();g.setLineDash([]);
      };
      g.lineJoin=g.lineCap='round';
      route(1,5,'#27180ad9',[]);route(1,2.4,'#ffdb9e',[8,6]);
      route(progress,3.35,tint,[]);
      const size=clamp(w*.026,18,29);
      for(const id of [report.from,report.to]){
        const p=project(id===report.from?A:B);
        g.fillStyle='#321f12';g.strokeStyle='#ffdf94';g.lineWidth=2;
        g.beginPath();g.arc(p.x,p.y,7,0,2*Math.PI);g.fill();g.stroke();
        g.textAlign='center';g.lineWidth=5;g.strokeStyle='#15170dd6';g.fillStyle='#ffedc1';
        g.font='700 '+size+'px serif';g.strokeText(name(id),p.x,p.y-21);g.fillText(name(id),p.x,p.y-21);
      }
      const p=project(at(progress*span));
      g.lineWidth=3;g.strokeStyle='#fff6c0';g.fillStyle=tint;
      g.beginPath();g.arc(p.x,p.y,6.7,0,2*Math.PI);g.fill();g.stroke();
      g.beginPath();g.arc(p.x,p.y,12.3,0,2*Math.PI);g.stroke();
    };
    function update(fraction){
      const t=clamp(fraction,0,1),{aspect}=ctx.size();
      const wide=t>=.302&&t<.697;
      let distance,leader;
      overview.hidden=!wide;
      const fade=Math.min(Math.abs(t-.302),Math.abs(t-.697));
      ctx.container.style.opacity=.15+.85*smooth(.001,.026,fade);
      if(wide){
        const u=smooth(.302,.697,t);distance=u*span;
        leader=army.step(distance,false);
        const x=(track.left+track.right)*.5,z=(track.top+track.bottom)*.5;
        const size=Math.max(6,(track.right-track.left)*1.47,(track.bottom-track.top)*1.59*aspect);
        Object.assign(view,{x,z:z+.038*size/aspect,width:size*(1.15-u*.136),yaw:.056-.11*u,elevation:1.118});
        ctx.compose();drawRoute(u);
      }else{
        const arrival=t>.5;
        const u=arrival?(t-.697)/.303:t/.302;
        distance=arrival?span-mix(.032,.017,u):mix(.023,.038,u);
        const angle=(arrival?B:A).angle+(reverse?Math.PI:0)+(arrival?Math.PI:0);
        const p=at(distance-.009);
        const width=clamp(aspect*.075,.106,.139);
        Object.assign(view,{x:p.x,z:p.z,width,yaw:angle+(arrival?-.63:.68)-.21*(u-.5),elevation:arrival?.257:.313});
        ctx.compose();
        leader=army.step(distance);
      }
      return {leader,progress:t,bridge:track.bridges.some(b=>Math.abs(leader.s-b.s)<b.span/2)};
    }
    function close(){
      army.stop();overview.remove();ctx.container.style.removeProperty('opacity');
      Object.assign(view,saved);ctx.compose();
    }
    return {duration,update,close};
  }
  root.HanMarch={begin};
})(window);
