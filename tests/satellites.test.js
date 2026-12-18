const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits.js');
const E=require('../elements.js');
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const sum=obj=>Object.values(obj).reduce((a,b)=>a+b,0);

test('two shepherds bracket each ring, and captured objects include both directions',()=>{
  const {bodies}=O.create();
  for(const host of [3,4]){
    const group=bodies.filter(b=>b.parent===host);
    const [inner,outer]=group.filter(b=>b.family==='shepherd');
    assert.ok(inner.a*(1+inner.e)<O.rings[host].inner);
    assert.ok(outer.a*(1-outer.e)>O.rings[host].outer);
    const swarm=group.filter(b=>b.family==='irregular');
    assert.equal(swarm.length,host===3?112:128);
    assert.ok(swarm.some(b=>b.inc<90)&&swarm.some(b=>b.inc>90));
  }
  assert.equal(bodies.filter(b=>b.kind==='moon'&&b.parent!==2).length,263);
  assert.equal(bodies.filter(b=>b.kind==='moon'&&b.parent===2).length,1);
  assert.equal(bodies[31].parent,17);
  assert.equal(bodies[32].parent,26);
  const old=O.create(true).bodies;
  near(bodies[17].mass+bodies[31].mass,old[17].mass);
});

test('initial orbital ratios and reference heating respond to edits',()=>{
  const s=O.create(), b=s.bodies, period=i=>O.period(b[i],b);
  near(period(11)/period(10),2);
  near(period(12)/period(10),4);
  near(period(20)/period(19),1.5);
  near(period(22)/period(21),2);
  const initial=O.heat(b[10],b);
  assert.ok(initial>0);
  b[10].e*=2;
  near(O.heat(b[10],b),initial*4);
  b[10].spin*=1.2;
  assert.equal(O.heat(b[10],b),null);
});

test('precession, spin axes and spots are deterministic across long rewinds',()=>{
  const s=O.create(),b=s.bodies[12];
  s.precession=true;
  const sample=()=>[O.state(b,s),O.spinAxes(b,s),O.sunspots(s.day)];
  const now=sample();
  s.day=365250;
  assert.notDeepEqual(now[0].axes,sample()[0].axes);
  assert.notDeepEqual(now[1],sample()[1]);
  for(const body of s.bodies){
    const axes=O.axesAt(body,s);
    for(const axis of axes)near(Math.hypot(...axis),1);
  }
  near(O.sunspots(365.25*5.75).activity,1);
  s.day=0;
  assert.deepEqual(sample(),now);
});

test('all material recipes conserve mass, including both belts',()=>{
  for(const [,mix] of Object.values(E.recipes)){
    near(sum(mix),1);
    for(const [key,f] of Object.entries(mix))assert.ok(E.names[key]&&f>=0);
  }
  for(const b of O.create().bodies)assert.ok(E.recipes[E.material(b)]);
});

test('regional and whole-system inventories count each source once',()=>{
  const s=O.create();s.reserves=E.initial();
  const get=scope=>E.inventory(s,0,scope);
  const outside=get('outside');
  const primary=s.bodies.filter(b=>b.id&&!b.parent).reduce((m,b)=>m+b.mass,0);
  near(get('moons3').mass+get('moons4').mass+primary+s.bodies[s.bodies[2].moon].mass+sum(s.reserves),outside.mass);
  near(get('system').mass-outside.mass,O.massEarth(s.bodies[0]),1e-8);
  near(sum(outside.fractions),1);
  s.reserves.cloud=1.5;
  near(get('outside').mass,outside.mass+1.5);
  near(get('outside').fractions.H*get('outside').mass-outside.mass*outside.fractions.H,1.5*.74);
  s.bodies[3].mass-=5;
  near(get('outside').mass,outside.mass-3.5);
});

test('the dwarf resolves existing carbonaceous mass without changing the belt mixture',()=>{
  const s={...O.create(),reserves:E.initial()};
  const dwarf=s.bodies.find(b=>b.region==='asteroids');
  assert.equal(dwarf.kind,'dwarf');
  assert.equal(dwarf.parent,0);
  assert.ok(dwarf.a*(1-dwarf.e)>2.16&&dwarf.a*(1+dwarf.e)<3.88);
  const belt=()=>E.inventory(s,0,'asteroids'), all=()=>E.inventory(s,0,'available');
  near(belt().mass,.004);near(dwarf.mass,.00016);
  near(all().mass,2.0852780694473);
  assert.equal(E.beltSamples.filter(p=>!p.outer).length,1488);
  const mix=belt().fractions;
  const original={stone:674,carbon:672,metal:204};
  for(const [key,frac] of Object.entries(mix)){
    const f=Object.entries(original).reduce((sum,[type,n])=>sum+n*(E.recipes[type][1][key]||0)/1550,0);
    near(frac,f,1e-14);
  }
  for(const key of ['P','Cr','Li','He','Co','Cu','Se','I','Au','Pt','Th','U']){
    assert.ok(mix[key]>0&&mix[key]<.01&&E.colors[key]&&E.peak[key]>=mix[key]);
  }
  const originalMass=all().mass;
  const gold=inventory=>inventory.mass*inventory.fractions.Au;
  const before=gold(all()), added=gold(E.inventory(s,dwarf.id,'body'));
  dwarf.mass*=2;
  near(belt().mass,.00416);
  near(all().mass,originalMass+.00016);
  near(gold(all())-before,added,1e-20);
  s.reserves.asteroids=0;
  near(gold(belt()),2*added,1e-22);
  s.bodies[4].mass*=2;
  near(all().mass,originalMass+.00016-.00384);
});
