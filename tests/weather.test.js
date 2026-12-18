const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits.js'),W=require('../weather.js');
const model=()=>({...O.create(),precession:true});
const near=(x,y,e=1e-6)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);

test('the meteorological year follows orbital edits and repeats in either direction',()=>{
  const s=model(),b=s.bodies[2];
  for(const day of [0,.5,-33,88.123,321.122]){
    s.day=day;
    const ref=W.sample(s);
    for(const k of [-60,-1,1,80]){
      s.day=day+k*ref.period;
      assert.deepEqual(W.sample(s),ref);
    }
  }
  const start=W.sample(s);
  O.edit(s,b,'rate',2);
  near(W.sample(s).day,start.day);
  near(W.sample(s).period,start.period/2);
  O.edit(s,b,'rate',0);
  const stop=W.sample(s);s.day+=500;
  assert.deepEqual(W.sample(s),stop);
  assert.equal(W.nextStorm(s,1),null);
  assert.equal(W.seek(s,W.northPeak),null);
});

test('all 85 storm peaks can be visited and reversed without a duplicate at the seam',()=>{
  const s=model(),period=W.sample(s).period;
  assert.equal(W.tracks.length,85);
  assert.equal(W.tracks.filter(t=>t.wind>=119).length,45);
  for(const dir of [-1,1]){
    s.day=0;
    const seen=new Set();
    for(let i=0;i<85;i++){
      const {time,track}=W.nextStorm(s,dir);
      assert.ok((time-s.day)*dir>0);s.day=time;
      const storm=W.sample(s).active.find(c=>c.track===track);
      near(storm.wind,track.wind);near(storm.lat,track.lat);
      near(storm.lon,O.wrap(track.lon+180)-180);
      assert.equal(storm.sign,Math.sign(track.lat));seen.add(track);
    }
    assert.equal(seen.size,85);near(s.day,dir*period);
  }
  s.day=1e7;assert.equal(W.nextStorm(s,1),null);
  s.day=-1e7;assert.equal(W.nextStorm(s,-1),null);
});

test('cyclone, advected cloud opacity and ice are continuous across day zero',()=>{
  const s=model(),period=W.sample(s).period;
  const w=360,h=180,rand=O.random(5);
  const map=Uint8Array.from({length:w*h*4},()=>rand()*255);
  const field=W.field(w,h,map,map);
  function sample(day){
    s.day=day;const a=W.sample(s);W.prepare(field,a,true);
    const cyclone=a.active[0];
    return [a.north,a.south,cyclone.lat,cyclone.lon,cyclone.wind,
      ...[[13,108],[14,106],[20,111],[248,77],[155,52],[0,110],[359,125]]
        .map(([x,y])=>W.cover(field,field.rows[y],x,y))];
  }
  const original=sample(0);
  assert.deepEqual(sample(-period),original);
  assert.deepEqual(sample(period),original);
  const before=sample(period-1e-6),after=sample(1e-6);
  before.forEach((x,i)=>near(x,after[i],.001));
  assert.notDeepEqual(sample(1).slice(-4),original.slice(-4));
});

test('sea ice advances into both hemispheres in opposite seasons, independently of clouds',()=>{
  const s=model(),w=360,h=180,arr=new Uint8Array(w*h*4);
  arr.fill(255);
  const field=W.field(w,h,arr,arr);
  function ice(day){
    s.day=W.seek(s,day);
    const a=W.sample(s);W.prepare(field,a,false);
    return [23,153,90].map(y=>W.ice(field,field.rows[y],w*y+255,true));
  }
  const north=ice(W.northPeak),south=ice(W.southPeak);
  assert.ok(north[0]>south[0]&&south[1]>north[1]);
  assert.equal(north[2]+south[2],0);
});
