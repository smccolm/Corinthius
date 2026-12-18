// Distances are AU for stellar orbits, km for moons. Time is in days.
// Mass units are solar masses for the star and Earth masses elsewhere.
// GM values and element rotations follow JPL Solar System Dynamics.
const Orbits = (() => {
  const TAU = Math.PI * 2, deg = TAU / 360, AU = 149597870.7;
  const AUperLy = 299792.458 * 86400 * 365.25 / AU;
  const kmPerLy = AUperLy * AU;
  const centralVelocity = [11,14,7];
  const beltMass = .004, beltCount = 1550, dwarfShare = 62 / beltCount;
  const rebuild={source:1.32,planet:1,moon:.0123,inner:1,outer:1.31,rockAlloy:.32,moonAlloy:.01};
  const l5MetalShare=((rebuild.source-rebuild.planet)*rebuild.rockAlloy-rebuild.moon*rebuild.moonAlloy)/
    (rebuild.source-rebuild.planet-rebuild.moon);
  function residue(source=rebuild.source){
    const left=Math.max(0,source-rebuild.planet-rebuild.moon);
    return {l5:Number((left*.99).toPrecision(14)),debris:Number((left*.01).toPrecision(14))};
  }
  const sunGM = 132712440041.27942, earthGM = 398600.435507;
  const wrap = x => x - 360 * Math.floor(x / 360);
  const sind = x => Math.sin(x * deg), cosd = x => Math.cos(x * deg);
  function random(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  // The labels are positional identifiers. All numeric choices are editable examples.
  function create(legacy=false) {
    const bodies = [];
    function add(name, kind, color, size, mass, a, e, inc, node, peri, phase, tilt, spin, parent = 0) {
      bodies.push({id:bodies.length, name, kind, color, size, mass, a, e, inc, node, peri,
        phase, tilt, spin, parent, rate:1, spin0:0});
    }
    add('Star', 'star', '#ffd07b', 23, 1, 0, 0, 0, 0, 0, 0, 6, .04);
    bodies[0].velocity=centralVelocity.slice();
    add('Rocky I', 'rock', '#e58e66', 8, .47, .46, .054, 4, 12, 31, 145, 12, .68);
    if(legacy)add('Rocky II','rock','#c6bc9c',10,1.32,1.31,.07,2,62,99,145,24,1.07);
    else add('Corinthius','rock','#488ac8',13,rebuild.planet,rebuild.inner,0,0,0,0,28,24.2,1.0027379);
    add('Giant I', 'gas', '#e1a775', 20, 284, 5.45, .048, 2, 45, 22, 78, 14, 2.25);
    add('Giant II', 'gas', '#85bcd8', 17, 129, 11.2, .063, 3, 18, 40, 287, 28, 1.86);
    add('Dwarf I', 'dwarf', '#b7c5d4', 5, .002, 17, .1, 9, 81, 31, 115, 39, .4);
    add('Protoplanet I', 'proto', '#b4a7dd', 6, .073, 22, .08, 6, 11, 8, 46, 17, .86);
    add('Dwarf II', 'dwarf', '#b7c5d4', 5, .004, 31, .19, 11, 7, 72, 94, 51, .28);
    add('Protoplanet II', 'proto', '#b4a7dd', 6, .035, 39, .12, 13, 21, 11, 250, 7, .59);
    add('Dwarf III', 'dwarf', '#b7c5d4', 5, .001, 43, .11, 7, 0, 16, 10, 63, .6);
    const rng = random(230);
    for (const host of [3, 4]) {
      const planet = bodies[host];
      for (let j = 0; j < (host === 3 ? 9 : 8); j++) {
        const a = (host === 3 ? 230000 : 183000) * 1.47 ** j;
        const mass = .00004 + .018 * rng() ** 3;
        add(planet.name + ' · Moon ' + (j + 1), 'moon', j%2 ? '#c8d6da' : '#ceb79d',
          4 + Math.cbrt(mass)*15, mass, a, .005 + rng()*.054,
          j >= 6 ? 8 + rng()*19 : 2+rng()*3, 32+rng()*18, rng()*360,
          rng()*360, 2 + rng()*12, .1, host);
        bodies.at(-1).spin = 1 / period(bodies.at(-1), bodies);
      }
    }
    if (!legacy) populate(bodies,add);
    return {bodies, day:0, dustOffset:0, precession:false, starVelocities:{}};
  }

  // Distinct period ratios and satellite families. These are initial conditions,
  // not the result of an integration of capture, migration or resonance locking.
  const rings = {
    3: {inner:105000,outer:155000,color:'#e4bd92'},
    4: {inner:85000,outer:143000,color:'#c3e2f1'}
  };
  function populate(bodies,add) {
    const rng=random(527);
    const profiles=[
      ['Volcanic highlands','sulfur'],['Ice over rock','ocean'],['Fractured ice','ocean'],
      ['Iron-rich mantle','stone'],['Brine basins','ocean'],['Ice plains','ice'],
      ['Dark crater fields','carbon'],['Rock and ice','ocean'],['Frozen volatiles','ice']
    ];
    for (const host of [3,4]){
      const first=host===3 ? 10 : 19, planet=bodies[host];
      // Keep the original mass inventory of large moons, splitting one into a pair.
      if(host===3) bodies[17].mass*=.7;
      const orbits=host===3 ? [265000,0,0,965000,1340000,1900000,2570000,3520000,4920000]
        : [211000,0,473000,0,991000,1310000,1920000,2840000];
      orbits.forEach((a,i)=>{
        const b=bodies[first+i], base=bodies[first+(i===3 ? 2 : 0)];
        const ratio=host===3 ? 2**i : i===1 ? 1.5 : 2;
        b.a=a || base.a*Math.cbrt(ratio**2*(planet.mass+b.mass)/(planet.mass+base.mass));
        b.e=[.006,.009,.003,.008,.016,.023,.062,.012,.042][i];
        b.inc=i<6 ? .1+1.3*rng() : 3+7*rng();
        b.tilt=i<6 ? 2*rng() : b.tilt;
        b.spin=1/period(b,bodies);
        [b.terrain,b.material]=profiles[i];
        b.color=['#fbb764','#c5e2e8','#96b6ce','#c39172','#95c5ce','#ddd9d4','#91877e','#c3d7dc','#8996af'][i];
        b.family='major';
      });
    }
    function satellite(host,name,family,mass,a,e,inc,material,color,size){
      add(bodies[host].name+' · '+name,'moon',color,size,mass,a,e,inc,
        360*rng(),360*rng(),360*rng(),rng()*12,.2+rng()*4,host);
      return Object.assign(bodies.at(-1),{family,material});
    }
    for(const host of [3,4]){
      const ring=rings[host];
      const inner=satellite(host,'Inner shepherd','shepherd',2e-9,ring.inner*.97,.001,.08,'stone','#e3c9a9',4);
      const outer=satellite(host,'Outer shepherd','shepherd',4e-9,ring.outer*1.03,.001,.12,'ice','#d0e4ee',4);
      for(const b of [inner,outer]) b.spin=1/period(b,bodies);
    }
    // Binary separation and submoon orbit are specified in km relative to Moon 8.
    const companion=satellite(17,'Companion','binary',bodies[17].mass*3/7,14800,.025,4,'ocean','#a6cadb',19);
    const sub=satellite(26,'Submoon','submoon',2.3e-10,14000,.045,14,'carbon','#c1aca3',7);
    for(const b of [companion,sub]) {
      bodies[b.parent].companion=b.id;
      b.spin=1/period(b,bodies);
    }
    bodies[17].spin=companion.spin;
    // Captured populations, in overlapping prograde and retrograde groups.
    for(const host of [3,4]) {
      const count=host===3 ? 112 : 128;
      for(let i=0;i<count;i++){
        const retro=i%4!==0;
        const a=(host===3 ? 8.4e6 : 6.4e6)+(host===3 ? 11.5e6 : 22e6)*rng();
        const b=satellite(host,'Irregular '+(i+1),'irregular',1e-12+3e-8*rng()**9,
          a,.06+(.19+.11*retro)*rng(),retro ? 135+43*rng() : 18+26*rng(),
          ['carbon','stone','ice','metal'][Math.floor(rng()*4)],retro ? '#e8ac87' : '#9acddd',1.8);
        b.tilt=90*rng();
      }
    }
    // Append the resolved dwarf so earlier save files keep their body IDs.
    add('Belt dwarf','dwarf','#b8ada2',7,beltMass*dwarfShare,2.77,.072,9,83,56,118,4,2.63);
    Object.assign(bodies.at(-1),{material:'carbon',region:'asteroids'});
    add('Corinthius · Moon','moon','#c8c6c1',6,rebuild.moon,384400,.0549,5.145,125,318,90,6.68,0,2);
    const moon=Object.assign(bodies.at(-1),{material:'lunar',family:'lunar'});
    bodies[2].moon=moon.id;
    moon.spin=1/period(moon,bodies);
    moon.spin0=wrap(moon.node+moon.peri+moon.phase+180);
  }
  const kgEarth=earthGM*1e9/6.67430e-11;
  const massEarth=b=>b.mass*(b.id ? 1 : sunGM/earthGM);
  function radiusKm(b){
    if(!b.id)return 695700;
    if(b.moon)return 6371*Math.cbrt(b.mass);
    if(b.family==='lunar')return 1737.4*Math.cbrt(b.mass/rebuild.moon);
    if(b.kind==='gas')return (b.id===3 ? 70400 : 60300);
    const density=({ice:1350,ocean:2100,stone:3400,metal:5300,sulfur:3500,carbon:1850})[b.material]||3000;
    return Math.cbrt(3*massEarth(b)*kgEarth/(4*Math.PI*density))/1000;
  }
  // Low-eccentricity, synchronous reference heat flux (Nimmo et al. 2023).
  // No feedback on the orbit. The assumed response k2/Q = .003 is illustrative.
  function heat(b,bodies){
    if(b.family!=='major'||b.e>.1||b.companion!=null||b.rate!==1||
        Math.abs(b.spin*period(b,bodies)-1)>.001)return null;
    const n=TAU/(86400*period(b,bodies));
    return 10.5*.003*n**5*(radiusKm(b)*1000)**3*b.e**2/(4*Math.PI*6.67430e-11);
  }

  function period(b, bodies) {
    if (!b.id) return Infinity;
    const satelliteMass=b.mass+(bodies[b.companion??b.moon]?.mass||0);
    const gm = (b.parent ? earthGM : sunGM)*bodies[b.parent].mass + earthGM*satelliteMass;
    const kepler=TAU * Math.sqrt((b.a * (b.parent ? 1 : AU))**3 / gm) / 86400;
    if(b.family!=='lunar')return kepler;
    // Average in-plane stellar tide +GM* r / (2 R^3). Expand the period
    // to first order, limiting the estimate at the Hill radius. This
    // approximation assumes a nearly circular orbit well inside that limit.
    const tide=sunGM*bodies[0].mass/gm*(b.a/(bodies[b.parent].a*AU))**3;
    return kepler*(1+Math.min(tide,1/3)/4);
  }
  // Perifocal x, y and orbital north in a common right-handed reference frame.
  function frame(b) {
    const c = cosd(b.node), s = sind(b.node), i = cosd(b.inc), j = sind(b.inc);
    const p = cosd(b.peri), q = sind(b.peri);
    return [[c*p-s*i*q, s*p+c*i*q, j*q], [-c*q-s*i*p, -s*q+c*i*p, j*p], [s*j,-c*j,i]];
  }
  function eccentric(mean, e) {
    const m = (wrap(mean+180)-180)*deg;
    let E = m;
    for (let i=0; i<14; i++) {
      const d = (E - e*Math.sin(E) - m) / (1 - e*Math.cos(E));
      E -= d;
      if (Math.abs(d) < 1e-13) break;
    }
    return E;
  }
  function point(b, axes, E) {
    const x = b.a * (Math.cos(E)-b.e), y = b.a * Math.sqrt(1-b.e*b.e)*Math.sin(E);
    return axes[0].map((v,k) => v*x + axes[1][k]*y);
  }
  function transform(frame, v) {
    return v.map((_,i)=>frame[0][i]*v[0]+frame[1][i]*v[1]+frame[2][i]*v[2]);
  }
  // Moon elements use the host's equator. The optional slow motions are
  // prescribed and time-symmetric. Rates are illustrative, not measured.
  const apsidalYears=b=>b.family==='lunar' ? 8.85 : b.region==='asteroids' ? 42000 : b.parent ? 35+b.id*6 : b.id ? 22000+b.id*7600 : Infinity;
  function axesAt(b,sys,day=sys.day,advance=true) {
    const years=sys.precession ? day/365.25 : 0;
    // A circular orbit has no periapsis to advance. Use the original plane
    // as the lunar reference instead of the tilted planetary equator.
    if(b.moon&&b.e===0&&b.inc===0)return frame(b);
    if(b.family==='lunar'){
      const regression=360*years/18.6;
      const local=frame({...b,node:b.node-regression,peri:b.peri+(advance?regression+360*years/8.85:0)});
      const plane=axesAt(sys.bodies[b.parent],sys,day,false);
      return local.map(v=>transform(plane,v));
    }
    const drift=years*360/apsidalYears(b);
    const axes=frame({...b,peri:b.peri+(advance ? drift : 0),node:b.node-.37*drift});
    if(!b.parent)return axes;
    const basis=spinAxes(sys.bodies[b.parent],sys,day);
    return axes.map(v=>transform(basis,v));
  }
  function spinAxes(b,sys,day=sys.day) {
    const years=sys.precession ? day/365.25 : 0;
    if(b.family==='lunar'){
      // Cassini state. The orbital pole and spin pole straddle the
      // ecliptic pole, precessing together as the node regresses.
      const node=b.node-360*years/18.6;
      const plane=axesAt(sys.bodies[b.parent],sys,day,false);
      return frame({inc:b.inc-b.tilt,node,peri:-node}).map(v=>transform(plane,v));
    }
    const tilt=b.moon?b.tilt+.86*(cosd(360*years/41000)-1)+.00256*sind(360*years/18.6):
      b.tilt+.3*sind(360*years/(13+b.id));
    const azimuth=b.moon?-360*years/25771.5:360*years/(16000+1800*b.id);
    const equator=frame({inc:tilt,node:azimuth,peri:-azimuth});
    // Keep the spin reference independent of apsidal advance.
    const orbit=axesAt(b,sys,day,false);
    return equator.map(v=>transform(orbit,v));
  }
  function sunspots(day) {
    const cycle=365.25*11.5, k=Math.floor(day/cycle), phase=day/cycle-k;
    const activity=Math.sin(phase*Math.PI)**2, patches=[];
    for(let slot=Math.floor(day/9)-4;slot<=Math.floor(day/9);slot++){
      const rng=random(slot*91733+125), age=day-9*slot, duration=10+25*rng();
      if(age>=duration || rng()>.08+.88*activity)continue;
      const lat=(rng()<.5 ? -1 : 1)*(31-25*phase+5*rng())*deg, lon=TAU*rng();
      const size=(.035+.062*rng())*Math.sin(Math.PI*age/duration);
      for(let j=0;j<2;j++)patches.push({lat:lat+j*.019,lon:lon+j*.102,r:size*(1-.36*j)});
    }
    return {activity,patches};
  }
  // Preserve the lunar sidereal rate as the line of apsides turns.
  const anomalyRate=(b,sys)=>b.rate/period(b,sys.bodies)-
    (b.family==='lunar'&&sys.precession ? 1/(365.25*8.85) : 0);
  const angle = (b, sys) => wrap(b.phase + 360 * sys.day * anomalyRate(b,sys));
  const rotation = (b, sys) => wrap(b.spin0 + 360 * sys.day * b.spin);
  function state(b, sys) {
    const axes = axesAt(b,sys), E = eccentric(angle(b,sys), b.e);
    const pos = point(b,axes,E), r = 1-b.e*Math.cos(E);
    const speed = TAU*b.a*(b.parent ? 1 : AU)/(period(b,sys.bodies)*86400)
      * Math.sqrt((2-r)/r)*Math.abs(b.rate);
    return {axes, E, pos, speed, rotation:rotation(b,sys)};
  }
  // The 1 AU trajectory belongs to the pair's barycenter. The relative
  // lunar orbit is in km and both returned stellar positions are in AU.
  function lunarPair(sys){
    const planet=sys.bodies[2],moon=sys.bodies[planet.moon],mu=moon.mass/(planet.mass+moon.mass);
    const center=state(planet,sys).pos,delta=state(moon,sys).pos;
    const offset=f=>center.map((x,i)=>x+delta[i]*f/AU);
    return {planet:offset(-mu),moon:offset(1-mu),center,delta,mu};
  }
  // The overview fits the orbits at apoapsis. Its physical scale stays
  // fixed through rotation and playback, including when a moon is selected.
  function systemExtentKm(sys){
    return AU*Math.max(48,...sys.bodies.filter(b=>!b.parent).map(b=>b.a*(1+b.e)));
  }
  // Resolve the hierarchy in kilometres, in parent-before-child order.
  // A paired primary's Kepler ellipse describes the pair's barycenter.
  function systemFrame(sys){
    const entries=sys.bodies.map(b=>({b,st:state(b,sys),radius:radiusKm(b)}));
    const zero=[0,0,0];
    for(const entry of entries){
      const {b,st}=entry,parent=entries[b.parent];
      entry.origin=b.parent?parent.pos:zero;
      entry.unit=b.parent?1:AU;
      if(b.parent&&parent.barycenter){
        entry.origin=parent.barycenter;
        entry.unit=parent.b.mass/(parent.b.mass+b.mass);
      }
      entry.pos=entry.origin.map((x,i)=>x+st.pos[i]*entry.unit);
      const child=entries[b.moon??b.companion];
      if(child){
        const mu=child.b.mass/(b.mass+child.b.mass);
        entry.barycenter=entry.pos;
        entry.pos=entry.pos.map((x,i)=>x-child.st.pos[i]*mu);
      }
    }
    return entries;
  }
  function systemProjection(sys,selected,zoom,fitRadius,cam,material){
    const entries=systemFrame(sys),reserve=l5Pair(sys);
    const focus=selected==='l5'&&reserve;
    const kmPerPixel=(focus?reserve.separation*.8:systemExtentKm(sys))/(fitRadius*zoom);
    // Keep the star centered at Fit, then ease the selected body into
    // the center as the field narrows. Subtract before rotating for precision.
    const follow=1-1/Math.max(1,zoom)**2;
    const target=focus&&(reserve.parts.find(b=>b.material===material)??reserve.parts[1]);
    const center=focus?reserve.center.map((x,i)=>(x+follow*(target.pos[i]-x))*AU):
      entries[selected==='l5'?0:selected].pos.map(x=>x*follow);
    const project=pos=>cam(pos.map((x,i)=>(x-center[i])/kmPerPixel));
    if(reserve){
      const origin=reserve.center.map(x=>x*AU);
      for(const b of reserve.parts){
        const st={axes:reserve.axes,spinFrame:reserve.axes,rotation:reserve.phase};
        entries.push({b,st,origin,unit:1,pos:b.pos.map(x=>x*AU),radius:b.radius});
      }
    }
    for(const entry of entries){
      entry.xyz=project(entry.pos);
      entry.r=entry.radius/kmPerPixel;
    }
    return {entries,kmPerPixel,project,reserve};
  }
  const dustDay = sys => sys.dustOffset + sys.day * Math.sqrt(sys.bodies[0].mass);
  // Rebase at the current instant. Changing a clock rate must never teleport a body.
  function edit(sys,b,key,value) {
    const phases = sys.bodies.map(x => angle(x,sys));
    const moon=sys.bodies[sys.bodies[2].moon];
    const locked=moon&&Math.abs(moon.spin*period(moon,sys.bodies)-moon.rate)<1e-10;
    const spin = rotation(b,sys), dust = dustDay(sys);
    b[key] = value;
    if (key === 'spin') b.spin0 = wrap(spin - 360*sys.day*b.spin);
    if(locked&&b===moon&&['node','peri','phase'].includes(key))
      moon.spin0=wrap(moon.node+moon.peri+moon.phase+180);
    if (['mass','rate','a'].includes(key)) {
      for (const x of sys.bodies) {
        if (x === b || (key === 'mass' && (x.parent === b.id || x.companion===b.id||x.moon===b.id))||
            (x===moon&&(!b.id||b.moon&&key==='a')))
          x.phase = wrap(phases[x.id] - 360*sys.day*anomalyRate(x,sys));
      }
      if(locked&&(!b.id||b===moon||b.moon)){
        const before=rotation(moon,sys);
        moon.spin=moon.rate/period(moon,sys.bodies);
        moon.spin0=wrap(before-360*sys.day*moon.spin);
      }
      if (!b.id) sys.dustOffset = dust - sys.day * Math.sqrt(b.mass);
    }
  }
  // Prescribed station keeping. Rotate the instantaneous radius vector by
  // -60° in the planet's own orbital plane, even after orbital edits.
  function l5(sys){
    const {pos,axes:[,,n]}=state(sys.bodies[2],sys);
    return pos.map((x,i)=>{
      const j=(i+1)%3,k=(i+2)%3;
      return .5*x-Math.sqrt(.75)*(n[j]*pos[k]-n[k]*pos[j]);
    });
  }
  // The machines keep the common center at L5. Resolve the internal
  // circular orbit in km, with phase zero along the day-zero +X axis.
  // These are two portions of the existing ledger, never extra masses.
  function l5Pair(sys){
    const mass=sys.reserves?.l5??residue().l5;
    if(!mass)return null;
    const center=l5(sys),separation=100000;
    const days=TAU*Math.sqrt(separation**3/(earthGM*mass))/86400;
    const phase=wrap(360*(sys.day%days)/days);
    const axes=axesAt(sys.bodies[2],sys,sys.day,false);
    const direction=axes[0].map((u,i)=>u*cosd(phase)+axes[1][i]*sind(phase));
    function part(id,name,fraction,sign,density,color,albedo){
      const a=separation*(1-fraction),pos=center.map((x,i)=>x+sign*a*direction[i]/AU);
      const radius=Math.cbrt(3*mass*fraction*kgEarth/(4*Math.PI*density))/1000;
      return {id,name,reserve:'l5',material:'l5'+name,mass:mass*fraction,pos,radius,a,e:0,color,albedo};
    }
    const parts=[part(-1,'Metal',l5MetalShare,1,7800,'#ffc887',.24),
      part(-2,'Silicate',1-l5MetalShare,-1,3500,'#bcdbff',.18)];
    return {center,separation,days,phase,axes,parts};
  }
  // Independent eccentric, inclined dust orbits. Each dense stream has a
  // node at perihelion on the 1 AU circle. The diffuse population fills
  // the intervening annulus. Tracers sample a continuous mass inventory.
  function grain(q,Q,node,inc,phase){
    const a=(q+Q)/2,e=(Q-q)/(Q+q),axes=frame({node,inc,peri:0});
    return {a,e,axes,phase,node,n:360*86400/TAU*Math.sqrt(sunGM/(a*AU)**3)};
  }
  const streams=[28,116,208,302].map((node,i)=>({
    ...grain(1,1.31,node,[9,14,11,17][i],0),name:['I','II','III','IV'][i],width:.006
  }));
  // A descending branch shares each perihelion. Split only the fine grit
  // between the two planes so both hemispheres get a visible radiant.
  for(const s of streams)s.descending=grain(1,1.31,s.node,-Math.asin(s.axes[1][2])/deg,0);
  function debris(){
    const rng=random(7013),grains=[];
    for(let i=0;i<2400;i++){
      const stream=i<960?streams[i%4]:null;
      const q=stream?1:1+.31*rng();
      const Q=stream?1.31-.012*rng():q+(1.31-q)*rng();
      const node=stream?stream.node+(rng()-.5)*3:rng()*360;
      const inc=stream?Math.asin(stream.axes[1][2])/deg+(rng()-.5)*.6:(rng()-.5)*4;
      const chunk=rng()<.06;
      const mirror=stream&&!chunk&&i%8>=4;
      grains.push({...grain(q,Q,node,mirror?-inc:inc,rng()*360),chunk,stream,
        size:chunk?1.3+rng()*1.35:.45+rng()*.85});
    }
    return grains;
  }
  const grainPosition=(g,day)=>point(g,g.axes,eccentric(g.phase+g.n*day,g.e));
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  // Distance to the stream centerline at the projected true anomaly.
  // Use the 3D envelope, never the camera projection or enlarged radii.
  function shower(sys,day=sys.day){
    const home=sys.bodies[2],snapshot=day===sys.day?sys:{...sys,day};
    const {pos}=state(home,snapshot);
    let nearest;
    for(const stream of streams){
      const distance=branch=>{
        const [u,v,n]=branch.axes,x=dot(pos,u),y=dot(pos,v),r=Math.hypot(x,y);
        const radius=branch.a*(1-branch.e**2)/(1+branch.e*x/(r||1));
        return Math.hypot(r-radius,dot(pos,n));
      };
      const ascending=distance(stream),descending=distance(stream.descending);
      const gap=Math.min(ascending,descending);
      if(!nearest||gap<nearest.gap){
        const strength=d=>sys.reserves?.debris===0?0:Math.max(0,1-(d/stream.width)**2);
        nearest={stream,gap,intensity:strength(gap),ascending:strength(ascending),descending:strength(descending)};
      }
    }
    return nearest;
  }
  // Node-relative velocity in AU/day, shared by the orbit and ground views.
  function streamVelocity(sys,branch){
    const position=day=>state(sys.bodies[2],{...sys,day}).pos;
    const a=position(sys.day-.0005),b=position(sys.day+.0005);
    const v=branch.n*deg*branch.a*Math.sqrt((1+branch.e)/(1-branch.e))*Math.sqrt(sys.bodies[0].mass);
    return branch.axes[1].map((x,i)=>v*x-(b[i]-a[i])/.001);
  }
  function crossingDay(sys,direction){
    const b=sys.bodies[2];
    if(!b.rate||sys.reserves?.debris===0||b.a*(1+b.e)<.994||b.a*(1-b.e)>1.316)return null;
    const year=period(b,sys.bodies)/b.rate;
    // Find the local minima in one revolution, including narrow crossings
    // after orbit edits. Refine each minimum in time, in either direction.
    const gap=t=>shower(sys,sys.day+direction*t).gap;
    const h=year/256;
    let a=gap(-h),m=gap(0);
    for(let i=0;i<=256;i++){
      const c=gap((i+1)*h);
      if(m<a&&m<=c){
        let lo=(i-1)*h,hi=(i+1)*h;
        for(let j=0;j<48;j++){
          const l=(2*lo+hi)/3,r=(lo+2*hi)/3;
          if(gap(l)<gap(r))hi=r;else lo=l;
        }
        const t=(lo+hi)/2,day=sys.day+direction*t;
        if(t>year*1e-7&&Math.abs(day)<=1e7&&shower(sys,day).intensity>0)return day;
      }
      a=m;m=c;
    }
    return null;
  }
  const beltRanges=[[2.16,3.88],[29,46]];
  // Circular tracer particles, with fixed orbital planes and reproducible initial phases.
  function belts() {
    const rng = random(4477), chemistry=random(27451), result = [];
    for (const outer of [false,true]) {
      for (let j=0; j<(outer ? 2300 : beltCount); j++) {
        const [lo,hi]=beltRanges[Number(outer)],a=lo+(hi-lo)*rng();
        const axes = frame({inc:(rng()-.5)*(outer ? 13 : 7),node:rng()*360,peri:0});
        const n = 86400 * Math.sqrt(sunGM/(a*AU)**3);
        result.push({outer,a,axes,n,phase:rng()*TAU,size:.4+1.4*rng()**3,mix:chemistry()});
      }
    }
    return result;
  }
  // Lightbox coordinates share the fixed XY reference plane of the orbits.
  // Positions are in light-years. Observer offsets are supplied in AU.
  function direction(lon,lat){
    return [cosd(lon)*cosd(lat),sind(lon)*cosd(lat),sind(lat)];
  }
  function bearing([x,y,z]){
    return {lon:wrap(Math.atan2(y,x)/deg),lat:Math.atan2(z,Math.hypot(x,y))/deg,
      distance:Math.hypot(x,y,z)};
  }
  function sightline(position,observer){
    return position.map((x,i)=>x-observer[i]/AUperLy);
  }
  function separation(a,b){
    const [x,y,z]=a,[u,v,w]=b;
    // atan2 retains precision for sub-arcsecond parallax and near-antipodes.
    return Math.atan2(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u),x*u+y*v+z*w)/deg;
  }
  function neighborhood(){
    const rng=random(61024), stars=[];
    // Uniform solid angle and volume outside the seven-light-year void.
    for(let i=0;i<4096;i++){
      const d=i ? Math.cbrt(7**3+rng()*(70**3-7**3)) : 7;
      const axis=i ? direction(360*rng(),Math.asin(2*rng()-1)/deg) : direction(30,15);
      const pos=axis.map(x=>x*d);
      // Illustrative tint and compressed brightness for visibility.
      const t=rng(), power=.05+4*t**5;
      const color=t<.45?'#ffc49c':t<.65?'#ffe3b9':t<.83?'#fff9ea':'#bbdaff';
      stars.push({pos,...bearing(pos),color,light:Math.sqrt(power)*19,mass:.12+1.38*t**2});
    }
    stars.sort((a,b)=>a.distance-b.distance);
    // Keep the day-zero positions and IDs independent of the velocity seed.
    // Illustrative local disk dispersions in km/s, aligned with our XYZ axes.
    const motion=random(84583);
    const gaussian=()=>Math.sqrt(-2*Math.log(1-motion()))*Math.cos(TAU*motion());
    stars.forEach((s,i)=>{
      const velocity=[33,28,23].map(sigma=>Math.round(gaussian()*sigma*1000)/1000);
      // The first neighbor starts with 20 km/s of relative transverse motion.
      if(i===0){
        velocity[0]=centralVelocity[0]-10;
        velocity[1]=centralVelocity[1]+10*Math.sqrt(3);
        velocity[2]=centralVelocity[2];
      }
      Object.assign(s,{id:i+1,velocity,group:0});
    });
    // Preserve all original IDs as systems. The central star and #1 are single.
    // A binary's catalog position and velocity refer to its barycenter.
    const pairRng=random(6251);
    const candidates=stars.slice(2).map(s=>({s,rank:pairRng()})).sort((a,b)=>a.rank-b.rank);
    for(const s of [stars[1],...candidates.slice(0,1023).map(x=>x.s)]){
      const mass=.08+(s.mass-.08)*pairRng();
      const a=10**(.3+1.95*pairRng()),e=.78*pairRng();
      const axes=frame({node:360*pairRng(),inc:Math.acos(2*pairRng()-1)/deg,peri:360*pairRng()});
      const days=TAU*Math.sqrt((a*AU)**3/(sunGM*(s.mass+mass)))/86400;
      s.binary={mass,a,e,axes,days,phase:360*pairRng()};
    }
    // Compact patches of the original catalog get a shared drift and a
    // small independent spread. Their subsequent motion is unconstrained.
    const groupRng=random(211);
    for(let group=1;group<=8;group++){
      const pool=stars.filter(s=>s.id>3&&!s.group);
      const seed=pool.filter(s=>s.binary&&s.distance>25&&s.distance<58);
      const anchor=seed[Math.floor(groupRng()*seed.length)];
      const d2=s=>s.pos.reduce((sum,x,i)=>sum+(x-anchor.pos[i])**2,0);
      const drift=anchor.velocity;
      for(const s of pool.sort((a,b)=>d2(a)-d2(b)).slice(0,18)){
        s.group=group;
        s.velocity=drift.map(x=>Math.round(1000*(x+1.2*gaussian()))/1000);
      }
    }
    return stars;
  }
  // Bound pairs are solved analytically in their own orbital planes. External
  // forces translate the barycenter. Internal offsets are AU, velocities km/s.
  function binaryState(s,day){
    const b=s.binary,mu=b.mass/(s.mass+b.mass);
    const E=eccentric(b.phase+360*day/b.days,b.e),c=Math.cos(E),q=Math.sin(E);
    const rel=point(b,b.axes,E),speed=TAU*b.a*AU/(86400*b.days*(1-b.e*c));
    const vel=b.axes[0].map((v,i)=>speed*(-q*v+c*Math.sqrt(1-b.e*b.e)*b.axes[1][i]));
    const component=f=>({pos:rel.map(x=>x*f),velocity:vel.map(x=>x*f)});
    return {a:component(-mu),b:component(1-mu),separation:b.a*(1-b.e*c)};
  }
  // Constant-velocity reference, also used to measure the gravity correction.
  const velocityOf=(s,sys)=>sys.starVelocities[s.id]??s.velocity;
  function relativePosition(s,sys,day=sys.day){
    const v=velocityOf(s,sys),home=sys.bodies[0].velocity,t=day*86400/kmPerLy;
    return [s.pos[0]+(v[0]-home[0])*t,s.pos[1]+(v[1]-home[1])*t,s.pos[2]+(v[2]-home[2])*t];
  }
  function stellarMotion(s,sys,sample){
    const pos=sample ? sample.position(s.id) : relativePosition(s,sys),angles=bearing(pos);
    const v=sample ? sample.velocity(s.id) : velocityOf(s,sys).map((x,i)=>x-sys.bodies[0].velocity[i]);
    const d=angles.distance;
    // Positive radial speed means receding. Angular speed excludes parallax.
    const radial=d ? v.reduce((sum,x,i)=>sum+x*pos[i],0)/d : 0;
    const transverse=Math.hypot(...v.map((x,i)=>x-radial*pos[i]/(d||1)));
    const proper=d ? transverse*86400*365.25/(kmPerLy*d)*3600/deg : 0;
    const linear=relativePosition(s,sys);
    const deflection=sample ? AUperLy*Math.hypot(...pos.map((x,i)=>x-linear[i])) : 0;
    return {pos,...angles,radial,proper,deflection};
  }
  // Direct pairwise gravity of system centers in ly, Julian years, solar masses.
  // Separate slowly varying distant forces from nearby and crossing systems.
  // Time checkpoints always grow outward from day zero in both directions.
  function stellarGravity(stars,sys,{block=2048,step=16}={}){
    const speedUnit=kmPerLy/(86400*365.25),G=sunGM*(86400*365.25)**2/kmPerLy**3;
    const soft2=(1000/AUperLy)**2,span=40000,checkpoint=256;
    const mass=Float64Array.from([sys.bodies[0].mass,...stars.map(s=>s.mass+(s.binary?.mass||0))]);
    const p0=Float64Array.from([0,0,0,...stars.flatMap(s=>s.pos)]);
    const v0=Float64Array.from([...sys.bodies[0].velocity,...stars.flatMap(s=>velocityOf(s,sys))],x=>x/speedUnit);
    const n=p0.length,near=[];
    // A linear closest-approach prediction over the clock and trail range
    // picks the pairs that need short steps, including fast edited flybys.
    for(let i=3;i<n;i+=3)for(let j=0;j<i;j+=3){
      const x=p0[j]-p0[i],y=p0[j+1]-p0[i+1],z=p0[j+2]-p0[i+2];
      const u=v0[j]-v0[i],v=v0[j+1]-v0[i+1],w=v0[j+2]-v0[i+2];
      const vv=u*u+v*v+w*w,rr=x*x+y*y+z*z;
      if(rr>8+2*vv*span*span)continue;
      const t=Math.max(-span,Math.min(span,-(x*u+y*v+z*w)/(vv||1)));
      if((x+t*u)**2+(y+t*v)**2+(z+t*w)**2<4)near.push(i,j);
    }
    function closeForces(p,a,sign){
      for(let k=0;k<near.length;k+=2){
        const i=near[k],j=near[k+1];
        const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
        const q=x*x+y*y+z*z+soft2,f=sign*G/(q*Math.sqrt(q));
        const fi=f*mass[j/3],fj=f*mass[i/3];
        a[i]+=x*fi;a[i+1]+=y*fi;a[i+2]+=z*fi;
        a[j]-=x*fj;a[j+1]-=y*fj;a[j+2]-=z*fj;
      }
    }
    function distantForces(start,dt){
      // Midpoint prediction for the slow field. Remove every short-step pair
      // here so its force is applied exactly once by the inner integrator.
      const p=start.p.map((x,i)=>x+start.v[i]*dt*.5),a=new Float64Array(n);
      for(let i=3;i<n;i+=3){
        let ax=0,ay=0,az=0;
        for(let j=0;j<i;j+=3){
          const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
          const q=x*x+y*y+z*z+soft2,f=G/(q*Math.sqrt(q));
          const fi=f*mass[j/3],fj=f*mass[i/3];
          ax+=x*fi;ay+=y*fi;az+=z*fi;
          a[j]-=x*fj;a[j+1]-=y*fj;a[j+2]-=z*fj;
        }
        a[i]+=ax;a[i+1]+=ay;a[i+2]+=az;
      }
      closeForces(p,a,-1);
      return a;
    }
    const acceleration=new Float64Array(n);
    function advance(start,far,dt){
      const p=start.p.slice(),v=start.v.slice(),a=acceleration;
      // Kick, drift, kick. Each step includes the central star's recoil.
      a.set(far);closeForces(p,a,1);
      while(Math.abs(dt)>1e-12){
        const h=Math.sign(dt)*Math.min(step,Math.abs(dt));
        for(let i=0;i<n;i++){v[i]+=h*.5*a[i];p[i]+=v[i]*h;}
        a.set(far);closeForces(p,a,1);
        for(let i=0;i<n;i++)v[i]+=h*.5*a[i];
        dt-=h;
      }
      return {p,v};
    }
    const cache=new Map([[0,{p:p0,v:v0}]]),fields=new Map();
    function integrate(t,dt){
      const dir=Math.sign(dt),key=dir*(Math.floor(Math.abs(t)/block)+1);
      if(!fields.has(key))fields.set(key,distantForces(cache.get(t),dir*block));
      return advance(cache.get(t),fields.get(key),dt);
    }
    const edges=[0,0];
    function sample(day){
      const year=day/365.25,dir=year<0?-1:1,side=year<0?0:1;
      const base=Math.trunc(year/checkpoint)*checkpoint;
      while(Math.abs(edges[side])<Math.abs(base)){
        const t=edges[side],dt=dir*checkpoint;
        cache.set(t+dt,integrate(t,dt));edges[side]+=dt;
      }
      const {p,v}=year===base?cache.get(base):integrate(base,year-base);
      function relative(array,id,scale){
        const i=3*id;
        return [(array[i]-array[0])*scale,(array[i+1]-array[1])*scale,(array[i+2]-array[2])*scale];
      }
      return {position:id=>relative(p,id,1),velocity:id=>relative(v,id,speedUnit),
        absoluteVelocity:id=>Array.from(v.subarray(3*id,3*id+3),x=>x*speedUnit)};
    }
    return {sample};
  }
  return {create, period, frame, axesAt, apsidalYears, spinAxes, sunspots, rings, heat, radiusKm, kgEarth, massEarth,
    beltMass, dwarfShare, direction, bearing, sightline, separation, neighborhood, AUperLy,kmPerLy,
    velocityOf, relativePosition, stellarMotion, stellarGravity, binaryState,
    eccentric, point, angle, rotation, state, edit, lunarPair,systemExtentKm,systemProjection,beltRanges,
    rebuild,residue,l5,l5Pair,l5MetalShare,streams,debris,grainPosition,shower,crossingDay,streamVelocity,
    dustDay, belts, random, deg, TAU, wrap, AU};
})();
if (typeof module !== 'undefined') module.exports = Orbits;
