const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits'),H=require('../horizon'),W=require('../weather');
const model=()=>({...O.create(),precession:true});
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
test('mountain bearings, distances and elevations agree with the two USGS summit cells',()=>{
  const measurements=[[202.028,72052,2432],[69.186,120279,3286]];
  for(const [i,peak] of H.peaks.entries()){
    const {az,meters,height,lat,lon}=peak.data;
    const [bearing,distance,elevation]=measurements[i];
    near(az,bearing,.001);near(meters,distance,1);near(height,elevation,2);
    const eye=O.direction(H.site.lon,H.site.lat),summit=O.direction(lon,lat);
    near(O.separation(eye,summit)*O.deg*6371000,meters,1e-4);
    const east=O.direction(H.site.lon+90,0),north=H.cross(eye,east);
    near(O.wrap(Math.atan2(H.dot(summit,east),H.dot(summit,north))/O.deg),az);
    for(const lift of [false,true]){
      const p=H.profile(peak,lift),r=6371000/(1-p.k);
      const rise=(r+height)*Math.cos(meters/r)-r-H.site.height;
      near(Math.atan2(rise,(r+height)*Math.sin(meters/r))/O.deg,p.summit,1e-5);
    }
  }
});
test('the rendered depth grids preserve the intervening ridge and the Baker snow dome',()=>{
  const [olympus,baker]=H.peaks;
  for(const lift of [false,true]){
    const o=H.profile(olympus,lift),b=H.profile(baker,lift);
    assert.equal(o.summit>o.ridge,lift);
    near(o.ridgeDistance,60922,10);near(b.ridgeDistance,2386,2);
    near(b.rim,b.summit,.006);
    near(b.rim-b.ridge,lift?.446:.251,.002);
    const front=(p,peak,h)=>H.relief(p,peak.data.az,h);
    assert.equal(front(o,olympus,o.summit-.003)>>5,lift?6:4);
    assert.equal(front(o,olympus,Math.max(o.ridge,o.summit)+.003),0);
    assert.equal(front(b,baker,b.ridge-.01)>>5,0);
    assert.ok(front(b,baker,b.ridge-.01)>0);
    assert.ok(front(b,baker,-.02)>0);
    assert.equal(front(b,baker,b.summit-.01)>>5,7);
    assert.equal(front(b,baker,b.rim+.01),0);
    // The headland continues across the western edge of the Baker sector.
    for(const az of [56,57.96,58,58.04])assert.ok(H.relief(b,az,1)>0);
  }
});
test('Clover Point stays six feet above the rotating surface, including after edits',()=>{
  const s=model(),p=s.bodies[2];
  near(H.site.height,1.8288);
  for(const day of [0,-200.5,12000.125,1e7]){
    s.day=day;
    const {up,north,east,offset,pos,pair,local}=H.observer(s);
    near(Math.hypot(...offset),O.radiusKm(p)+.0018288);
    near(Math.hypot(...pos.map((x,i)=>x-pair.planet[i]))*O.AU,Math.hypot(...offset));
    near(H.dot(H.cross(east,north),up),1);
    const axes=O.spinAxes(p,s),b=O.bearing(axes.map(a=>H.dot(up,a)));
    near(b.lat,H.site.lat);
    near(b.lon,O.wrap(H.site.lon+O.rotation(p,s)));
    near(H.angles(local(axes[2])).alt,H.site.lat);
    Object.assign(p,{inc:41,tilt:61,mass:3,spin:-.6});
  }
});
test('compass, camera and inverse rays agree at the zenith and across north',()=>{
  for(const az of [0,90,180,270,359.9])for(const alt of [-90,0,42,90]){
    const cam=H.camera(az,alt,.7,505,420);
    near(H.dot(cam.forward,H.direction(az,alt)),1);
    assert.equal(cam.project(cam.forward.map(x=>-x)),null);
    for(const [x,y] of [[0,0],[123,213],[505,420]]){
      const p=cam.project(cam.ray(x,y));near(p.x,x);near(p.y,y);
    }
  }
  const south=H.camera(180,0,1,800,600);
  assert.ok(south.project(H.direction(200,4)).x>400);
  assert.ok(south.project(H.direction(180,20)).y<300);
});
test('Clover Point labels include faint and closely spaced planets in full daylight',()=>{
  const s=model();
  s.day=14572.99046;
  const st=H.sample(s),cam=H.camera(187,49,.96,807,778);
  assert.ok(st.sun.alt>30);
  const labels=H.skyLabels(st.objects,cam,807,778,name=>name.length*7);
  assert.deepEqual(labels.map(t=>t.name).sort(),['Giant I','L5 reserve','Protoplanet I','Rocky I','Sun']);
});
test('the evening shortcut resolves two true L5 directions with a single shared pointer',()=>{
  const s=model();
  for(const day of [0,105,230,-95,31308]){
    s.day=day;
    const at=H.doubleEvening(s,null,false);
    assert.ok(at>day&&at<=day+14);
    const st=H.sample({...s,day:at}),r=st.reserve;
    assert.ok(r.alt>4&&st.sun.alt < -8&&st.obs.solarHour>12);
    assert.ok(r.separation*60>1.8&&r.separation*60<2.31);
    near(O.separation(st.sun.dir,r.dir),60,.2);
    const cam=H.camera(r.az,r.apparent,120,807,778);
    const [a,b]=r.lights.map(l=>cam.project(l.dir));
    const pixels=Math.hypot(a.x-b.x,a.y-b.y);
    near(pixels,2*cam.f*Math.tan(r.separation*O.deg/2),1e-6);
    const labels=H.skyLabels(st.objects,cam,807,778,n=>7*n.length);
    assert.deepEqual(labels.map(l=>l.name),['L5 reserve']);
    assert.ok(labels[0].r>pixels/2);
    assert.equal(H.doubleEvening(s,null,false),at);
  }
  s.reserves={l5:0};
  assert.equal(H.sample(s).reserve,null);
  assert.equal(H.doubleEvening(s,null),null);
});
test('stack overlapping names, keep edge labels clear of controls and omit objects outside the sky view',()=>{
  const cam=H.camera(180,5,1,320,240);
  const body=(name,az,alt)=>({name,apparent:alt,size:.01,glow:0,dir:H.direction(az,alt)});
  const objects=['Giant I','Giant II','Moon'].map(name=>body(name,180,1));
  objects.push({...body('Rocky I',200,30),dir:cam.ray(319,1)},body('below',180,-1),body('behind',0,5));
  const boxes=[{left:200,right:320,top:0,bottom:50}];
  const labels=H.skyLabels(objects,cam,320,240,name=>name.length*7,boxes);
  assert.deepEqual(labels.map(t=>t.name),['Giant I','Giant II','Moon','Rocky I']);
  for(const {tx,ty,width} of labels){
    const left=tx,right=tx+width,top=ty-8,bottom=ty+8;
    assert.ok(left>=0&&right<=320&&top>=0&&bottom<=240);
    for(const b of boxes)assert.ok(right<=b.left||left>=b.right||bottom<=b.top||top>=b.bottom);
    boxes.push({left,right,top,bottom});
  }
});
test('the Waterline preset frames the Port Angeles skyline at wide angle',()=>{
  const {az,alt,zoom}=H.waterline;
  const port=O.direction(-123.44,48.125),up=O.direction(H.site.lon,H.site.lat);
  const east=O.direction(H.site.lon+90,0),north=H.cross(up,east);
  near(az,O.wrap(Math.atan2(H.dot(port,east),H.dot(port,north))/O.deg),.01);
  const profile=H.profile(H.peaks[0],false),cam=H.camera(az,alt,zoom,807,778);
  assert.ok(H.relief(profile,az,1.69)>0);
  assert.equal(H.relief(profile,az,1.73),0);
  near(cam.fov,100,.5);
  const sea=cam.project(H.direction(az,0)),crest=cam.project(H.direction(az,1.71));
  near(sea.y-crest.y,10,.2);
});
test('the Sun rises to the northeast in summer and southeast in winter',()=>{
  for(const day of [60,244]){
    const s={...model(),day};
    for(const event of ['rise','set','night']){
      const time=H.sunlightEvent(s,event),a=H.sample({...s,day:time});
      assert.ok(time>day&&time<day+1.1);
      const later=H.sample({...s,day:time+.005});
      if(event==='rise'){
        assert.ok(a.sun.apparent+a.sun.size<0&&later.sun.apparent>0);
        assert.ok(a.obs.solarHour<12);
        assert.equal(a.sun.az<90,day===60);
      }else{
        near(a.sun.alt,event==='night'?-12:3.5);
        assert.ok(later.sun.alt<a.sun.alt&&a.obs.solarHour>12);
      }
    }
  }
  const s=model();s.bodies[2].spin=-1;
  assert.ok(H.sample({...s,day:H.sunlightEvent(s,'rise')}).sun.az>180);
  s.day=1e7;assert.equal(H.sunlightEvent(s,'set'),null);
});
test('topocentric parallax, apparent lunar size and planetary positions use the same observer',()=>{
  const s=model();s.day=239.2;
  const {obs,moon,sun,planets}=H.sample(s);
  assert.ok(moon.size>.23&&moon.size<.3);
  assert.ok(sun.size>.26&&sun.size<.27);
  assert.ok(moon.lit>=0&&moon.lit<=1);
  const center=H.angles(obs.local(obs.pair.delta));
  assert.ok(center.alt>moon.alt&&center.alt-moon.alt<1.1);
  for(const p of planets){
    const point=O.state(s.bodies[p.id],s).pos;
    const dir=obs.local(point.map((x,i)=>x-obs.pos[i]));
    near(O.separation(dir,H.direction(p.az,p.alt)),0);
  }
});
test('fine grit crosses both ways and all four showers can be seen after dark',()=>{
  const s=model(),seen=new Set();
  const grains=O.debris().filter(g=>g.stream);
  assert.ok(grains.some(g=>g.axes[1][2]<0));
  assert.ok(grains.every(g=>!g.chunk||g.axes[1][2]>0));
  for(let i=0;i<4;i++){
    const time=H.showerNight(s);
    assert.ok(time>s.day);
    s.day=time;
    const {event,radiants,sun}=H.sample(s);
    seen.add(event.stream.name);
    assert.ok(event.intensity>.1&&sun.alt<-8);
    assert.ok(radiants.length&&radiants.every(r=>r.alt>0));
    const trails=H.trails(time,radiants);
    assert.ok(trails.length>0);
    for(const t of trails){
      const dir=radiants[0].dir;
      assert.ok(O.separation(dir,t.head)>O.separation(dir,t.tail));
    }
    H.trails(time+1,radiants);
    assert.deepEqual(H.trails(time,radiants),trails);
  }
  assert.equal(seen.size,4);
  s.reserves={debris:0};assert.equal(H.showerNight(s),null);
  assert.deepEqual(H.sample(s).radiants,[]);
});
test('the weather sample at the site repeats on the globe calendar',()=>{
  const s=model(),w=360,h=180,rgba=new Uint8Array(w*h*4);
  for(let i=0;i<w*h;i++)rgba[i*4]=(i*7)%255;
  const field=W.field(w,h,rgba,rgba);
  const at=day=>H.conditions(field,W.sample({...s,day}));
  const year=O.period(s.bodies[2],s.bodies);
  assert.deepEqual(at(11.35),at(11.35-year));
  assert.notEqual(at(11.35).cloud,at(12).cloud);
});
