// SPDX-License-Identifier: MPL-2.0
/* Regional weather for the campaign's 360-day calendar. All coordinates are
 * Lambert kilometres. Neither the camera, the simulation RNG nor the wall
 * clock participates in the forecast. */
(function(root,World,Game){
  'use strict';
  const {clamp,smooth,mix,noise,coordinates}=World;
  const step=48,day=24,year=360*day,tau=Math.PI*2;
  const kinds={
    clear:'晴',cloud:'多云',overcast:'阴',rain:'小雨',shower:'大雨',
    snow:'小雪',blizzard:'大雪',fog:'雾',dust:'风沙'
  };
  function time(game){
    const era=Game.scenario(game.scenarioId);
    return (era.year??era.id)*year+((era.month-1)*30+game.campaignDay)*day+game.hour;
  }
  // Approximate climatic bands for the game, not historical observations.
  // Project back to latitude so westward travel does not change the season.
  function climate(x,z){
    const {lon,lat}=coordinates(x,z),north=Math.abs(lat);
    function band(v,a,b,c,d){return smooth(a,b,v)*(1-smooth(c,d,v))}
    const dryWest=1-smooth(60,78,lon);
    const desert=band(lat,16,25,35,41)*band(lon,33,41,67,79);
    const steppe=band(lat,31,38,46,54)*band(lon,48,62,104,118);
    const india=band(lon,65,74,90,99)*band(lat,6,12,25,32);
    const east=smooth(96,116,lon),monsoon=band(lon,86,100,133,145)*(1-smooth(27,42,lat));
    const maritime=smooth(114,131,lon)*(1-smooth(39,56,lat));
    const dry=clamp(desert*.96+steppe*.91+india*.24,0,1);
    const interior=1-maritime*.85;
    const mean=30.2-.27*north-.62*Math.max(0,north-24)+2.4*dry+india*2.2+
      4.9*dryWest+steppe*3.3+maritime*1.1;
    const swing=(3+Math.max(0,north-10)*.394+steppe*3.1)*(1-maritime*.26);
    return {mean,swing,monsoon,india,dryWest,dry,maritime,interior,east};
  }
  // Two fronts travel at different velocities, with smaller rain cells
  // riding the larger pressure field. All samples are continuous in space.
  function atmosphere(x,z,c,hour){
    const season=Math.cos((hour/year-186/360)*tau);
    const summer=smooth(-.17,.79,season);
    const heat=Math.cos((hour%24-14.5)*tau/24);
    const dawn=Math.cos((hour%24-5.7)*tau/24);
    const u=x-19*hour,v=z+5*hour;
    const front=noise(u/584+.72,v/413+1.47);
    const bank=noise((x-28*hour)/281+42.8,(z-7*hour)/182+27.8);
    const cell=noise(u/134+8.4,v/108-15.7);
    const air=noise((x-13*hour)/864+21.22,(z+hour*3)/659-.93);
    const pressure=front*.47+bank*.39+cell*.21;
    const humidity=.377+.081*c.monsoon+.052*c.maritime+.021*c.east-.177*c.dry+
      .104*c.monsoon*summer+.27*c.india*summer+.081*c.dryWest*(.24-season);
    const moisture=humidity+.78*pressure;
    const cloud=smooth(.22,.74,moisture);
    const wet=smooth(.597,.917,moisture)*(1-c.dry*.56);
    const wind=noise(u/328+7.37,v/276+13.78);
    const breeze=clamp(.29+.127*c.dry+.31*wind+.19*Math.abs(front)+.23*wet,0,1);
    // In summer, southerly flow reaches the Ganges and the East Asian
    // coast. Interpolate vectors, not compass angles, across cells.
    const monsoonWind=1.16*c.india+1.92*c.monsoon+.58*c.maritime;
    const heading=.19+.98*air+.67*wind+.37*cell-summer*monsoonWind;
    const gust=smooth(.52,.82,breeze+.07*heat)*smooth(.34,.81,c.dry);
    const fog=smooth(.46,.83,dawn*.41+.24*cloud+.26*cell+.16*c.monsoon+.08*c.maritime)*
      (1-smooth(.31,.64,breeze))*(1-wet)*(1-c.dry);
    const temperature=c.mean+c.swing*season+air*4.45-front*2.26+
      heat*(2.14+3.4*c.interior+1.71*c.dry)*(1-.55*cloud)-1.87*wet;
    return {cloud,wet,temperature,haze:gust-fog,
      windX:Math.cos(heading)*breeze,windZ:Math.sin(heading)*breeze};
  }
  function describe(w,altitude=0){
    const temperature=w.temperature-.0058*Math.max(0,altitude);
    const liquid=smooth(-1.5,2.5,temperature);
    const rain=w.wet*liquid,snow=w.wet-rain;
    const dust=Math.max(0,w.haze),fog=Math.max(0,-w.haze);
    const kind=dust>.3?'dust':w.wet>.095?
      (liquid<.5?(w.wet>.65?'blizzard':'snow'):(w.wet>.65?'shower':'rain')):
      fog>.32?'fog':w.cloud>.82?'overcast':w.cloud>.23?'cloud':'clear';
    // The map vector points downwind. The compass names the source.
    const bearing=(Math.round(Math.atan2(-w.windX,w.windZ)*4/Math.PI)+8)%8;
    const wind=Math.round(Math.hypot(w.windX,w.windZ)*46);
    const direction=wind<2?'无风':['北','东北','东','东南','南','西南','西','西北'][bearing]+'风';
    return {...w,kind,label:kinds[kind],rain,snow,dust,fog,wind,direction,
      degrees:Math.round(temperature),frost:1-smooth(-2,5,temperature)};
  }
  function create(geo){
    const nodes=new Map();
    function node(i,j,hour){
      const key=i+j*2048;
      let slot=nodes.get(key);
      if(!slot){
        slot={climate:climate(i*step,j*step)};
        nodes.set(key,slot);
      }
      if(slot.hour===hour)return slot.current;
      if(slot.previousHour===hour)return slot.previous;
      slot.previousHour=slot.hour;slot.previous=slot.current;
      slot.hour=hour;
      return slot.current=atmosphere(i*step,j*step,slot.climate,hour);
    }
    function sample(x,z,hour,elevation=geo.base(x,z)){
      const u=x/step,v=z/step,i=Math.floor(u),j=Math.floor(v);
      const a=node(i,j,hour),b=node(i+1,j,hour),c=node(i,j+1,hour),d=node(i+1,j+1,hour);
      const value=key=>mix(mix(a[key],b[key],u-i),mix(c[key],d[key],u-i),v-j);
      return describe({cloud:value('cloud'),wet:value('wet'),temperature:value('temperature'),
        haze:value('haze'),windX:value('windX'),windZ:value('windZ')},elevation);
    }
    function town(t,hour){return sample(t.x,t.z,hour,t.elev)}
    return {node,sample,town};
  }
  const api={time,step,create,describe,kinds};
  if(typeof module!=='undefined')module.exports=api;
  else root.HanWeather=api;
})(globalThis,typeof module!=='undefined'?require('./geography.js'):HanWorld,
  typeof module!=='undefined'?require('../game.js'):Han);
