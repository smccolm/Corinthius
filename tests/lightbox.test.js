const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits.js');
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);

test('all lightbox IDs resolve to reproducible Cartesian positions and bearings',()=>{
  const stars=O.neighborhood();
  assert.equal(stars.length,4096);
  assert.deepEqual(stars,O.neighborhood());
  near(stars[0].distance,7);near(stars[0].lon,30);near(stars[0].lat,15);
  for(const [i,s] of stars.entries()){
    assert.equal(s.id,i+1);
    assert.ok(!i||s.distance>stars[i-1].distance);
    assert.ok(s.distance<=70&&s.lon>=0&&s.lon<360&&Math.abs(s.lat)<=90);
    O.direction(s.lon,s.lat).forEach((v,k)=>near(v*s.distance,s.pos[k]));
    assert.deepEqual(O.sightline(s.pos,[0,0,0]),s.pos);
  }
});

test('angular signs, antipodes and the arcsecond scale of a transverse AU',()=>{
  near(O.bearing([0,-1,0]).lon,270);
  near(O.bearing([1,0,-1]).lat,-45);
  near(O.separation([1,0,0],[-3,0,0]),180);
  near(O.separation([1,0,0],[0,0,10]),90);
  const star=[7,0,0],ray=O.sightline(star,[0,1,0]);
  near(O.AUperLy,63241.07708,.00001);
  near(O.separation(star,ray)*3600,.46594,.00001);
  assert.ok(O.bearing(ray).lon>359);
});

test('parallax follows an orbit and reverses with time',()=>{
  const s=O.create(), b=s.bodies.find(x=>x.region==='asteroids');
  const star=O.neighborhood()[0], observe=()=>O.sightline(star.pos,O.state(b,s).pos);
  const initial=observe();
  s.day+=O.period(b,s.bodies)/4;
  assert.ok(O.separation(initial,observe())>0);
  s.day=0;
  assert.deepEqual(observe(),initial);
  near(star.distance,7);
});

test('central star and all neighbors have reproducible three-axis velocities',()=>{
  const s=O.create(),stars=O.neighborhood();
  for(const star of [s.bodies[0],...stars]){
    assert.equal(star.velocity.length,3);
    assert.ok(star.velocity.every(Number.isFinite));
    assert.ok(Math.hypot(...star.velocity)>0);
  }
  for(const star of stars){
    assert.deepEqual(O.relativePosition(star,s),star.pos);
    const plus=O.relativePosition(star,s,1e7),minus=O.relativePosition(star,s,-1e7);
    assert.notDeepEqual(plus,star.pos);
    plus.forEach((x,i)=>near((x+minus[i])/2,star.pos[i]));
  }
});

test('a transverse speed of 20 km/s becomes a changing proper motion and radial speed',()=>{
  const s=O.create(),star=O.neighborhood()[0];
  const start=O.stellarMotion(star,s);
  near(start.radial,0);near(start.proper,1.96578667,1e-8);
  s.day=3652500;
  const later=O.stellarMotion(star,s);
  const displacement=20*10000/299792.458;
  near(later.distance,Math.hypot(7,displacement));
  near(O.separation(star.pos,later.pos),Math.atan(displacement/7)/O.deg);
  near(later.radial,20*displacement/later.distance);
  assert.ok(later.proper<start.proper);
  s.day*=-1;
  near(O.stellarMotion(star,s).radial,-later.radial);
  s.day=0;
  assert.deepEqual(O.stellarMotion(star,s),start);
});

test('adding a shared velocity cancels out and central drift leaves planet orbits intact',()=>{
  const s=O.create(),star=O.neighborhood()[42];
  s.day=1234567;
  const initial=O.relativePosition(star,s),planet=O.state(s.bodies[1],s);
  const boost=v=>v.map((x,i)=>x+[45,-20,11][i]);
  s.bodies[0].velocity=boost(s.bodies[0].velocity);
  assert.notDeepEqual(O.relativePosition(star,s),initial);
  assert.deepEqual(O.state(s.bodies[1],s),planet);
  s.starVelocities[star.id]=boost(star.velocity);
  O.relativePosition(star,s).forEach((x,i)=>near(x,initial[i]));
  s.starVelocities[star.id]=s.bodies[0].velocity.slice();
  assert.deepEqual(O.relativePosition(star,s),star.pos);
  near(O.stellarMotion(star,s).proper,0);
});

test('radial motion alone changes distance while preserving the bearing',()=>{
  const s=O.create(),star={id:3,pos:[0,0,8],velocity:[11,14,-23]};
  s.day=3652500;
  const m=O.stellarMotion(star,s);
  near(m.proper,0);near(m.radial,-30);near(m.lat,90);
  near(m.distance,8-30*10000/299792.458);
});
