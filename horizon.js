// Clover Point on a spherical Corinthius. Local vectors are east, north, up.
// The planet's longitude convention is the same one used by the Globe map.
const Horizon=(()=>{
  const O=typeof module==='undefined'?Orbits:require('./orbits.js');
  const W=typeof module==='undefined'?Weather:require('./weather.js');
  const {deg,wrap}=O;
  const site={lat:48+24/60+9/3600,lon:-(123+20/60+56/3600),height:6*.3048};
  // Level, wide view toward the Port Angeles waterfront (48.125 N, 123.44 W).
  // The same perspective applies to the terrain, sea and sky.
  const waterline={az:192.36,alt:-1,zoom:.65};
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
  // Victoria Harbour 07120, TICON-4. Metres and Greenwich phase lags
  // already include the local response. Do not add site longitude again.
  // Project the degree-two tide onto the rotating equator, so edited
  // orbits, declination, nodal motion and spin all affect the water.
  const tilt=23.44*deg,ci=Math.cos(tilt),si=Math.sin(tilt);
  function response(metres,lag,normal){
    const gain=metres/normal,angle=lag*deg;
    return (x,y)=>gain*(x*Math.cos(angle)+y*Math.sin(angle));
  }
  const k1=response(.6362,269.54,si*ci/2),o1=response(.3740,248.09,si*(1+ci)/4),
    p1=response(.1985,267.03,si*(1+ci)/4),m2=response(.3716,317.36,((1+ci)/2)**2),
    s2=response(.1052,333.38,((1+ci)/2)**2);
  function tide(sys,day=sys.day){
    const s=day===sys.day?sys:{...sys,day},b=s.bodies[2],moon=s.bodies[b.moon];
    const [i,j,pole]=O.spinAxes(b,s),theta=O.rotation(b,s)*deg;
    const ct=Math.cos(theta),st=Math.sin(theta);
    // Equatorial coordinates at the prime meridian, positive hour angle west.
    const west=i.map((v,k)=>st*v-ct*j[k]),south=i.map((v,k)=>ct*v+st*j[k]);
    function force(body,reference,mass,kShare,diurnal,twice){
      const {pos,axes}=O.state(body,s),normal=axes[2],r=Math.hypot(...pos);
      const x=dot(south,pos)/r,y=dot(west,pos)/r,z=dot(pole,pos)/r;
      // The orbit-mean part of z*(x,y) rotates once per sidereal day.
      // Split that K1 term between lunar and stellar forcing. The rest
      // varies with the body's argument of latitude (O1 or P1).
      const c=-.5*dot(pole,normal),kx=c*dot(south,normal),ky=c*dot(west,normal);
      const daily=kShare*k1(kx,ky)+diurnal(x*z-kx,y*z-ky);
      return mass*(reference/r)**3*(daily+twice(x*x-y*y,2*x*y));
    }
    // Reversing the star-to-planet vector leaves all quadratic terms intact.
    const lunar=force(moon,384400,moon.mass/O.rebuild.moon,.685,o1,m2);
    const solar=force(b,1,s.bodies[0].mass,.315,p1,s2);
    return (lunar+solar)*Math.cbrt(b.mass);
  }
  // Heights relative to mean water. Sample around 'now' as well as ahead,
  // so a turn a few seconds away cannot slip between the first two samples.
  function tideTable(sys){
    const b=sys.bodies[2],m=sys.bodies[b.moon];
    const speed=Math.max(1,Math.abs(b.spin),b.rate/O.period(b,sys.bodies),m.rate/O.period(m,sys.bodies));
    const count=Math.min(720,Math.ceil(96*speed)),step=1/count;
    const level=t=>tide(sys,sys.day+t),points=[level(0)];
    const rise=level(step/16)-level(-step/16);
    const table={height:points[0],trend:Math.abs(rise)<.00002?0:Math.sign(rise),points,high:null,low:null};
    let left=level(-step),mid=points[0];
    for(let n=1;n<=count*2;n++){
      const right=level(n*step);
      if(n<=count)points.push(right);
      const sign=mid>left&&mid>=right?1:mid<left&&mid<=right?-1:0;
      const kind=sign>0?'high':'low';
      if(sign&&!table[kind]){
        let a=(n-2)*step,z=n*step;
        for(let k=0;k<25;k++){
          const x=(2*a+z)/3,y=(a+2*z)/3;
          if(sign*(level(x)-level(y))<0)a=x;else z=y;
        }
        const t=(a+z)/2;
        if(t>1/86400&&sys.day+t<=1e7)table[kind]={day:sys.day+t,height:level(t)};
      }
      if(n>=count&&table.high&&table.low)break;
      left=mid;mid=right;
    }
    return table;
  }
  // Local apparent coordinates use a small horizon refraction approximation.
  // Geometric altitudes are retained for twilight and lighting calculations.
  function locate(vector,radius,name,id){
    const {alt,az}=angles(vector);
    const bend=.5667/(1+Math.max(0,alt)*.52)*smooth((90-alt)/15)*smooth((alt+2)/1.1);
    const size=Math.asin(clamp(radius/(Math.hypot(...vector)||1)))/deg;
    return {id,name,az,alt,apparent:alt+bend,size,dir:direction(az,alt+bend)};
  }
  // Project both lights separately from the observer, including parallax
  // and refraction. Only the pointer uses their apparent midpoint.
  function reserveSight(sys,obs){
    const pair=O.l5Pair(sys);
    if(!pair)return null;
    const lights=pair.parts.map(b=>{
      const v=diff(b.pos,obs.pos),r=Math.hypot(...b.pos),distance=Math.hypot(...v);
      const sight=locate(obs.local(v),b.radius/O.AU,b.name,b.id);
      const cos=Math.max(-1,Math.min(1,dot(unit(b.pos),unit(v))));
      const phase=Math.acos(cos),lambert=(Math.sin(phase)+(Math.PI-phase)*cos)/Math.PI;
      // Reflected flux in relative units. Compress the range for display.
      const flux=b.albedo*lambert*(b.radius/(r*distance))**2;
      return {...sight,color:b.color,glow:clamp(Math.sqrt(flux)/1500),distance};
    });
    const [a,b]=lights,dir=unit(a.dir.map((x,i)=>x+b.dir[i]));
    const separation=O.separation(a.dir,b.dir),{az,alt:apparent}=angles(dir);
    const size=separation/2+Math.max(a.size,b.size);
    return {id:'l5',name:'L5 reserve',lights,separation,dir,az,apparent,size,alt:(a.alt+b.alt)/2};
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
    const sun=locate(local(scale(pos,-O.AU)),O.radiusKm(sys.bodies[0]),'Sun',0);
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
    const event=O.shower(sys),reserve=reserveSight(sys,obs);
    const objects=[sun,moon,...planets];
    if(reserve)objects.push(reserve);
    return {obs,sun,moon,planets,reserve,event,radiants:radiants(sys,obs,event),
      objects,weather:W.sample(sys)};
  }
  // The globe weather fields use pixel centers. Interpolate between two
  // rows so the local sample is independent of the preview's zoom level.
  function conditions(field,weather,solarHour=12){
    let cloud=.28;
    if(field){
      W.prepare(field,weather,true);
      const x=(site.lon+180)/360*field.w-.5,y=(90-site.lat)/180*field.h-.5;
      const i=Math.floor(y),v=y-i;
      cloud=(1-v)*W.cover(field,field.rows[i],x,i)+v*W.cover(field,field.rows[i+1],x,i+1);
    }
    // Maritime seasonal lag and afternoon sea breeze. All changes depend
    // on the sampled clock, including gusts and the passage of a front.
    const {phase:p,front:f}=weather,storm=f.intensity;
    if(!field)cloud+=storm*(1-cloud);
    const summer=.5+.5*Math.cos(p-1.53),afternoon=Math.cos((solarHour-15)*Math.PI/12);
    const gust=.5+.25*Math.sin(137*p)+.25*Math.cos(331*p+1);
    const breeze=summer*(.5+.5*afternoon);
    const temperature=4.5+12*summer+(2.8+1.2*summer)*afternoon*(1-.7*cloud)+
      2.9*Math.sin(18*p)+1.7*Math.cos(49*p)-3.3*storm;
    const wind=3+12*gust+12*breeze+(30+17*gust)*storm;
    const from=wrap(258+39*Math.sin(24*p)+28*Math.sin(71*p)-storm*(140-164*f.shift));
    const pressure=1016+5*Math.sin(17*p)+4*Math.cos(32*p)-29*storm;
    const rain=clamp(smooth((cloud-.53)/.37)*(.34+.35*gust)+.85*storm**2);
    const snow=temperature<1;
    const fog=smooth((14-wind)/10)*smooth((cloud-.18)/.39)*smooth((.16-afternoon)/.9);
    const description=rain>.12?(snow?'Snow':rain>.68?'Heavy rain':rain>.34?'Rain':'Drizzle'):
      fog>.32?'Sea fog':cloud>.59?'Overcast':cloud>.26?'Broken cloud':cloud>.095?'Scattered cloud':'Mostly clear';
    return {cloud,rain,snow,fog,wind,from,temperature,pressure,description};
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
  // Labels are a pointing aid. Determine them from apparent positions alone,
  // independent of the visibility of the bodies in the rendered sky.
  function skyLabels(objects,cam,w,h,measure,reserved=[]){
    const targets=[];
    for(const b of objects){
      if(b.apparent+b.size<0)continue;
      const p=cam.project(b.dir);
      if(!p||p.x<0||p.x>=w||p.y<0||p.y>=h)continue;
      const r=Math.max(4,cam.f*Math.tan(b.size*deg)/p.depth+3);
      targets.push({name:b.name,x:p.x,y:p.y,r});
    }
    const blocked=[...reserved,...targets.map(({x,y,r})=>({left:x-r,top:y-r,right:x+r,bottom:y+r}))];
    for(const t of targets){
      const width=measure(t.name);
      const overlaps=box=>blocked.some(b=>box.left<b.right&&box.right>b.left&&box.top<b.bottom&&box.bottom>b.top);
      // Try either side, then stack nearby names instead of dropping one.
      let box;
      for(let row=0;row<h/10;row++){
        const y=t.y+Math.ceil(row/2)*(row%2?-20:20);
        if(y<12||y>h-12)continue;
        for(const x of [t.x+t.r+6,t.x-t.r-6-width,t.x-width/2]){
          const left=Math.max(7,Math.min(w-width-7,x));
          const option={left:left-3,right:left+width+3,top:y-9,bottom:y+9};
          if(!overlaps(option)){box=option;break;}
        }
        if(box)break;
      }
      // A very small canvas can run out of space. Keep the name in frame.
      t.tx=box?box.left+3:Math.max(5,Math.min(w-width-5,t.x));
      t.ty=box?box.top+9:Math.max(10,Math.min(h-10,t.y));
      t.width=width;
      if(box)blocked.push(box);
    }
    return targets;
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
  // Find a clear dusk with the pair well separated. Prefer nearer
  // evenings and return the best available window within two weeks.
  function doubleEvening(sys,field,weather=true){
    if(sys.reserves?.l5===0)return null;
    let best=0,time=null;
    const step=1/(96*Math.max(1,Math.abs(sys.bodies[2].spin)));
    for(let i=1;i<=14/step;i++){
      const day=sys.day+i*step;
      if(day>1e7)break;
      const s=at(sys,day),obs=observer(s);
      if(obs.solarHour<12||obs.sun[2]>-.14)continue;
      const target=reserveSight(s,obs);
      if(target.alt<4)continue;
      const air=weather?conditions(field,W.sample(s),obs.solarHour):null;
      const clarity=air?(1-.94*air.cloud)*(1-.9*air.rain)*(1-.8*air.fog):1;
      const score=target.separation*clarity*smooth(target.alt/20)*smooth(-obs.sun[2]*4)/(1+i*step*.022);
      if(score>best){best=score;time=day;}
    }
    return time;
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
        const {cloud,fog}=conditions(field,W.sample(s),obs.solarHour);
        const score=r.strength*Math.sqrt(r.dir[2])*(1-.88*cloud)*(1-.8*fog)*smooth(-obs.sun[2]*5);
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
  return {site,waterline,peaks,profile,relief,dot,cross,unit,clamp,smooth,direction,angles,observer,tide,tideTable,sample,conditions,
    camera,skyLabels,sunlightEvent,doubleEvening,showerNight,trails};
})();
if(typeof module!=='undefined')module.exports=Horizon;
