const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits'),H=require('../horizon'),W=require('../weather');
const model=()=>({...O.create(),precession:true});
const near=(a,b,e=1e-7)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);

test('a circular equatorial orbit leaves the twice-daily tide with inverse cube forcing',()=>{
  const s=model(),b=s.bodies[2],m=s.bodies[b.moon];
  s.precession=false;
  Object.assign(b,{tilt:0,spin:1,spin0:0,rate:0,phase:0});
  Object.assign(m,{inc:0,peri:0,node:0,phase:0,e:0,rate:0});
  const normal=((1+Math.cos(23.44*O.deg))/2)**2;
  const lunar=.3716*Math.cos(317.36*O.deg)/normal;
  const solar=.1052*Math.cos(333.38*O.deg)/normal;
  near(H.tide(s,0),lunar+solar);
  near(H.tide(s,.25),-lunar-solar);
  near(H.tide(s,.5),lunar+solar);
  m.a*=2;
  near(H.tide(s),solar+lunar/8);
  m.mass*=2;
  near(H.tide(s),solar+lunar/4);
  b.spin=-1;
  near(H.tide(s,-.125),H.tide({...s,bodies:s.bodies.map(p=>p===b?{...p,spin:1}:p)},.125));
});

test('the tide curve and the next turning points agree when seeking in either direction',()=>{
  const s=model();
  for(const day of [0,-100.253,13744.15762,13745.842007,13856.89055]){
    s.day=day;
    const table=H.tideTable(s);
    near(table.points[0],H.tide(s));
    near(table.points.at(-1),H.tide(s,day+1));
    assert.ok(table.points.every(Number.isFinite));
    for(const [key,sign] of [['low',-1],['high',1]]){
      const t=table[key];
      assert.ok(t.day>day&&t.day<=day+2);
      near(H.tide(s,t.day),t.height);
      for(const d of [-1/1440,1/1440])assert.ok(sign*(t.height-H.tide(s,t.day+d))>0);
      const before=H.tideTable({...s,day:t.day-2/1440});
      near(before[key].day,t.day,1/86400);
      const next=H.tideTable({...s,day:t.day});
      assert.ok(next[key].day>t.day+.01);
    }
    assert.deepEqual(H.tideTable(s),table);
  }
});

test('local high and low depend on the paired orbit, not a fixed repeating clock',()=>{
  const s=model(),b=s.bodies[2],m=s.bodies[b.moon];
  const first=H.tideTable(s);
  assert.ok(first.low.day<first.high.day);
  assert.ok(Math.abs(H.tide(s,1)-first.height)>.01);
  m.phase+=50;
  assert.ok(Math.abs(first.high.day-H.tideTable(s).high.day)>.01);
  b.spin=b.rate=m.rate=0;s.precession=false;
  const still=H.tideTable(s);
  assert.equal(still.trend,0);
  assert.equal(still.low,null);assert.equal(still.high,null);
  assert.ok(still.points.every(v=>v===still.height));
  s.day=1e7;b.spin=1;
  assert.equal(H.tideTable(s).high,null);
});

test('a Pacific front crosses the globe and affects wind, rain and pressure on the shore',()=>{
  const s=model(),pixels=new Uint8Array(720*360*4),field=W.field(720,360,pixels,pixels);
  const next=W.nextFront(s);
  assert.ok(next>0);
  s.day=next;
  const weather=W.sample(s),air=H.conditions(field,weather,15);
  assert.ok(weather.front.intensity>.55&&air.wind>20&&air.rain>.18&&air.pressure<1010);
  const band=field.rows[Math.floor((90-H.site.lat)*2)];
  assert.ok(W.cover(field,band,(H.site.lon+180)*2,83)>.4);
  assert.equal(W.cover(field,band,300,83),0);
  const after=W.nextFront(s);
  assert.ok(after>s.day+1);
  for(const d of [weather.period,-weather.period]){
    const again=W.sample({...s,day:s.day+d});
    assert.deepEqual(H.conditions(field,again,15),air);
  }
  s.bodies[2].rate=0;
  assert.equal(W.nextFront(s),null);
});

test('shore conditions vary with solar hour, remain finite and replay deterministically',()=>{
  const s=model(),seen=new Set();
  for(let hour=0;hour<365*24;hour+=3){
    s.day=hour/24;
    const w=W.sample(s),air=H.conditions(null,w,hour%24);
    assert.ok(air.wind>=0&&air.from>=0&&air.from<360&&air.pressure>950);
    for(const k of ['cloud','fog','rain'])assert.ok(air[k]>=0&&air[k]<=1);
    assert.ok(H.conditions(null,w,15).temperature>H.conditions(null,w,3).temperature);
    seen.add(air.description);
  }
  assert.ok(seen.has('Snow')&&seen.has('Heavy rain'));
});
