const test=require('node:test');
const assert=require('node:assert/strict');
const O=require('../orbits.js'),E=require('../elements.js');
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const model=()=>({...O.create(),precession:true,reserves:E.initial()});

test('Rocky II is fully partitioned and all its modeled elements are conserved',()=>{
  const s=model(),planet=s.bodies[2],moon=s.bodies[planet.moon];
  assert.equal(planet.name,'Corinthius');
  assert.equal(s.bodies.some(b=>b.name==='Rocky II'),false);
  assert.equal(planet.mass,1);assert.equal(planet.a,1);
  assert.equal(moon.parent,2);assert.equal(moon.mass,.0123);
  assert.equal(s.reserves.l5,.304623);assert.equal(s.reserves.debris,.003077);
  near(s.reserves.l5/s.reserves.debris,99);
  const stock=E.inventory(s,2,'rebuild');
  near(stock.mass,1.32);
  for(const [key,f] of Object.entries(E.recipes.rock[1]))near(stock.fractions[key],f,1e-14);
  near(E.inventory(s,2,'available').mass,2.08527806944658);
});

test('the L5 binary partitions the existing reserve and follows its barycenter in either time direction',()=>{
  const s=model(),mass=E.inventory(s,0,'system').mass;
  const {days,parts}=O.l5Pair(s);
  near(days,6.5995738954,1e-9);
  near(parts[0].mass,.10125423);near(parts[1].mass,.20336877);
  near(parts[0].mass+parts[1].mass,s.reserves.l5);
  const inventory=parts.map(b=>E.inventory(s,2,b.material));
  const total=E.inventory(s,2,'l5');
  for(const [key,fraction] of Object.entries(total.fractions)){
    near(inventory.reduce((sum,p)=>sum+p.mass*(p.fractions[key]||0),0),total.mass*fraction,1e-14);
  }
  for(const change of [{},{inc:45,node:65,peri:80,a:.94,e:.07}]){
    Object.assign(s.bodies[2],change);
    for(const day of [0,days/4,-days/4,12345.6,-1e7,1e7]){
      s.day=day;
      const {entries,kmPerPixel,reserve}=O.systemProjection(s,'l5',1,320,p=>p);
      const [a,b]=entries.filter(e=>e.b.reserve);
      const delta=a.pos.map((v,i)=>v-b.pos[i]);
      near(Math.hypot(...delta),100000,1e-6);
      near(delta.reduce((sum,x,i)=>sum+x*reserve.axes[2][i],0),0,1e-6);
      for(let i=0;i<3;i++){
        near((a.pos[i]*a.b.mass+b.pos[i]*b.b.mass)/s.reserves.l5,O.l5(s)[i]*O.AU,1e-6);
        near((a.xyz[i]-b.xyz[i])*kmPerPixel,delta[i],1e-6);
      }
      near(a.r*kmPerPixel,a.b.radius);
      near(b.r*kmPerPixel,b.b.radius);
      if(!change.inc&&Math.abs(day)===days/4)near(delta[1],Math.sign(day)*100000,1e-6);
    }
  }
  near(E.inventory(s,0,'system').mass,mass);
  s.reserves.l5/=4;near(O.l5Pair(s).days,2*days);
  s.reserves.l5=0;assert.equal(O.l5Pair(s),null);
});

test('lunar distance, mean spin and inclination are relative to Corinthius and its orbital plane',()=>{
  const s=model(),p=s.bodies[2],m=s.bodies[p.moon];
  near(O.period(p,s.bodies),365.256,.001);
  const month=O.period(m,s.bodies);near(month,27.32166,.002);
  near(month*m.spin,1);near(m.a,384400);
  for(const day of [-1e7,0,month,1e7]){
    s.day=day;
    const {pos,axes}=O.state(m,s);
    assert.ok(Math.hypot(...pos)>=m.a*(1-m.e)&&Math.hypot(...pos)<=m.a*(1+m.e));
    near(Math.acos(axes[2][2])/O.deg,5.145);
  }
});

