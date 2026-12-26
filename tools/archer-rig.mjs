// SPDX-License-Identifier: MPL-2.0
// A-pose landmarks in metres on the Ancient Warrior export. Assign on
// the original surface, before simplification, to keep both LODs in sync.
export function bindArcher(pos,ids,weights){
  const bones=[];
  function joint(name,parent,x,y,z){
    const id=bones.length;
    bones.push({name,parent,at:[x,y,z]});return id;
  }
  const hips=joint('Hips',-1,0,.95,.01),spine=joint('Spine',hips,0,1.11,.01);
  const chest=joint('Spine2',spine,0,1.39,.01),neck=joint('Neck',chest,0,1.56,.012);
  const head=joint('Head',neck,0,1.636,0);
  const sides=[-1,1].map(sign=>{
    const name=sign<0?'Left':'Right';
    const arm=joint(name+'Arm',chest,.174*sign,1.462,.036);
    const elbow=joint(name+'ForeArm',arm,.322*sign,1.232,.036);
    const hand=joint(name+'Hand',elbow,.478*sign,1.02,-.004);
    const thigh=joint(name+'UpLeg',hips,.102*sign,.935,.009);
    const knee=joint(name+'Leg',thigh,.147*sign,.535,.022);
    const foot=joint(name+'Foot',knee,.181*sign,.11,.05);
    return {arm,elbow,hand,thigh,knee,foot};
  });
  function blend(x,a,b){
    const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
    return t*t*(3-2*t);
  }
  for(let i=0;i<pos.length/3;i++){
    const j=i*3;
    pos[j+1]+=.951748;
    const x=-pos[j],y=pos[j+1],z=-pos[j+2],u=Math.abs(x);
    const {arm,elbow,hand,thigh,knee,foot}=sides[+(x>0)];
    const set=(n,a,k)=>{ids[i*4+n]=k?a:0;weights[i*4+n]=k};
    function pair(a,b,t){
      const w=Math.round(t*255);
      if(w>127){set(0,b,w);set(1,a,255-w)}
      else{set(0,a,255-w);set(1,b,w)}
    }
    // The undersides of both sleeves separate at y=1.303. Use an
    // oblique transition across the deltoid and another at the elbow.
    const split=.182+Math.max(0,1.286-y)*.39;
    if(y>1.55)pair(chest,head,blend(y,1.565,1.648));
    else if(y>.81&&u>split-.082){
      const high=blend(y,1.276,1.44);
      const width=.014+.062*high;
      const t=blend(u-split+(.011-Math.abs(z-.03)*.21)*high,-width,width)*(1-blend(y,1.497,1.55));
      const w=(u-.478)*.49-(y-1.02)*.87;
      const e=(u-.322)*.55-(y-1.232)*.835;
      if(w>-.062&&t>.999)pair(elbow,hand,blend(w,-.058,.027));
      else{
        const limb=Math.round(255*t),fore=Math.round(limb*blend(e,-.08,.082));
        set(0,chest,255-limb);set(1,arm,limb-fore);set(2,elbow,fore);
      }
    }else if(y>1.0){
      if(y>1.21)pair(spine,chest,blend(y,1.21,1.40));
      else pair(hips,spine,blend(y,1.005,1.206));
    }else if(y>.65){
      // Shared cloth between the thighs must follow both legs. Limit
      // its travel at the side slits and rigid belt.
      const leg=blend(1-y,.031,.25),right=blend(x,-.075,.075);
      const p=Math.round(255*leg),r=Math.round(p*right);
      set(0,hips,255-p);set(1,sides[0].thigh,p-r);set(2,sides[1].thigh,r);
    }else if(y>.25)pair(thigh,knee,1-blend(y,.433,.64));
    else pair(knee,foot,1-blend(y,.092,.19));
  }
  return bones;
}
