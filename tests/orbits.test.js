const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('../orbits.js');
const close = (a,b,tol=1e-9) => assert.ok(Math.abs(a-b)<tol, a+' vs '+b);
const distance = (p,q) => Math.hypot(...p.map((x,i)=>x-q[i]));

test('system scale uses the same kilometres per pixel for diameters and positions',()=>{
  const s=O.create(),star=s.bodies[0],planet=s.bodies[2],moon=s.bodies[planet.moon];
  const view=(zoom,selected=0)=>O.systemProjection(s,selected,zoom,330,p=>p);
  const fit=view(1);
  close(fit.entries[0].r*fit.kmPerPixel,695700);
  close(fit.entries[2].r*fit.kmPerPixel,6371);
  close(fit.entries[moon.id].r*fit.kmPerPixel,1737.4);
  close(Math.hypot(...fit.entries[2].barycenter)/fit.kmPerPixel,330/48);
  for(const b of [star,planet,moon,s.bodies[3],s.bodies[31],s.bodies[200]]){
    const zoom=.42*O.systemExtentKm(s)/O.radiusKm(b);
    const {entries,kmPerPixel}=view(zoom,b.id);
    close(entries[b.id].r,330*.42);
    close(kmPerPixel*zoom,fit.kmPerPixel,1e-6);
    assert.ok(Math.hypot(...entries[b.id].xyz)<.01);
  }
  const original=fit.entries[2].r;
  planet.size*=5;
  close(view(1).entries[2].r,original);
  O.edit(s,planet,'mass',8);
  close(view(1).entries[2].r,2*original);
});

test('system scale places the Moon and giant satellites in their moving parent frames',()=>{
  const s=O.create();s.precession=true;
  for(const day of [0,14572.99046,-2149263]){
    s.day=day;
    const {entries,kmPerPixel}=O.systemProjection(s,2,1e5,300,p=>p),pair=O.lunarPair(s);
    close(distance(entries[2].pos,pair.planet.map(v=>v*O.AU)),0,1e-6);
    close(distance(entries[s.bodies[2].moon].pos,pair.moon.map(v=>v*O.AU)),0,1e-6);
    for(const {b,st,xyz,barycenter} of entries){
      if(!b.parent||barycenter)continue;
      close(distance(xyz,entries[b.parent].xyz)*kmPerPixel,Math.hypot(...st.pos),1e-5);
    }
  }
});

test('a one-AU circular test orbit takes a sidereal year',()=>{
  const sys=O.create(), b=sys.bodies[1];
  Object.assign(b,{mass:0,a:1,e:0,inc:0,node:0,peri:0,phase:0});
  const year=O.period(b,sys.bodies);
  close(year,365.2569,.001);
  close(O.state(b,sys).speed,29.785,.001);
  sys.day=year/4;
  close(distance(O.state(b,sys).pos,[0,1,0]),0);
  sys.day=-year/4;
  close(distance(O.state(b,sys).pos,[0,-1,0]),0);
  b.inc=90;
  close(distance(O.state(b,sys).pos,[0,0,-1]),0);
});

test('Kepler solver handles negative epochs and the full editable eccentricity range',()=>{
  for(const e of [0,.07,.63,.85]) for(let m=-720;m<721;m+=.5){
    const E=O.eccentric(m,e);
    close(E-e*Math.sin(E),(O.wrap(m+180)-180)*O.deg,1e-11);
  }
});

test('a fourfold parent mass approximately halves the period without moving the moon',()=>{
  const sys=O.create(), giant=sys.bodies[3], moon=sys.bodies[10];
  sys.day=-1234.75;
  const original=O.state(moon,sys), period=O.period(moon,sys.bodies);
  O.edit(sys,giant,'mass',4*giant.mass);
  close(O.period(moon,sys.bodies)/period,.5,.0001);
  close(distance(original.pos,O.state(moon,sys).pos),0,.00001);
  const dust=O.dustDay(sys), position=O.state(giant,sys).pos;
  O.edit(sys,sys.bodies[0],'mass',.48);
  close(O.dustDay(sys),dust);
  close(distance(position,O.state(giant,sys).pos),0);
});

test('orbital rate, spin and the direction of time are independent',()=>{
  const sys=O.create(), b=sys.bodies[2];
  sys.day=110.5;
  const before=O.state(b,sys);
  O.edit(sys,b,'spin',-1);
  O.edit(sys,b,'rate',0);
  close(O.rotation(b,sys),before.rotation);
  sys.day+=.25;
  close(O.state(b,sys).speed,0);
  close(distance(O.state(b,sys).pos,before.pos),0);
  close(O.rotation(b,sys),O.wrap(before.rotation-90));
  sys.day-=.25;
  O.edit(sys,b,'rate',2);
  close(O.state(b,sys).speed,before.speed*2);
  sys.day+=O.period(b,sys.bodies)/2;
  close(distance(O.state(b,sys).pos,before.pos),0);
});

test('every body returns to the same state at a revisited date',()=>{
  const sys=O.create();
  const sample=()=>sys.bodies.map(b=>O.state(b,sys));
  sys.day=-125.25;
  const start=sample();
  sys.day+=3652500;
  for(const s of sample()) assert.ok([...s.pos,s.speed,s.rotation].every(Number.isFinite));
  sys.day-=3652500;
  assert.deepEqual(sample(),start);
});