test('the lunar poles precess together and near-side libration stays bounded',()=>{
  const s=model(),p=s.bodies[2],m=s.bodies[p.moon];
  const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const angle=(a,b)=>Math.acos(dot(a,b))/O.deg;
  near(angle(O.spinAxes(p,s)[2],O.axesAt(p,s,0)[2]),24.2);
  for(const inc of [0,27]){
    p.inc=inc;
    for(const day of [-1e7,0,7,230,365.25*18.6,39000,1e7]){
      s.day=day;
      const axes=O.spinAxes(m,s),state=O.state(m,s);
      const plane=O.axesAt(p,s,s.day,false)[2];
      near(angle(plane,state.axes[2]),5.145);
      near(angle(plane,axes[2]),1.535);
      near(angle(state.axes[2],axes[2]),6.68);
      const spin=state.rotation*O.deg;
      const front=axes[0].map((v,k)=>v*Math.cos(spin)+axes[1][k]*Math.sin(spin));
      assert.ok(angle(front,state.pos.map(v=>-v/Math.hypot(...state.pos)))<10);
      const pair=O.lunarPair(s);
      for(let i=0;i<3;i++){
        near((pair.moon[i]-pair.planet[i])*O.AU,pair.delta[i],1e-6);
        near((pair.planet[i]*p.mass+pair.moon[i]*m.mass)/(p.mass+m.mass),pair.center[i]);
      }
    }
  }
});

test('stellar tides affect the lunar month and rate edits preserve synchronous rotation',()=>{
  const s=model(),p=s.bodies[2],m=s.bodies[p.moon];
  s.day=326;
  const start=O.state(m,s),month=O.period(m,s.bodies);
  O.edit(s,p,'a',2);
  assert.ok(O.period(m,s.bodies)<month);
  near(O.angle(m,s),start.E/O.deg-m.e*Math.sin(start.E)/O.deg+360*(start.E<0));
  near(O.rotation(m,s),start.rotation);
  O.edit(s,m,'rate',1.3);
  near(O.period(m,s.bodies)*m.spin,1.3);
  O.edit(s,m,'spin',2);O.edit(s,p,'mass',1.2);near(m.spin,2);
});

test('L5 trails by exactly sixty degrees in the moving plane including on edited orbits',()=>{
  const s=model(),p=s.bodies[2];
  for(const edit of [{},{a:1.3,e:.2,inc:55,peri:17,node:43,rate:1.37}]){
    Object.assign(p,edit);
    for(const day of [-1e7,-1,0,80,1e7]){
      s.day=day;
      const {pos,axes:[,,normal]}=O.state(p,s),r=O.l5(s),d=Math.hypot(...pos);
      near(Math.hypot(...r),d);
      near(Math.hypot(...pos.map((x,i)=>x-r[i])),d);
      const cross=pos.map((_,i)=>pos[(i+1)%3]*r[(i+2)%3]-pos[(i+2)%3]*r[(i+1)%3]);
      near(cross.reduce((sum,x,i)=>sum+x*normal[i],0),-Math.sqrt(.75)*d*d);
    }
  }
});

test('debris spans 1 to 1.31 AU and advances independently in both directions',()=>{
  const grains=O.debris();
  assert.ok(grains.some(g=>g.chunk)&&grains.some(g=>!g.chunk));
  for(const g of grains){
    assert.ok(g.a*(1-g.e)>=1-1e-12&&g.a*(1+g.e)<=1.31+1e-12);
    const day=-12345;
    const p=O.grainPosition(g,day);
    assert.notDeepEqual(p,O.grainPosition(g,day+1));
    O.grainPosition(g,day+360/g.n).forEach((x,i)=>near(x,p[i]));
  }
  for(const g of O.streams){
    near(Math.hypot(...O.grainPosition(g,0)),1);
    near(Math.hypot(...O.grainPosition(g,180/g.n)),1.31);
  }
});

test('four physical stream crossings recur each orbit, including in reverse',()=>{
  const s=model(),p=s.bodies[2],year=O.period(p,s.bodies);
  for(const direction of [1,-1]){
    s.day=0;
    const names=new Set();
    for(let i=0;i<4;i++){
      const event=O.shower(s);
      names.add(event.stream.name);
      near(event.intensity,1,1e-8);
      const node=O.grainPosition(event.stream,0);
      O.state(p,s).pos.forEach((x,k)=>near(x,node[k],1e-8));
      const next=O.crossingDay(s,direction);
      assert.ok((next-s.day)*direction>0);
      near(O.shower(s,(s.day+next)/2).intensity,0);
      s.day=next;
    }
    assert.equal(names.size,4);near(s.day,direction*year,1e-6);
  }
  s.day=1e7;
  assert.equal(O.crossingDay(s,1),null);
  assert.ok(O.crossingDay(s,-1)<s.day);
  p.a=.9;
  assert.equal(O.crossingDay(s,-1),null);
  assert.equal(O.shower(s).intensity,0);
});
