// Clover Point on a spherical Corinthius. Local vectors are east, north, up.
// The planet's longitude convention is the same one used by the Globe map.
const Horizon=(()=>{
  const O=typeof module==='undefined'?Orbits:require('./orbits.js');
  const W=typeof module==='undefined'?Weather:require('./weather.js');
  const {deg,wrap}=O;
  const site={lat:48+24/60+9/3600,lon:-(123+20/60+56/3600),height:6*.3048};
  // The skyline tables contain frontmost terrain, including intervening
  // ridges. Both profiles are for this site at six feet on a 6371 km globe.
  const terrain=typeof module==='undefined'?OlympicTerrain:require('./assets/surface.js');
  const peaks=[
    {name:'Mt Olympus',id:'olympus',data:terrain,zoom:68,km:[34,43,51,57,61,66,72,80]},
    {name:'Mt Baker',id:'baker',data:terrain.baker,zoom:18,km:[2.36,3.5,8,30,51,80,107,120]}
  ];
  function profile(peak,lift){
    const p=lift?peak.data.lift:peak.data.normal;
    for(const grid of [p.wide,p.close]){
      if(!grid.samples)grid.samples=Uint8Array.from(atob(grid.data),ch=>ch.charCodeAt(0));
    }
    return p;
  }
  // First three bits give a distance band and the other five encode
  // slope shading. Elevation zero lies at the nominal horizontal plane.
  function relief(p,az,alt){
    if(alt<p.wide.base||alt>p.wide.base+(p.wide.rows-1)/p.wide.scale||
       az<p.wide.left||az>p.wide.left+(p.wide.columns-1)*p.wide.step)return 0;
    const near=p.close;
    const grid=az>=near.left&&az<=near.left+(near.columns-1)*near.step&&alt>=near.base&&
      alt<near.base+(near.rows-1)/near.scale?near:p.wide;
    const col=Math.round((az-grid.left)/grid.step),row=Math.round((alt-grid.base)*grid.scale);
    return row>=grid.rows?0:grid.samples[col*grid.rows+row];
  }
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const unit=v=>{const d=Math.hypot(...v)||1;return v.map(x=>x/d);};
  const diff=(a,b)=>a.map((x,i)=>x-b[i]);
  const scale=(v,k)=>v.map(x=>x*k);
  const cross=(a,b)=>a.map((_,i)=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  function direction(az,alt){return O.direction(90-az,alt);}
  function angles(v){
    const {lon,lat}=O.bearing(v);
    return {az:wrap(90-lon),alt:lat};
  }
  function observer(sys){
    const b=sys.bodies[2],axes=O.spinAxes(b,sys);
    const lon=site.lon+O.rotation(b,sys);
    const transform=v=>axes[0].map((_,i)=>axes[0][i]*v[0]+axes[1][i]*v[1]+axes[2][i]*v[2]);
    const up=transform(O.direction(lon,site.lat)),east=transform(O.direction(lon+90,0));
    const north=cross(up,east),local=v=>[dot(east,v),dot(north,v),dot(up,v)];
    const pair=O.lunarPair(sys),radius=O.radiusKm(b),offset=scale(up,radius+site.height/1000);
    const pos=pair.planet.map((x,i)=>x+offset[i]/O.AU);
    const sunlight=scale(pos,-1),sun=unit(local(sunlight));
    const solarHour=wrap(180+Math.atan2(-dot(east,sunlight),dot(transform(O.direction(lon,0)),sunlight))/deg)/15;
    return {pos,local,north,east,up,pair,offset,sun,solarHour,
      dip:Math.acos(radius/(radius+site.height/1000))/deg};
  }
  // Local apparent coordinates use a small horizon refraction approximation.
  // Geometric altitudes are retained for twilight and lighting calculations.
  function locate(vector,radius,name,id){
    const {alt,az}=angles(vector);
    const bend=.5667/(1+Math.max(0,alt)*.52)*smooth((90-alt)/15)*smooth((alt+2)/1.1);
    const size=Math.asin(clamp(radius/(Math.hypot(...vector)||1)))/deg;
    return {id,name,az,alt,apparent:alt+bend,size,dir:direction(az,alt+bend)};
  }
  function radiants(sys,observer,event){
    const r=[];
    for(const name of ['ascending','descending']){
      if(!event[name])continue;
      const branch=name==='ascending'?event.stream:event.stream.descending;
      const dir=unit(observer.local(scale(O.streamVelocity(sys,branch),-1)));
      if(dir[2]>0)r.push({dir,strength:event[name],...angles(dir)});
    }
    return r.sort((a,b)=>b.strength*b.dir[2]-a.strength*a.dir[2]);
  }
  function sample(sys){
    const obs=observer(sys),{local,pair,offset,pos}=obs;
    const b=sys.bodies[2],m=sys.bodies[b.moon];
    const sun=locate(local(scale(pos,-O.AU)),695700,'Sun',0);
    const moonVector=diff(pair.delta,offset);
    const moon=locate(local(moonVector),O.radiusKm(m),'Moon',m.id);
    moon.light=unit(scale(pair.moon,-1));
    moon.lit=clamp((1-dot(moon.light,unit(moonVector)))/2);
    const planets=sys.bodies.filter(p=>p.id&&p!==b&&!p.parent).map(p=>{
      const planet=O.state(p,sys).pos,vector=diff(planet,pos);
      const item=locate(local(vector),O.radiusKm(p)/O.AU,p.name,p.id);
      const lit=clamp((1+dot(unit(planet),unit(vector)))/2);
      item.glow=clamp(Math.sqrt(lit)*O.radiusKm(p)/4000/(Math.hypot(...planet)*Math.hypot(...vector))**.55);
      item.color=p.color;
      return item;
    });
    const event=O.shower(sys);
    return {obs,sun,moon,planets,event,radiants:radiants(sys,obs,event),
      objects:[sun,moon,...planets],weather:W.sample(sys)};
  }
  // The globe weather fields use pixel centers. Interpolate between two
  // rows so the local sample is independent of the preview's zoom level.
  function conditions(field,weather){
    let cloud=.28;
    if(field){
      W.prepare(field,weather,true);
      const x=(site.lon+180)/360*field.w-.5,y=(90-site.lat)/180*field.h-.5;
      const i=Math.floor(y),v=y-i;
      cloud=(1-v)*W.cover(field,field.rows[i],x,i)+v*W.cover(field,field.rows[i+1],x,i+1);
    }
    const winter=weather.north;
    const rain=smooth((cloud-.52)/.33);
    const snow=winter>.89&&Math.cos(33*weather.phase)>.52;
    return {cloud,rain,snow,description:rain>.15?(snow?'Snow':'Rain'):cloud>.49?'Overcast':
      cloud>.26?'Broken cloud':cloud>.095?'Scattered cloud':'Mostly clear'};
  }
  // Clockwise from north. Perspective projection and its inverse share
  // one camera basis, including at the zenith and across azimuth zero.
  function camera(yaw,pitch,zoom,w,h){
    const forward=direction(yaw,pitch),right=direction(yaw+90,0),up=cross(right,forward);
    const f=Math.min(w*.64,h*.9)*zoom;
    function project(v){
      const depth=dot(forward,v);
      if(depth<=.001)return null;
      return {x:w/2+f*dot(right,v)/depth,y:h/2-f*dot(up,v)/depth,depth};
    }
    function ray(x,y){
      return unit(forward.map((d,i)=>d+((x-w/2)*right[i]+(h/2-y)*up[i])/f));
    }
    return {forward,right,up,f,project,ray,fov:2*Math.atan(w/(2*f))/deg};
  }
  function at(sys,day){return {...sys,day};}
  // Start before the upper limb emerges in the morning, or a little
  // above the distant ridges at dusk. Account for retrograde spins too.
  function sunlightEvent(sys,which){
    const b=sys.bodies[2],rate=b.rate/O.period(b,sys.bodies);
    const step=1/(96*Math.max(.001,Math.abs(b.spin),rate));
    const goal=which==='night'?-12:which==='rise'?-1.1:3.5,sign=which==='rise'?1:-1;
    const error=t=>sign*(observer(at(sys,t)).sun[2]-Math.sin(goal*deg));
    let a=sys.day+step*1e-5,fa=error(a);
    for(let i=0;i<960&&a<1e7;i++){
      let z=Math.min(1e7,a+step),fz=error(z);
      if(fa<0&&fz>=0){
        for(let k=0;k<33;k++){
          const mid=(a+z)/2;
          if(error(mid)<0)a=mid;else z=mid;
        }
        return (a+z)/2;
      }
      a=z;fa=fz;
    }
    return null;
  }
  // Prefer a dark and relatively clear interval at the next crossing.
  // Return no event if the edited orbit misses the debris or the site
  // cannot see any radiant at night over the coming revolution.
  function showerNight(sys,field){
    const b=sys.bodies[2],year=O.period(b,sys.bodies)/b.rate;
    let t=sys.day;
    const now=O.shower(sys);
    for(let k=0;k<6;k++){
      const peak=O.crossingDay(at(sys,t),1);
      if(peak===null||peak>sys.day+year+.001)return null;
      if(now.intensity&&O.shower(sys,peak).stream===now.stream&&peak-t<year/8){
        t=peak;continue;
      }
      const step=Math.min(year/365,1/Math.max(.01,Math.abs(b.spin)))/48;
      let best=0,time=null;
      for(let i=-72;i<=72;i++){
        const day=peak+step*i;
        if(day<=sys.day+1e-6||day>1e7)continue;
        const s=at(sys,day),ev=O.shower(s);
        if(ev.intensity<.1)continue;
        const obs=observer(s);
        if(obs.sun[2]>-.14)continue;
        const r=radiants(s,obs,ev)[0];
        if(!r)continue;
        const {cloud}=conditions(field,W.sample(s));
        const score=r.strength*Math.sqrt(r.dir[2])*(1-.88*cloud)*smooth(-obs.sun[2]*5);
        if(score>best){best=score;time=day;}
      }
      if(time!==null)return time;
      t=peak;
    }
    return null;
  }
  // Deterministic time-lapse tracers on great circles away from the
  // radiant. Sampling overlapping lifetimes also works in reverse.
  function trails(day,radiants){
    const list=[],seconds=day*86400;
    for(const r of radiants){
      const slot=seconds/2;
      for(let i=Math.floor(slot)-2;i<=Math.floor(slot);i++){
        const rand=O.random(Math.imul(i,173491)+991);
        for(let j=0;j<17;j++){
          const age=(slot-i-rand())/(.9+rand()*.95),power=rand(),chance=rand();
          const start=direction(360*rand(),8+Math.asin(.975*rand())/deg);
          const length=.12+.28*rand();
          if(age<0||age>=1||chance>r.strength*Math.sqrt(r.dir[2]))continue;
          const end=t=>unit(diff(start,scale(r.dir,t*length)));
          const head=end(age);
          if(head[2]<0)continue;
          list.push({head,tail:end(Math.max(0,age-.65)),light:Math.sin(age*Math.PI)*(.48+.52*power)});
        }
      }
    }
    return list;
  }
  return {site,peaks,profile,relief,dot,cross,unit,clamp,smooth,direction,angles,observer,sample,conditions,
    camera,sunlightEvent,showerNight,trails};
})();
if(typeof module!=='undefined')module.exports=Horizon;
