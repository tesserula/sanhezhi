// SPDX-License-Identifier: MPL-2.0
// Distances are projected kilometres. The theatre of operations stays in
// its original reference frame even when the camera travels into Eurasia.
(function(root){
  'use strict';
  const {W,H,clamp,smooth,records}=typeof module==='undefined'?root.HanWorld:require('./geography.js');
  const MAX_SPAN=3840;
  const surveys=records.places.filter(t=>t.x<0||t.z<0);
  function limits(view,aspect,following=false,closeUp=0){
    let outside=Math.max(-view.x,-view.z,view.x-W,view.z-H);
    // Each western city has its own 22 km high-resolution sheet.
    if(outside>-64)for(const t of surveys){
      const r=Math.max(Math.abs(view.x-t.x),Math.abs(view.z-t.z));
      outside=Math.min(outside,r-74);
    }
    // In portrait, let a close street view keep the same vertical span
    // and eye height. A width floor for a square screen lifts the camera
    // up into the awnings as the screen gets narrower.
    const local=clamp(aspect*.051,.051-.031*closeUp,.091)*(1-closeUp*.862);
    const max=MAX_SPAN*Math.min(1,aspect);
    // Ease back to regional scale away from all surveyed locations.
    const min=following?local:Math.min(max,local+(480-local)*smooth(-64,160,outside));
    return {min,max};
  }
  function lens(width,elevation,aspect){
    const open=(1-smooth(1,1.51,elevation))*(1-.47*smooth(12,440,width)-.53*smooth(410,3270,width));
    return {open,tangent:(.025+open*.35)*Math.min(1,1.62/aspect)};
  }
  function constrain(view,aspect,outer,following=false,closeUp=0){
    const {min,max}=limits(view,aspect,following,closeUp);
    const width=view.width=clamp(view.width,min,max);
    const hh=width*.5/aspect;
    // Avoid pushing the far edge arbitrarily far away at a shallow pitch.
    // Close cameras retain their original horizon and water-level views.
    const t=lens(width,0,aspect).tangent;
    const tilt=Math.atan(t)+Math.asin(hh/(2070*Math.hypot(1,t)));
    const lift=smooth(60,360,Math.max(width,2*hh));
    view.elevation=clamp(view.elevation,Math.max(.128,lift*Math.max(.31,tilt)),1.569);
    const optics=lens(width,view.elevation,aspect);
    const {west,north,east,south}=outer;
    let x0=west+1960,x1=east-1960,z0=north+1960,z1=south-1960;
    if(lift===1){
      // Intersect the four corner rays with both a high summit and sea
      // level. The tilted trapezoid is asymmetric even before rotation.
      const s=Math.sin(view.elevation),c=Math.cos(view.elevation);
      const sy=Math.sin(view.yaw),cy=Math.cos(view.yaw);
      const depth=hh/optics.tangent,relief=100;
      for(const row of [-1,1])for(const height of [-relief,relief]){
        const dy=row*optics.tangent,den=s+dy*c;
        const half=.5*width*(s+height/depth)/den;
        const front=(row*hh-height*(c-dy*s))/den;
        const dx=Math.abs(half*cy)+32,dz=Math.abs(half*sy)+32;
        x0=Math.max(x0,west+dx-sy*front);x1=Math.min(x1,east-dx-sy*front);
        z0=Math.max(z0,north+dz-cy*front);z1=Math.min(z1,south-dz-cy*front);
      }
    }
    view.x=clamp(view.x,x0,x1);view.z=clamp(view.z,z0,z1);
    return optics;
  }
  const api={limits,constrain,MAX_SPAN};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanFraming=api;
})(globalThis);
