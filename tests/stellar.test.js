const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits.js');
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const stars=O.neighborhood();

test('the central star is single and the original nearest system starts seven ly away',()=>{
  assert.ok(!O.create().bodies[0].binary&&!stars[0].binary);
  near(stars[0].distance,7);
  assert.equal(stars.filter(s=>s.binary).length,1024);
  for(const s of stars){
    assert.ok(s.mass>0);
    if(!s.binary)continue;
    assert.ok(s.binary.mass>0&&s.binary.mass<=s.mass);
    assert.ok(s.distance-s.binary.a*(1+s.binary.e)/O.AUperLy>7);
  }
});

test('both binary components orbit the barycenter, conserving momentum and closing after a period',()=>{
  for(const s of stars.filter(s=>s.binary)){
    const b=s.binary,t=-.35*b.days;
    const pair=O.binaryState(s,t),again=O.binaryState(s,t+b.days);
    assert.ok(pair.separation>=b.a*(1-b.e)&&pair.separation<=b.a*(1+b.e));
    const offset=pair.b.pos.map((x,i)=>x-pair.a.pos[i]);
    near(Math.hypot(...offset),pair.separation);
    for(const key of ['pos','velocity'])for(let i=0;i<3;i++){
      near(s.mass*pair.a[key][i]+b.mass*pair.b[key][i],0);
      near(pair.a[key][i],again.a[key][i]);
      near(pair.b[key][i],again.b[key][i]);
    }
    const relativeSpeed=Math.hypot(...pair.b.velocity.map((x,i)=>x-pair.a.velocity[i]));
    near(relativeSpeed**2,132712440041.27942*(s.mass+b.mass)*(2/pair.separation-1/b.a)/O.AU,1e-7);
  }
});

test('eight groups are spatially local and share motion with nonzero dispersion',()=>{
  for(let g=1;g<=8;g++){
    const members=stars.filter(s=>s.group===g);
    assert.equal(members.length,18);
    const rms=key=>{
      const avg=[0,1,2].map(i=>members.reduce((sum,s)=>sum+s[key][i],0)/members.length);
      const sq=members.flatMap(s=>s[key].map((x,i)=>(x-avg[i])**2));
      return Math.sqrt(sq.reduce((sum,x)=>sum+x,0)/sq.length);
    };
    assert.ok(rms('velocity')>.5&&rms('velocity')<2);
    assert.ok(rms('pos')<10);
  }
});

test('mutual gravity moves both bodies, counts companion mass and respects momentum',()=>{
  function pull(distance,companion){
    const sys=O.create();
    sys.bodies[0].velocity=[0,0,0];
    const source={id:1,mass:1,pos:[distance,0,0],velocity:[0,0,0]};
    if(companion)source.binary={mass:1};
    const frame=O.stellarGravity([source],sys).sample(365.25*100);
    const u=frame.absoluteVelocity(0)[0],v=frame.absoluteVelocity(1)[0];
    assert.ok(u>0&&v<0&&frame.position(1)[0]<distance);
    near(u+(companion?2:1)*v,0,1e-14);
    return u;
  }
  for(const d of [1,7]){
    const speed=pull(d,false);
    near(pull(d,true)/speed,2,1e-5);
    const r=d*O.kmPerLy,eps=1000*O.AU;
    const predicted=132712440041.27942*r/(r*r+eps*eps)**1.5*100*365.25*86400;
    near(speed/predicted,1,1e-5);
  }
});

test('gravity checkpoints give identical states on random seeks and agree with smaller steps',()=>{
  const sys=O.create(),subset=stars.slice(0,90);
  const field=O.stellarGravity(subset,sys);
  const refined=O.stellarGravity(subset,sys,{block:1024,step:8});
  const snapshot=(engine,day)=>{
    const frame=engine.sample(day);
    return subset.map(s=>[frame.position(s.id),frame.velocity(s.id)]);
  };
  const before=snapshot(field,-6512345.25);
  snapshot(field,1e7);
  snapshot(field,-13652500);
  assert.deepEqual(before,snapshot(field,-6512345.25));
  assert.deepEqual(before,snapshot(O.stellarGravity(subset,sys),-6512345.25));
  const reference=snapshot(refined,-6512345.25);
  before.forEach(([p],i)=>p.forEach((x,k)=>near(x,reference[i][0][k],.02/O.AUperLy)));
  assert.deepEqual(snapshot(field,0).map(x=>x[0]),subset.map(s=>s.pos));
});
