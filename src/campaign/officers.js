// SPDX-License-Identifier: MPL-2.0
// A named officer occupies exactly one post: governor, local reserve,
// marching column or attacking army on the field. The field's defending
// commander is a reference to a resident, not another posting.
function campaignOfficers(world,officers,factions,report){
  'use strict';
  const {cities}=world;
  const name=id=>officers[id]?.name||'随军校尉';
  const loyal=(id,f)=>Number.isInteger(id)&&!!officers[id]&&world.loyalty[id]===f;
  const present=(city,id)=>id===-1||loyal(id,city.f)&&(city.hero===id||city.stationed.includes(id));
  const moving=id=>world.armies.some(m=>m.hero===id)||world.battle?.attacker.hero===id;
  const remove=(city,id)=>city.stationed.splice(city.stationed.indexOf(id),1);
  function station(city,id){
    if(id<0)return;
    city.stationed.push(id);
    // The senior field officer leads an ungoverned garrison. Only a civil
    // appointment confers the governor's economic and repair privileges.
    city.stationed.sort((a,b)=>officers[b].war-officers[a].war||a-b);
  }
  function restore(){
    const taken=new Set();
    function claim(id,f){
      if(!loyal(id,f)||taken.has(id))return false;
      taken.add(id);
      return true;
    }
    function column(m){
      if(!claim(m.hero,m.f)){m.hero=-1;delete m.officeUntil;return}
      // Before separate postings, expeditions copied the governor.
      const src=cities[m.from];
      if(src?.hero===m.hero&&src.f===m.f)m.officeUntil??=src.appointed;
    }
    const field=world.battle;
    if(field)column(field.attacker);
    // Preserve a saved battle even if an old column also named its guard.
    const guard=field?.defender;
    if(guard&&!claim(guard.hero,guard.f))guard.hero=-1;
    const ordered=[...world.armies].sort((a,b)=>a.start-b.start||
      (a.startHour||0)-(b.startHour||0)||(a.startPhase||0)-(b.startPhase||0)||a.mid-b.mid);
    for(const m of ordered)column(m);
    const defending=(c,g)=>g>=0&&guard?.cityId===c.id&&guard.hero===g&&guard.f===c.f;
    for(const c of cities){
      if(c.hero>=0&&!defending(c,c.hero)&&!claim(c.hero,c.f)){c.hero=-1;c.appointed=0}
    }
    for(const c of cities){
      const saved=c.stationed;c.stationed=[];
      for(const id of saved)if(claim(id,c.f))station(c,id);
      if(guard?.cityId===c.id&&defending(c,guard.hero)&&guard.hero!==c.hero)station(c,guard.hero);
    }
    if(field)for(const u of field.groups||[])u.hero=u.side==='a'?field.attacker.hero:guard.hero;
    // New games and old saves have affiliation but no reserve locations.
    for(const [id,f] of world.loyalty.entries()){
      if(f<0||taken.has(id)||!officers[id])continue;
      const seat=cities[factions[f]?.home];
      const home=seat?.f===f?seat:cities.find(c=>c.f===f);
      if(home)station(home,id);
    }
  }
  function depart(city,m){
    if(m.hero<0)return;
    if(m.hero===city.hero){
      m.officeUntil=city.appointed;
      city.hero=-1;city.appointed=0;
    }else remove(city,m.hero);
  }
  function arrive(city,m,returning=false){
    if(m.hero<0)return;
    if(returning&&city.id===m.from&&city.hero===-1&&m.officeUntil!=null){
      city.hero=m.hero;city.appointed=m.officeUntil;
    }else station(city,m.hero);
  }
  function evacuate(city,refuge){
    const displaced=[city.hero,...city.stationed];
    city.hero=-1;city.appointed=0;city.stationed=[];
    if(refuge)for(const id of displaced)station(refuge,id);
  }
  function surrender(f,city){
    // All cities and marching orders of this faction are gone.
    for(const [id,owner] of world.loyalty.entries())if(owner===f){
      world.loyalty[id]=city.f;station(city,id);
    }
  }
  function governor(id,hero,f=world.player){
    const city=cities[id];
    if(!city||city.f!==f||!loyal(hero,f))return '此人不可任命';
    if(moving(hero))return name(hero)+'正在领兵，抵达后方可调任';
    const previous=cities.find(c=>c.hero===hero);
    if(previous===city)return '此人已在任';
    if(city.appointed>world.day||previous?.appointed>world.day)return '太守到任未满一旬';
    if(previous){
      previous.hero=city.hero;previous.appointed=city.hero<0?0:world.day+10;
    }else{
      const post=cities.find(c=>c.f===f&&c.stationed.includes(hero));
      if(!post)return '此人不可任命';
      remove(post,hero);station(city,city.hero);
    }
    city.hero=hero;city.appointed=world.day+10;
    const msg=name(hero)+'出任'+city.name+'太守。';
    if(f===world.player)report(msg,id,'令');
    return msg;
  }
  restore();
  return {present,depart,arrive,evacuate,surrender,governor,name};
}
if(typeof module!=='undefined')module.exports={campaignOfficers};
