// A recurring weather calendar for Corinthius. All fields are evaluated at
// orbital phase so that seeking, reverse play and time warps give the same sky.
const Weather=(()=>{
  const O=typeof module!=='undefined' ? require('./orbits.js') : Orbits;
  const {TAU,deg,wrap}=O, year=365, origin=28;
  const mod=(x,n)=>x-n*Math.floor(x/n);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>x*x*(3-2*x);
  const radians=TAU/year;
  const northPeak=330, southPeak=154;
  const reach=(day,peak)=>.5+.5*Math.cos((day-peak)*radians);

  // Peak dates use a 365-part weather year starting 28 degrees after the
  // northern spring equinox. Track anchors are over warm ocean. Stronger
  // storms are spread among the weaker tropical systems in each basin.
  // basin, name at hurricane strength, count, strong count, season start
  // and length, west/east peak longitudes, peak latitude and travel scale
  const basins=[
    ['North Atlantic','Hurricane',14,7,48,170,-72,-40,20,1],
    ['East Pacific','Hurricane',16,9,27,180,-139,-109,16,1],
    ['West Pacific','Typhoon',25,14,12,238,128,162,18,1],
    ['Bay of Bengal','Cyclone',3,1,5,38,84,89,14,.36],
    ['Arabian Sea','Cyclone',2,1,166,42,61,66,16,.4],
    ['South Indian','Cyclone',11,6,205,158,61,90,-17,.86],
    ['Australian region','Cyclone',8,4,217,143,102,115,-18,.58],
    ['South Pacific','Cyclone',6,3,222,144,168,201,-17,.85]
  ];
  function calendar(){
    const random=O.random(10000),tracks=[];
    for(const [basin,kind,count,strong,start,span,west,east,lat,scale] of basins){
      for(let i=0;i<count;i++){
        // More storms near the warm end of summer than at the season edges.
        const f=(i+.25+.5*random())/count;
        const peak=start+span*(.55*f+.45*(.5+Math.asin(2*f-1)/Math.PI));
        const major=Math.floor((i+1)*strong/count)>Math.floor(i*strong/count);
        tracks.push({basin,kind,peak,lon:west+(east-west)*random(),lat:lat+6*random()-3,
          wind:Math.round(major?126+100*random():68+46*random()),scale,
          duration:scale<.5?4+2*random():6+5*random(),turn:random(),seed:TAU*random()});
      }
    }
    // A late southern cyclone straddles day zero. One long Atlantic track
    // crosses open ocean near the height of northern hurricane season.
    Object.assign(tracks.at(-1),{peak:0,lon:-166,lat:-18,wind:173,duration:9});
    Object.assign(tracks[7],{peak:143,lon:-57,lat:21,wind:210,duration:11});
    return tracks.sort((a,b)=>a.peak-b.peak);
  }
  const tracks=calendar();
  // Pacific fronts are separate from the warm-water cyclone catalogue.
  // The same tilted rain band crosses the globe and the Victoria observer.
  const frontRand=O.random(48123);
  const fronts=Array.from({length:68},(_,i)=>{
    const peak=(i+.2+.6*frontRand())*year/68;
    const cold=reach(peak,250);
    return {peak,width:.56+.36*frontRand()+.43*cold,
      strength:(.42+.58*frontRand())*(.5+.5*cold),tilt:.53+.64*frontRand()};
  });
  function frontAt(day){
    const front=fronts[Math.floor(day/year*fronts.length)%fronts.length];
    const age=day-front.peak;
    const t=age/front.width,passage=smooth(clamp(1-Math.abs(t)));
    // Fade each band at its slot edges before drawing the following one.
    const slot=mod(day/year*fronts.length,1);
    const power=front.strength*smooth(clamp(Math.min(slot,1-slot)*5));
    return {age,t,power,tilt:front.tilt,center:-123.35+age*10,width:front.width*10,
      intensity:power*passage,shift:smooth(clamp(.5+t))};
  }
  function nextFront(sys,s=sample(sys)){
    if(!Number.isFinite(s.period))return null;
    let gap=year;
    for(const f of fronts){
      const delta=mod(f.peak-s.day,year);
      if(f.strength>=.56&&delta>1e-5)gap=Math.min(gap,delta);
    }
    const time=sys.day+gap*s.period/year;
    return time<=1e7?time:null;
  }
  function storm(track,day){
    const age=mod(day-track.peak+year/2,year)-year/2;
    const t=age*2/track.duration;
    if(Math.abs(t)>=1)return null;
    const strength=smooth(1-Math.abs(t)),wind=32+(track.wind-32)*strength;
    const sign=Math.sign(track.lat),late=Math.max(0,t);
    const lon=track.lon+track.scale*(-16*t+(10+15*track.turn)*late*late);
    const lat=track.lat+sign*track.scale*(8*t+8*late*late);
    return {track,lon:wrap(lon+180)-180,lat,age,wind,strength,sign,
      name:wind>=119?track.kind:wind>=63?'Tropical storm':'Depression',
      radius:3.5+track.wind/49,rotation:track.seed+sign*age*TAU*.72};
  }
  function sample(sys){
    const b=sys.bodies[2],angle=O.angle(b,sys);
    // Quantize well below one second to cancel roundoff at the year seam.
    const day=mod(Math.round(wrap(angle-origin)*year/360*1e8),year*1e8)/1e8;
    const season=['Spring','Summer','Autumn','Winter'][Math.floor((origin+360*day/year)%360/90)];
    const active=tracks.map(t=>storm(t,day)).filter(Boolean).sort((a,b)=>b.wind-a.wind);
    const period=b.rate?O.period(b,sys.bodies)/b.rate:Infinity;
    return {day,period,season,active,front:frontAt(day),north:reach(day,northPeak),south:reach(day,southPeak),
      heat:Math.sin(day*radians),phase:day*radians};
  }
  // Signed time to a peak or a position on the annual scrubber. The
  // scrubber moves to the closest occurrence, even across the year seam.
  function seek(sys,target,dir=0,s=sample(sys)){
    const {period,day}=s;
    if(!Number.isFinite(period))return null;
    let gap=mod(target-day,year);
    if(dir<0&&gap>1e-7||!dir&&gap>year/2)gap-=year;
    const time=sys.day+gap*period/year;
    return Math.abs(time)<=1e7?time:null;
  }
  function nextStorm(sys,dir,s=sample(sys)){
    const {day}=s;
    let best=null,distance=Infinity;
    for(const t of tracks){
      const delta=mod((t.peak-day)*dir,year);
      if(delta>1e-6&&delta<year-1e-6&&delta<distance){distance=delta;best=t;}
    }
    const time=seek(sys,best.peak,dir,s);
    return time===null?null:{time,track:best};
  }

  // One reusable opacity field per level of the globe texture. Cloud
  // features come from the satellite layer. The coast mask, frayed pack
  // edges and snow threshold are fixed in geographic coordinates.
  function field(w,h,clear,clouds){
    const vapor=new Uint8Array(w*h),edge=new Float32Array(w*h);
    const rows=[],waves=new Float32Array(w);
    const lobes=new Float32Array(w);
    for(let x=0;x<w;x++){
      const l=(x+.5)/w*360-180;
      const sector=(center,width)=>Math.exp(-(((wrap(l-center+180)-180)/width)**2));
      lobes[x]=8*sector(-57,19)+9*sector(156,18)+5*sector(-173,24)-9*sector(10,29);
    }
    for(let y=0;y<h;y++){
      const lat=90-(y+.5)*180/h,a=Math.abs(lat);
      const speed=4+1.2*Math.cos(3*lat*deg);
      // Degrees east per weather day. Trade winds blow west, temperate
      // fronts move east, and polar drift is slower.
      const wind=-speed+14*smooth(clamp((a-16)/25))-11*smooth(clamp((a-54)/23));
      rows.push({lat,wind,storms:[]});
      for(let x=0;x<w;x++){
        const i=y*w+x,l=(x+.5)/w*TAU;
        vapor[i]=clouds[4*i];
        if(a<40)continue;
        const jitter=1.1*Math.sin(9*l)+.7*Math.cos(17*l)+(clouds[4*i]/255-.32)*3.8;
        const sea=clear[4*i+3]>125;
        const limit=sea?(lat>0?76-lobes[x]:70+3*Math.sin(3*l)-2*Math.cos(5*l)):72;
        edge[i]=a-limit+jitter;
      }
    }
    return {w,h,rows,vapor,edge,waves};
  }
  // Advect two overlapping, short-lived cloud fields. New formations
  // develop while old ones dissipate so jets cannot stretch a map forever.
  function prepare(f,s,clouds){
    const {w,h,rows,waves}=f;
    const step=91*s.day/year,slot=Math.floor(step),t=step-slot;
    const shift=k=>mod(k*37,91)/91*w;
    const start=shift(slot),end=shift(slot+1);
    f.clouds=clouds;f.mix=smooth(t);f.scale=year/91*w/360;
    if(clouds)for(let x=0;x<w;x++){
      const l=(x+.5)/w*TAU;
      waves[x]=h/180*(1.2*Math.sin(4*l-11*s.phase)+.8*Math.sin(9*l+21*s.phase));
    }
    for(const row of rows){
      const lat=row.lat,a=Math.abs(lat),pole=lat>=0?s.north:s.south;
      row.sea=lat>0?13*pole:12*pole;
      row.snow=26*pole;
      if(!clouds)continue;
      const flow=row.wind*f.scale;
      row.first=start-flow*t;row.second=end+flow*(1-t);
      row.rise=(6*s.heat+1.8*Math.sin(7*s.phase+lat*deg*3))*h/180;
      const rain=Math.exp(-(((lat-3-9*s.heat)/7)**2));
      const dry=Math.exp(-(((a-27)/8)**2));
      row.humidity=.98+.58*rain-.28*dry+.25*pole*Math.exp(-(((a-49)/14)**2));
      const dy=lat-48.4025;
      row.front=Math.abs(dy)<11?s.front.power*smooth(1-Math.abs(dy)/11):0;
      if(row.front){
        row.center=(s.front.center+dy*s.front.tilt+180)*w/360;
        row.width=s.front.width*w/360;
      }
      row.storms.length=0;
      for(const storm of s.active){
        if(Math.abs(storm.lat-lat)>storm.radius+180/h)continue;
        row.storms.push({storm,cos:Math.cos(storm.lat*deg),x:(storm.lon+180)/360*w,
          y:(90-storm.lat)/180*h,r:storm.radius*w/360});
      }
    }
  }
  function cloud(f,x,y){
    const {w,h,vapor}=f;
    x=mod(x,w);y=Math.max(0,Math.min(h-1.001,y));
    const a=Math.floor(x),b=Math.floor(y),i=b*w+a,j=a===w-1?b*w:i+1;
    const u=x-a,v=y-b;
    return ((1-v)*(vapor[i]*(1-u)+vapor[j]*u)+v*(vapor[i+w]*(1-u)+vapor[j+w]*u))/255;
  }
  // An inward spiral of rain bands around an eyewall. The eye is
  // exaggerated at globe scale. North rotates counterclockwise.
  function vortex(f,c,x,y,base){
    const {storm:s,r}=c;
    const dx=(mod(x-c.x+f.w/2,f.w)-f.w/2)*c.cos/r,dy=(c.y-y)/r;
    const d2=dx*dx+dy*dy;
    if(d2>=1)return base;
    // Wrap patches from the cloud atlas around the eye. The outer bands
    // turn more slowly than the eyewall and are broken up by wind shear.
    const d=Math.sqrt(d2),a=Math.atan2(dy,dx)-s.rotation/(1+2*d);
    const seed=s.track.seed;
    const fine=cloud(f,f.w*(.4+.07*seed+.14*d*Math.cos(a)),f.h*(.51+.23*d*Math.sin(a)));
    const cells=cloud(f,f.w*(.27+.18*d*Math.cos(a+2*d)),f.h*(.53+.34*d*Math.sin(a+2*d)));
    const rough=clamp(.08+.82*fine+.8*cells);
    const dist=d*(.98+.09*Math.sin(a+seed)+.13*rough);
    const phase=a+s.sign*(5.9*dist+.49*rough);
    const band=.5+.5*Math.cos(phase*2+.56*Math.sin(phase*3+seed));
    const wisps=.5+.5*Math.cos(phase*6+4*dist+2*cells);
    const eye=1-smooth(clamp((dist-.029)/.035));
    const core=1-smooth(clamp((dist-.092)/(.18+.18*rough)));
    const spiral=clamp(.053+.45*rough+(.23+.65*rough)*band+.23*wisps);
    const white=(core*(.8+.33*rough)+(1-core)*spiral)*(1-eye*smooth(clamp((s.wind-95)/50)));
    const opacity=s.strength*(1-smooth(clamp((d-.25)/.75)));
    return base+(white-base)*opacity;
  }
  function cover(f,row,x,y){
    const wave=f.waves[Math.floor(x)];
    const a=cloud(f,x+row.first,y+wave-row.rise);
    const b=cloud(f,x+row.second,y+wave-row.rise);
    let value=(a+(b-a)*f.mix)*row.humidity;
    if(row.front){
      const d=Math.abs(x-row.center)/row.width;
      if(d<1)value+=(1-value)*row.front*smooth(1-d)*(.82+.18*a);
    }
    for(const c of row.storms)value=vortex(f,c,x,y,value);
    return Math.min(.99,value);
  }
  function ice(f,row,index,sea){
    if(Math.abs(row.lat)<40)return 0;
    const d=f.edge[index]+(sea?row.sea:row.snow);
    return sea?.94*smooth(clamp((d+1.6)/3.2)):.78*smooth(clamp((d+3)/9));
  }
  return {year,northPeak,southPeak,tracks,sample,seek,nextStorm,nextFront,field,prepare,cover,ice};
})();
if(typeof module!=='undefined')module.exports=Weather;
