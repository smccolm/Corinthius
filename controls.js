'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const scene = createRenderer($('sky'),$('globe'),()=>dirty=true);
  const rates=[1/86400,1/1440,1/144,1/24,1/6,1/2,1,7,30,90,365.25,3652.5,36525,365250];
  const units=['1 sec','1 min','10 min','1 hour','4 hours','12 hours','1 day','7 days',
    '30 days','90 days','1 year','10 years','100 years','1,000 yr'];
  const views=['system','scale','inner','orbit','l5','globe','shore','2','3','4','17','26','lightbox'], initial=()=>({
    selected:2,view:'orbit',pitch:57,yaw:0,zoom:1,warp:6,linear:false,labels:true,paths:true,
    swarm:false,precession:true,history:false,chemistry:false,scope:'body',highlight:'',trace:false,
    starId:1,observer:0,grid:true,starLabels:true,trails:true,gravity:true,population:'all',binaryMap:false,
    clouds:true,daylight:true,ground:false,lunar:'orbit',moonLight:true,
    localWeather:true,skyNames:false,sunLabel:false,mountainArrows:true,lift:false
  });
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const clean=x=>Number(x.toPrecision(8));
  const periodLabel=d=>!Number.isFinite(d) ? 'Stopped' :
    d<2 ? (d*24).toFixed(2)+' h' : d<730 ? d.toFixed(2)+' d' : (d/365.25).toFixed(2)+' yr';
  const createSystem=()=>({...Orbits.create(),reserves:Elements.initial()});
  let sys=createSystem(),ui=initial(),playing=0,dirty=true,previous=performance.now();
  function progress(el) {
    el.style.setProperty('--progress',100*(el.valueAsNumber-Number(el.min))/(el.max-el.min)+'%');
  }
  const template=Orbits.create().bodies;
  function fields(b) {
    const m=template[b.id].mass;
    return [
      b.region==='asteroids' ? ['mass','Mass','Earths',0,m*10,.0000001] :
        ['mass','Mass',b.id ? 'Earths' : 'Suns',m*.1,m*10,'log'],
      ['tilt','Axial tilt','°',0,180,.1],
      ['spin','Spin','turns/day',-8,8,.001],
      ...(!b.id ? [] : [
        ['rate','Orbit rate','×',0,6,.01],
        ['a','Semimajor axis',b.parent ? 'km' : 'AU',b.parent ? (b.parent>4 ? 1000 : 70000) : .05,b.parent ? (b.parent>4 ? 60000 : 50000000) : 150,'log'],
        ['e','Eccentricity','',0,.85,.001],
        ['inc','Inclination','°',0,180,.1],
        ['node','Ascending node','°',0,360,.1],
        ['peri','Periapsis angle','°',0,360,.1],
        ['phase','Phase at day 0','°',0,360,.1]
      ])
    ];
  }
  const fmt=x=>x===0 ? '0' : x<.0001 ? x.toExponential(2) : Number(x.toPrecision(6)).toLocaleString('en-US',{maximumSignificantDigits:7});
  const stores=['l5Metal','l5Silicate'];
  for(const [key,[name]] of Object.entries(Elements.reservoirs)){
    $('scope').add(new Option(name,key));
    if(key==='l5')for(const id of stores){
      $('scope').add(new Option(Elements.recipes[id][0],id));
      $(id).onclick=()=>inspectReserve('l5',id);
    }
  }
  $('highlight').add(new Option('None',''));
  for(const [key,name] of Object.entries(Elements.names)) $('highlight').add(new Option(name,key));
  function showChemistry(){
    $('elements').setAttribute('aria-pressed',ui.chemistry);
    $('motion').setAttribute('aria-pressed',!ui.chemistry);
    const inventory=ui.chemistry||ui.view==='l5';
    $('motionPanel').hidden=inventory;
    $('elementPanel').hidden=!inventory;
    $('legend').hidden=ui.view==='lightbox'||ui.view==='globe'||ui.view==='l5'||shoreMode()||faceView()||!ui.chemistry||!ui.highlight;
    dirty=true;
    if(!inventory)return;
    for(const id of stores)$(id).setAttribute('aria-pressed',ui.scope===id);
    $('highlight').value=ui.highlight;
    $('trace').checked=ui.trace;
    $('unitShare').textContent=ui.trace?'By mass':'Mass %';
    $('unitMass').textContent=ui.trace?'kg':'Earth masses';
    $('scope').value=ui.scope;
    $('legend').style.color=Elements.colors[ui.highlight]||'';
    $('legend').textContent=Elements.names[ui.highlight]+' · relative abundance';
    const {mass,name,fractions}=Elements.inventory(sys,ui.selected,ui.scope);
    $('reserveEdit').hidden=!Object.hasOwn(sys.reserves,ui.scope)||['l5','debris'].includes(ui.scope);
    $('reserveLabel').textContent=ui.scope==='asteroids'?'Loose belt (Earth masses)':'Assigned Earth masses';
    if(!$('reserveEdit').hidden)$('reserve').value=sys.reserves[ui.scope];
    $('inventory').textContent=name+' · '+(mass ? fmt(mass)+' Earths · '+(mass*Orbits.kgEarth).toExponential(4)+' kg' : 'Mass unassigned');
    $('abundances').replaceChildren();$('stack').replaceChildren();
    for(const [key,f] of Object.entries(fractions).sort((a,b)=>b[1]-a[1])){
      const strip=document.createElement('span'), color=Elements.colors[key];
      strip.style.background=color;strip.style.width=(f*100)+'%';$('stack').append(strip);
      if(ui.trace&&(key==='other'||f>=.01))continue;
      const row=$('abundances').insertRow(), label=row.insertCell();
      const swatch=document.createElement('i');swatch.style.background=color;
      label.append(swatch,Elements.names[key]);
      const parts=f<1e-6 ? Number((f*1e9).toPrecision(4))+' ppb' : Number((f*1e6).toPrecision(4))+' ppm';
      row.insertCell().textContent=ui.trace?parts:fmt(100*f);
      row.insertCell().textContent=mass ? ui.trace?(mass*f*Orbits.kgEarth).toExponential(3):fmt(mass*f) : '—';
      if(ui.highlight===key)row.style.color=color;
    }
  }
  $('motion').onclick=()=>{ui.chemistry=false;showChemistry();};
  $('elements').onclick=()=>{ui.chemistry=true;showChemistry();};
  $('scope').onchange=e=>{ui.scope=e.target.value;showChemistry();};
  $('highlight').onchange=e=>{ui.highlight=e.target.value;showChemistry();};
  $('trace').onchange=e=>{ui.trace=e.target.checked;showChemistry();};
  $('reserve').onchange=e=>{
    if(e.target.validity.valid&&Number.isFinite(e.target.valueAsNumber))sys.reserves[ui.scope]=e.target.valueAsNumber;
    showChemistry();
  };
  $('reserve').onkeydown=e=>{if(e.key==='Enter')e.currentTarget.blur();};
  function describe(b){
    if(!b.id){
      const spots=Orbits.sunspots(sys.day);
      return '11.5 yr cycle · '+(spots.patches.length/2)+' spot groups · '+Math.round(spots.activity*100)+'% activity';
    }
    if(b.region==='asteroids')return 'Belt dwarf · carbonaceous rock and water ice';
    if(b.moon)return 'Corinthius · '+fmt(b.a)+' AU · one moon';
    if(b.family==='lunar')return 'Moon · '+fmt(b.a)+' km · '+fmt(b.inc)+'° to the orbit around the star';
    if(!b.parent)return b.kind==='gas' ? sys.bodies.filter(m=>m.parent===b.id).length+' direct moons · 2 ring shepherds' : Elements.recipes[Elements.material(b)][0];
    if(b.family==='major'){
      const flux=Orbits.heat(b,sys.bodies);
      return (b.companion ? (b.id===17?'Binary primary':'Hosts a submoon') : b.terrain)+
        (flux===null ? '' : ' · tidal heat ≈ '+Number(flux.toPrecision(3))+' W/m²');
    }
    if(b.family==='binary')return 'Binary companion · separation orbit';
    if(b.family==='submoon')return 'Submoon · orbits Moon 8';
    return (b.inc>90?'Retrograde':b.inc===90?'Polar':'Prograde')+' · '+(b.family==='irregular'?'captured fragment':'ring shepherd');
  }
  function editor() {
    const b=sys.bodies[ui.selected];
    $('noShower').hidden=true;
    $('body').value=b.id;
    const panel=$('parameters'),list=[];
    panel.replaceChildren();
    let group;
    for(const [key,title,unit,lo,hi,step] of fields(b)){
      if(key==='mass'||key==='rate'){
        group=document.createElement('div');group.className='param-group';
        const heading=document.createElement('h2');
        heading.textContent=key==='mass' ? 'Mass and rotation' : 'Orbit around '+sys.bodies[b.parent].name;
        heading.className='kicker';group.append(heading);panel.append(group);
      }
      const row=document.createElement('div'),label=document.createElement('label');
      const small=document.createElement('small'),num=document.createElement('input'),bar=document.createElement('input');
      row.className='param';label.textContent=title;small.textContent=unit;label.append(small);
      const log=step==='log';
      Object.assign(num,{type:'number',min:lo,max:hi,step:'any',id:'n-'+key});
      Object.assign(bar,{type:'range',min:log ? 0 : lo,max:log ? 1 : hi,step:log ? .0001 : step,id:'r-'+key});
      bar.setAttribute('aria-label',title+' '+unit);label.htmlFor=num.id;
      row.append(label,num,bar);group.append(row);
      list.push(()=>{
        num.value=key==='mass'&&b.mass<.0001 ? b.mass.toExponential(3) : clean(b[key]);
        bar.value=log ? Math.log(b[key]/lo)/Math.log(hi/lo) : b[key];
        bar.setAttribute('aria-valuetext',num.value+' '+unit);
        progress(bar);
      });
      function change(v){
        if (Number.isFinite(v)) Orbits.edit(sys,b,key,clamp(v,lo,hi));
        if(systemScale())ui.zoom=Math.min(ui.zoom,maxZoom(ui));
        for(const refresh of list) refresh();
        $('context').textContent=describe(b);
        $('noShower').hidden=true;
        if(b.moon||b.family==='lunar')ledger();
        dirty=true;
      }
      bar.oninput=()=>change(log ? clean(lo*(hi/lo)**bar.valueAsNumber) : bar.valueAsNumber);
      num.onchange=()=>change(num.valueAsNumber);
      num.onkeydown=e=>{if(e.key==='Enter')num.blur();};
    }
    list.forEach(f=>f());
    $('period').previousElementSibling.textContent=b.id ? 'Orbit period' : 'Initial type';
    $('speed').previousElementSibling.textContent=b.id ? 'Orbital speed' : 'Initial age';
    $('context').textContent=describe(b);showChemistry();
    ledger();
    document.querySelector('aside').scrollTop=0;
    dirty=true;
  }
  function playback(dir) {
    playing=dir;previous=performance.now();
    ['reverse','pause','forward'].forEach((id,i)=>$(id).setAttribute('aria-pressed',dir===i-1));
    dirty=true;
  }
  function showRate(){
    $('warp').value=ui.warp;progress($('warp'));
    $('rateLabel').value=units[ui.warp]+' / sec';
    $('warp').setAttribute('aria-valuetext',units[ui.warp]+' per second');
  }
  const rootGiant=()=>Number(ui.view)>4 ? sys.bodies[Number(ui.view)].parent : Number(ui.view)===2?0:Number(ui.view)||0;
  const homeView=()=>ui.view==='orbit'||ui.view==='l5'||ui.view==='2'||ui.view==='globe'||shoreMode();
  const systemScale=()=>ui.view==='scale';
  function ledger(){
    const planet=sys.bodies[2],moon=sys.bodies[planet.moon];
    const amounts={toPlanet:planet.mass,toMoon:moon.mass,toL5:sys.reserves.l5,toDebris:sys.reserves.debris};
    for(const [id,m] of Object.entries(amounts))$(id).querySelector('span').textContent=fmt(m);
    $('budget').textContent=fmt(Object.values(amounts).reduce((a,b)=>a+b))+' Earth masses';
  }
  function homeMap(local){
    ui.view=local?'2':'orbit';ui.swarm=false;fit();
    select(sys.bodies[local?sys.bodies[2].moon:2]);
  }
  function inspectReserve(scope,material){
    if(scope==='l5'&&sys.reserves.l5>0){
      if(ui.view!=='l5'){
        ui.view='l5';ui.selected=2;ui.swarm=false;fit();
      }
      ui.scope=material||'l5';showView();editor();
      return;
    }
    if(ui.view!=='orbit'&&!systemScale())homeMap(false);
    ui.chemistry=true;ui.scope=scope;showChemistry();
    $('scope').scrollIntoView({block:'nearest'});
  }
  $('toPlanet').onclick=$('solarView').onclick=()=>homeMap(false);
  $('reserveView').onclick=()=>inspectReserve('l5');
  $('toMoon').onclick=$('moonView').onclick=()=>homeMap(true);
  const faceView=()=>ui.view==='2'&&ui.lunar==='face';
  for(const mode of ['Orbit','Scale','Face'])$('lunar'+mode).onclick=()=>{
    ui.lunar=mode.toLowerCase();fit();select(sys.bodies[sys.bodies[2].moon]);
  };
  $('moonLight').onclick=()=>{ui.moonLight=!ui.moonLight;showView();};
  $('globeView').onclick=()=>{ui.view='globe';ui.swarm=false;fit();select(sys.bodies[2]);};
  const shoreMode=()=>ui.view==='shore';
  const compassPoints=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'];
  const heading=az=>compassPoints[Math.round(Orbits.wrap(az)/22.5)%16];
  const degrees=n=>Math.round(n)+'°';
  const shoreBodies=[0,sys.bodies[2].moon,'l5',1,3,4];
  const dotColor=id=>id==='l5'?'#ffce94':id===0?'#ffd080':sys.bodies[id].color;
  const compass=$('compass');
  const sights=shoreBodies.map(id=>{
    const btn=document.createElement('button');
    const cols=Array.from({length:3},()=>document.createElement('span'));
    const mark=document.createElement('i');mark.style.background=dotColor(id);
    cols[0].append(mark,id==='l5'?'L5 reserve':id===sys.bodies[2].moon?'Moon':id?sys.bodies[id].name:'Sun');
    btn.append(...cols);$('sights').append(btn);
    btn.onclick=()=>faceObject(id);
    return {id,btn,cols};
  });
  // Take a single bearing. Playback moves the sky past the fixed camera.
  function faceObject(id){
    const obj=Horizon.sample(sys).objects.find(b=>b.id===id);
    if(!obj)return;
    if(id==='l5')ui.zoom=120;
    aim(obj.az,obj.apparent);
  }
  function aim(az,alt){
    ui.yaw=Orbits.wrap(az);ui.pitch=clamp(alt,-90,90);dirty=true;
  }
  function expand(active){
    document.body.classList.toggle('expanded',active);
    $('wide').textContent=active?'Return':'Expand';
    $('wide').title=active?'Return to the inspector (Esc)':'Hide the panels (F)';
    dirty=true;
  }
  $('wide').onclick=()=>expand(!document.body.classList.contains('expanded'));
  $('shoreView').onclick=()=>{
    ui.view='shore';ui.swarm=false;fit();
    if(ui.warp>2){ui.warp=1;showRate();}
    $('shoreNotice').textContent='';showView();
    document.querySelector('aside').scrollTop=0;
  };
  const shoreSettings=['localWeather','skyNames','sunLabel','mountainArrows','lift'];
  for(const id of shoreSettings)$(id).onchange=e=>{ui[id]=e.target.checked;dirty=true;};
  for(const peak of Horizon.peaks)$(peak.id).onclick=()=>{
    const p=Horizon.profile(peak,ui.lift);
    ui.zoom=peak.zoom;
    aim(peak.data.az,p.rim??p.summit);
  };
  $('zenith').onclick=()=>{ui.zoom=1;aim(ui.yaw,90);};
  $('waterline').onclick=()=>{
    const {az,alt,zoom}=Horizon.waterline;
    ui.zoom=zoom;aim(az,alt);
  };
  $('nextFront').onclick=()=>{
    const day=Weather.nextFront(sys);
    if(day===null)return;
    ui.localWeather=$('localWeather').checked=true;
    jump(day);
  };
  const tideCurve=$('tideCurve'),turns={low:$('nextLow'),high:$('nextHigh')};
  const tideOffset=e=>clamp((e.offsetX/tideCurve.clientWidth*280-6)/268,0,1);
  const metres=v=>(v>=0?'+':'−')+Math.abs(v).toFixed(2)+' m';
  const interval=mins=>Math.floor(mins/60)+'h '+mins%60+'m';
  let preview=null,lastTide=null;
  tideCurve.onpointermove=e=>{preview=tideOffset(e);if(lastTide)drawTide(lastTide);};
  tideCurve.onpointerleave=()=>{preview=null;if(lastTide)drawTide(lastTide);};
  tideCurve.onclick=e=>{preview=null;jump(sys.day+tideOffset(e));};
  for(const [kind,button] of Object.entries(turns)){
    button.onclick=()=>{
      const event=Horizon.tideTable(sys)[kind];
      if(event)jump(event.day);
    };
  }
  function drawTide({points,height,trend,high,low}){
    const forecast=preview===null?null:Horizon.tide(sys,sys.day+preview);
    $('waterLevel').textContent=forecast===null?
      metres(height)+'  ·  '+(trend>0?'Rising':trend<0?'Falling':'Turning'):
      'In '+interval(Math.round(1440*preview))+'  ·  '+metres(forecast);
    for(const [kind,event] of Object.entries({low,high})){
      const button=turns[kind];
      button.disabled=!event;
      const minutes=event?Math.max(1,Math.round((event.day-sys.day)*1440)):0;
      button.firstElementChild.textContent=event?'in '+interval(minutes):'—';
      button.title=event?'Go to '+kind+' water at '+metres(event.height):'No turn within 48 hours';
    }
    const c=tideCurve.getContext('2d'),span=Math.max(1.35,...points.map(Math.abs));
    const x=i=>6+268*i/(points.length-1),y=v=>26-21*v/span;
    c.setTransform(2,0,0,2,0,0);c.clearRect(0,0,280,68);
    c.font='11px "Segoe UI",sans-serif';c.fillStyle='#9eafc0';c.lineWidth=.7;
    c.strokeStyle='#2a3c4a';c.beginPath();
    for(let i=0;i<=4;i++){
      const px=6+i*67;
      c.moveTo(px,3);c.lineTo(px,49);
      c.textAlign=i===0?'left':i===4?'right':'center';
      c.fillText(i?'+'+6*i+'h':'Now',px,63);
    }
    c.stroke();c.beginPath();c.strokeStyle='#536370';c.setLineDash([3,4]);
    c.moveTo(6,26);c.lineTo(274,26);c.stroke();c.setLineDash([]);
    const fade=c.createLinearGradient(0,2,0,51);
    fade.addColorStop(0,'#6ed9c660');fade.addColorStop(1,'#4796c60a');
    c.beginPath();points.forEach((v,i)=>c.lineTo(x(i),y(v)));
    c.strokeStyle='#88ded0';c.lineWidth=1.7;c.stroke();
    c.lineTo(274,50);c.lineTo(6,50);c.closePath();c.fillStyle=fade;c.fill();
    function dot(px,py,r,color){
      c.fillStyle=color;c.beginPath();c.arc(px,py,r,0,Math.PI*2);c.fill();
    }
    for(const e of [high,low])if(e&&e.day-sys.day<=1)dot(6+(e.day-sys.day)*268,y(e.height),2.6,'#fff0cb');
    dot(6,y(height),3.5,'#88ded0');
    if(forecast!==null){
      const px=6+268*preview;
      c.strokeStyle='#f6c780';c.lineWidth=1;c.beginPath();c.moveTo(px,3);c.lineTo(px,49);c.stroke();
      dot(px,y(forecast),3.5,'#f6c780');
    }
  }
  compass.onclick=e=>{
    const x=e.offsetX/compass.clientWidth*250-125,y=97.5-e.offsetY/compass.clientHeight*195;
    aim(Math.atan2(x,y)/Orbits.deg,Math.max(0,90-90*Math.hypot(x,y)/76));
  };
  function watch(which){
    const shower=which==='shower';
    const day=shower?scene.showerNight(sys):Horizon.sunlightEvent(sys,which);
    $('shoreNotice').textContent=day!==null?'':shower?'No visible shower found on this orbit.':'No crossing found with these settings.';
    if(day===null)return;
    jump(day);
    const st=Horizon.sample(sys);
    ui.zoom=1;
    if(shower){
      const r=st.radiants[0];
      aim(r.az+58,Math.max(31,r.alt-17));
    }else if(which==='night'){
      const target=st.objects.slice(1,5).find(b=>b.alt>10);
      aim(target?.az??180,Math.max(26,target?.alt??28));
    }else aim(st.sun.az,10);
    ui.warp=shower?0:1;showRate();
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)playback(1);
  }
  $('sunrise').onclick=()=>watch('rise');$('sunset').onclick=()=>watch('set');
  $('night').onclick=()=>watch('night');$('watchShower').onclick=()=>watch('shower');
  $('watchReserve').onclick=$('reserveSky').onclick=()=>{
    if(!shoreMode())$('shoreView').click();
    const day=scene.doubleEvening(sys,ui.localWeather);
    $('shoreNotice').textContent=day===null?'No evening view of L5 in the next two weeks.':'';
    if(day===null)return;
    jump(day);
    faceObject('l5');ui.warp=0;showRate();
  };
  function drawCompass(st){
    const c=compass.getContext('2d'),D=Orbits.deg;
    c.setTransform(2,0,0,2,250,195);c.clearRect(-125,-98,250,196);
    const circle=(r,fill,stroke)=>{
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);
      if(fill){c.fillStyle=fill;c.fill();}
      if(stroke){c.strokeStyle=stroke;c.stroke();}
    };
    const at=(bearing,alt)=>{
      const radius=76*(1-Math.max(0,alt)/90);
      return [radius*Math.sin(bearing*D),-radius*Math.cos(bearing*D)];
    };
    circle(76,'#09121e','#43596d');circle(51,null,'#273849');circle(25,null,'#273849');
    c.strokeStyle='#273849';c.beginPath();c.moveTo(-76,0);c.lineTo(76,0);c.moveTo(0,-76);c.lineTo(0,76);c.stroke();
    c.save();c.rotate(ui.yaw*D);
    c.beginPath();c.moveTo(0,0);c.arc(0,0,76,(-90-st.fov/2)*D,(-90+st.fov/2)*D);c.closePath();
    c.fillStyle='#63cfbd24';c.fill();
    c.strokeStyle='#86dbce';c.beginPath();c.moveTo(0,-82);c.lineTo(0,-69);c.stroke();c.restore();
    c.font='11px "Segoe UI"';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#adbdcd';
    for(let i=0;i<4;i++)c.fillText('NESW'[i],...at(i*90,0).map(x=>x*1.18));
    for(const obj of st.objects){
      if(obj.alt<0||!shoreBodies.includes(obj.id))continue;
      c.save();c.translate(...at(obj.az,obj.alt));
      circle(obj.id===0?4.8:obj===st.moon?4.1:2.8,dotColor(obj.id),'#0a1420');
      c.restore();
    }
    c.save();c.translate(...at(ui.yaw,ui.pitch));circle(5,null,'#89efdb');c.restore();
  }
  function updateShore(st){
    const sun=st.sun.alt,light=sun>6?'Daylight':sun>-.83?'Low sun':sun>-6?'Civil twilight':
      sun>-12?'Nautical twilight':sun>-18?'Deep twilight':'Night';
    const mins=Math.floor(st.obs.solarHour*60)%1440,pad=n=>String(n).padStart(2,'0');
    const clock=pad(Math.floor(mins/60))+':'+pad(mins%60);
    $('solarTime').textContent=clock+' solar time';
    $('lightLevel').textContent=light;
    const air=st.conditions;
    $('localSky').textContent=ui.localWeather?air.description+' · '+Math.round(air.temperature)+' °C':'Weather hidden';
    $('marineWeather').textContent=ui.localWeather?heading(air.from)+' '+Math.round(air.wind)+' km/h · '+Math.round(air.pressure)+' hPa':'';
    $('nextFront').disabled=Weather.nextFront(sys,st.weather)===null;
    lastTide=st.tide;
    drawTide(lastTide);
    $('season').textContent=st.weather.season;
    $('watchReserve').disabled=!st.reserve;
    $('pairSight').hidden=!st.reserveInView;
    if(st.reserveInView)$('pairSight').textContent='L5 separation · '+(st.reserve.separation*60).toFixed(2)+'′';
    $('localShower').textContent=st.event.intensity?'Stream '+st.event.stream.name+' · '+Math.round(100*st.event.intensity)+'%'+
      (sun>-6?' · daylight':st.radiants.length?' · radiant '+heading(st.radiants[0].az):' · below horizon'):'';
    $('mapTitle').textContent='Victoria · '+clock+(ui.pitch<5?' · '+metres(st.tide.height):'');
    const precision=ui.zoom>=10?2:0;
    const bearing=Number(Orbits.wrap(ui.yaw).toFixed(precision))%360;
    $('mapDetail').textContent=heading(bearing)+' '+bearing.toFixed(precision)+'° · '+ui.pitch.toFixed(precision)+'° elevation';
    $('cameraAngle').textContent=st.fov.toFixed(st.fov<10?2:0)+'° field';
    $('peakInfo').hidden=!st.landmark;
    if(st.landmark){
      const p=Horizon.profile(st.landmark,ui.lift),d=st.landmark.data;
      const status=p.rim?'Dome above ridge':p.ridge>p.summit?'Tip behind ridge':'Tip above ridge';
      $('peakInfo').textContent=Math.round(d.height).toLocaleString('en-US')+' m · '+(d.meters/1000).toFixed(1)+' km · '+d.az.toFixed(2)+'°\n'+status+' · '+(p.rim??p.summit).toFixed(3)+'° up';
    }
    for(const {id,btn,cols} of sights){
      const b=st.objects.find(item=>item.id===id);
      btn.hidden=!b;
      if(!b)continue;
      btn.disabled=b.apparent+b.size<0;
      btn.title=btn.disabled?'Below the horizon':'Face '+b.name;
      cols[1].textContent=degrees(Math.round(b.az)%360)+' '+heading(b.az);
      cols[2].textContent=b.alt.toFixed(1)+'°';
    }
    drawCompass(st);
  }
  $('dayZero').onclick=()=>{jump(0);fit();};
  // Keep the central sightline when moving between inertial and
  // planet-fixed cameras, including after a tilt or orbital edit.
  $('ground').onchange=e=>{
    const planet=sys.bodies[2],axes=Orbits.spinAxes(planet,sys);
    const spin=Orbits.rotation(planet,sys),lock=e.target.checked;
    const v=Orbits.direction(-90-ui.yaw+(lock?0:spin),ui.pitch);
    const rotated=axes.map((axis,i)=>v.reduce((sum,x,j)=>sum+x*(lock?axis[j]:axes[j][i]),0));
    const {lon,lat}=Orbits.bearing(rotated);
    ui.ground=lock;ui.yaw=Orbits.wrap(-90-lon+(lock?spin:0));ui.pitch=lat;dirty=true;
  };
  function locateGround(lon,lat,zoom){
    ui.ground=true;ui.yaw=Orbits.wrap(-90-lon);ui.pitch=lat;ui.zoom=zoom;
    $('ground').checked=true;dirty=true;
  }
  let chosenTrack=null;
  function centerStorm(storm){
    chosenTrack=storm.track;
    ui.clouds=true;$('clouds').setAttribute('aria-pressed',true);
    locateGround(storm.lon,storm.lat,2.4);
  }
  function focusedStorm(s){return s.active.find(item=>item.track===chosenTrack)||s.active[0];}
  $('centerStorm').onclick=()=>{
    const storm=focusedStorm(Weather.sample(sys));
    if(storm){playback(0);centerStorm(storm);}
  };
  function goStorm(dir){
    const peak=Weather.nextStorm(sys,dir);
    if(!peak)return;
    jump(peak.time);
    centerStorm({track:peak.track,lon:peak.track.lon,lat:peak.track.lat});
  }
  $('prevStorm').onclick=()=>goStorm(-1);
  $('nextStorm').onclick=()=>goStorm(1);
  for(const pole of ['north','south'])$(pole+'Ice').onclick=()=>{
    const time=Weather.seek(sys,Weather[pole+'Peak']);
    if(time===null)return;
    jump(time);locateGround(-45,pole==='north'?82:-82,1.35);
  };
  const weatherTime=$('weatherTime');
  let yearStart=null;
  weatherTime.oninput=()=>{
    const s=Weather.sample(sys);
    if(!Number.isFinite(s.period))return;
    yearStart??=sys.day-s.day*s.period/Weather.year;
    jump(yearStart+weatherTime.valueAsNumber*s.period/Weather.year);
    progress(weatherTime);
  };
  weatherTime.onchange=weatherTime.onblur=()=>{yearStart=null;dirty=true;};
  function updateWeather(s){
    const running=Number.isFinite(s.period);
    $('weatherSeason').textContent=s.season+' · North';
    $('weatherDay').textContent='Day '+s.day.toFixed(1)+' / '+Weather.year;
    weatherTime.disabled=!running;
    if(yearStart===null){weatherTime.value=s.day;progress(weatherTime);}
    for(const pole of ['north','south']){
      const el=$(pole+'Ice'),value=Math.round(100*s[pole])+'%';
      el.querySelector('output').textContent=value;el.style.setProperty('--ice',value);
      el.disabled=Weather.seek(sys,Weather[pole+'Peak'],0,s)===null;
    }
    const storm=focusedStorm(s);
    $('stormCount').textContent=s.active.length+' active '+(s.active.length===1?'system':'systems');
    $('stormWind').textContent=storm?Math.round(storm.wind)+' km/h':'';
    $('centerStorm').disabled=!storm;
    $('centerStorm').firstElementChild.textContent=storm?storm.track.basin+' · '+storm.name:'Quiet tropics';
    $('prevStorm').disabled=!Weather.nextStorm(sys,-1,s);
    $('nextStorm').disabled=!Weather.nextStorm(sys,1,s);
  }
  for(const key of ['clouds','daylight'])$(key).onclick=()=>{
    ui[key]=!ui[key];$(key).setAttribute('aria-pressed',ui[key]);dirty=true;
  };
  $('toL5').onclick=()=>inspectReserve('l5');
  $('toDebris').onclick=()=>inspectReserve('debris');
  function stepShower(dir){
    const day=Orbits.crossingDay(sys,dir);
    $('noShower').hidden=day!==null;
    if(day!==null)jump(day);
  }
  $('lastShower').onclick=()=>stepShower(-1);
  $('nextShower').onclick=()=>stepShower(1);
  function updateShower(event){
    const active=event.intensity>0;
    $('showerName').textContent=active?'Meteor shower '+event.stream.name:'Between showers';
    $('showerStrength').textContent=active?Math.round(event.intensity*100)+'%':'1–1.31 AU';
    $('showerBar').firstElementChild.style.width=event.intensity*100+'%';
    $('lastShower').disabled=sys.day<=-1e7;
    $('nextShower').disabled=sys.day>=1e7;
    $('mapTitle').textContent=ui.view==='globe'?'Corinthius · Early Holocene':faceView()?'Moon · Near side':
      active?'Crossing · stream '+event.stream.name:ui.view==='2'?'Corinthius · Moon':'Corinthius · 1 AU';
  }
  const skyMode=()=>ui.view==='lightbox';
  const selectedStar=()=>scene.stars[ui.starId-1];
  const latitude=x=>(x>=0?'+':'')+x.toFixed(6)+'°';
  const longitude=x=>Orbits.wrap(Number(x.toFixed(6))).toFixed(6)+'°';
  $('starId').max=scene.stars.length;
  $('starCount').textContent='of '+scene.stars.length.toLocaleString('en-US');
  const populations=new Map();
  function addPopulation(key,name){
    const list=scene.stars.filter(s=>scene.matches(s,key));
    populations.set(key,list);
    $('population').add(new Option(name+' · '+list.length.toLocaleString('en-US'),key));
  }
  addPopulation('all','All systems');addPopulation('binary','Binary systems');
  for(let i=1;i<=8;i++)addPopulation(String(i),'Moving group '+i);
  for(const b of sys.bodies.filter(b=>!b.parent))
    $('observer').add(new Option(b.id?b.name:'Central star',b.id));
  const velocityInputs=[...$('vectors').querySelectorAll('input')];
  const maxSpeed=1000;
  function showVelocities(){
    $('velocityId').textContent='#'+String(ui.starId).padStart(4,'0');
    const values=[...sys.bodies[0].velocity,...Orbits.velocityOf(selectedStar(),sys)];
    velocityInputs.forEach((input,i)=>input.value=Number(values[i].toFixed(3)));
    const group=populations.get(String(selectedStar().group));
    $('vectors').querySelectorAll('.mean').forEach((cell,i)=>{
      cell.hidden=!group;
      if(group&&i)cell.textContent=(group.reduce((sum,s)=>sum+Orbits.velocityOf(s,sys)[i-1],0)/group.length).toFixed(2);
    });
  }
  velocityInputs.forEach((input,i)=>{
    Object.assign(input,{min:-maxSpeed,max:maxSpeed,step:'any'});
    input.onchange=()=>{
      const n=input.valueAsNumber;
      if(Number.isFinite(n)&&input.validity.valid){
        const v=i<3 ? sys.bodies[0].velocity : Orbits.velocityOf(selectedStar(),sys).slice();
        v[i%3]=Number(n.toFixed(3));
        sys.starVelocities={...sys.starVelocities};
        if(i>=3)sys.starVelocities[ui.starId]=v;
        dirty=true;
      }
      showVelocities();
    };
    input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
  });
  $('restoreSpeeds').onclick=()=>{
    sys.bodies[0].velocity=template[0].velocity.slice();
    sys.starVelocities={...sys.starVelocities};
    delete sys.starVelocities[ui.starId];
    showVelocities();dirty=true;
  };
  function starPanel(){
    const s=selectedStar();
    $('population').value=ui.population;
    $('gravity').checked=ui.gravity;
    $('systemClass').textContent=(s.binary?'Binary':'Single')+' · '+(s.mass+(s.binary?.mass||0)).toFixed(2)+' M☉'+
      (s.group?' · Moving group '+s.group:'');
    $('binaryView').hidden=!s.binary;
    $('binaryDetail').hidden=!s.binary||ui.binaryMap;
    $('overview').hidden=!$('binaryDetail').hidden;
    $('binaryView').textContent=ui.binaryMap?'Orbit':'Sky map';
    if(s.binary){
      $('primaryMass').textContent='A   '+s.mass.toFixed(3)+' M☉';
      $('secondaryMass').textContent='B   '+s.binary.mass.toFixed(3)+' M☉';
      $('binaryPeriod').textContent=periodLabel(s.binary.days)+' orbit';
    }
    $('starId').value=s.id;$('observer').value=ui.observer;
    $('grid').checked=ui.grid;$('starLabels').checked=ui.starLabels;$('trails').checked=ui.trails;
    showVelocities();
    dirty=true;
  }
  function updateSky(st){
    const s=st.motion;
    $('starSummary').textContent=(ui.starId===scene.nearest()?'Nearest neighbor · ':'Distance · ')+s.distance.toFixed(5)+' ly';
    $('longitude').textContent=longitude(s.lon);
    $('latitude').textContent=latitude(s.lat);
    $('xyz').textContent=s.pos.map(n=>n.toFixed(4)).join('  ');
    $('radialSpeed').textContent=(Math.round(s.radial*1000)/1000).toFixed(3)+' km/s';
    $('properMotion').textContent=s.proper.toFixed(4)+'″/yr';
    $('apparentLon').textContent=longitude(st.apparent.lon);
    $('apparentLat').textContent=latitude(st.apparent.lat);
    $('parallax').textContent=st.shift.toFixed(5)+'″';
    $('mapTitle').textContent='Lightbox · year '+Math.floor(sys.day/365.25).toLocaleString('en-US');
    $('mapDetail').textContent=st.visible+' systems · '+st.fov.toFixed(1)+'° field';
    const shift=s.deflection;
    $('gravityShift').textContent=ui.gravity?'Δ '+(shift<.001?fmt(shift*Orbits.AU)+' km':fmt(shift)+' AU'):'Straight-line drift';
    $('cameraAngle').textContent=Orbits.wrap(90-ui.yaw).toFixed(1)+'°  /  '+(-ui.pitch).toFixed(1)+'°';
    if($('binaryDetail').hidden)scene.overview($('overview'),selectedStar());
    else{
      const sep=scene.binaryDiagram($('binaryOrbit'),selectedStar(),sys.day);
      $('binaryDistance').textContent=sep.toFixed(2)+' AU apart';
      $('binaryBack').disabled=sys.day<=-1e7;$('binaryAhead').disabled=sys.day>=1e7;
    }
  }
  function locate(){
    const frame=scene.fieldAt(sys,ui,sys.day);
    const pos=frame ? frame.position(ui.starId) : Orbits.relativePosition(selectedStar(),sys);
    const s=Orbits.bearing(ui.observer?Orbits.sightline(pos,Orbits.state(sys.bodies[ui.observer],sys).pos):pos);
    ui.yaw=Orbits.wrap(90-s.lon);ui.pitch=-s.lat;dirty=true;
  }
  function chooseStar(id,center=true){
    if(Number.isInteger(id)&&scene.stars[id-1])ui.starId=id;
    if(!scene.matches(selectedStar(),ui.population))ui.population='all';
    if(center)locate();
    starPanel();
  }
  $('starId').onchange=e=>chooseStar(e.target.valueAsNumber);
  $('starId').onkeydown=e=>{if(e.key==='Enter')e.target.blur();};
  function browseStar(delta){
    const list=populations.get(ui.population);
    chooseStar(list[(list.indexOf(selectedStar())+delta+list.length)%list.length].id);
  }
  $('prevStar').onclick=()=>browseStar(-1);
  $('nextStar').onclick=()=>browseStar(1);
  $('population').onchange=e=>{
    ui.population=e.target.value;
    const list=populations.get(ui.population);
    ui.binaryMap=false;
    if(ui.population!=='all')ui.zoom=1;
    const first=ui.population==='all'?selectedStar():(list.find(s=>s.binary)||list[0]);
    chooseStar(first.id);
    if(Number(ui.population))fit();
  };
  $('binaryView').onclick=()=>{ui.binaryMap=!ui.binaryMap;starPanel();};
  $('binaryBack').onclick=()=>jump(sys.day-selectedStar().binary.days/8);
  $('binaryAhead').onclick=()=>jump(sys.day+selectedStar().binary.days/8);
  $('locate').onclick=locate;
  $('nearest').onclick=()=>chooseStar(scene.nearest());
  $('observer').onchange=e=>{ui.observer=Number(e.target.value);dirty=true;};
  $('overview').onclick=e=>chooseStar(scene.overviewPick(e.offsetX/e.target.clientWidth,e.offsetY/e.target.clientHeight));
  for(const k of ['grid','starLabels','trails','gravity'])$(k).onchange=e=>{ui[k]=e.target.checked;dirty=true;};
  function showView() {
    const host=rootGiant(), nested=Number(ui.view)>4;
    const tab=homeView()?'orbit':systemScale()?'system':host?String(host):ui.view;
    for(const el of $('view').children)el.setAttribute('aria-pressed',el.dataset.view===tab);
    $('systemViews').hidden=tab!=='system';
    $('enlarged').setAttribute('aria-pressed',ui.view==='system');
    $('systemScale').setAttribute('aria-pressed',systemScale());
    const binary=ui.view==='l5';
    $('scaleInfo').hidden=!systemScale();
    $('ruler').hidden=!systemScale()&&!binary;
    $('orbitPanel').classList.toggle('reserve',binary);
    $('reserveView').setAttribute('aria-pressed',binary);
    $('reserveView').disabled=!sys.reserves.l5;
    $('reserveInfo').hidden=!binary;
    if(binary){
      const pair=Orbits.l5Pair(sys);
      $('metalMass').textContent=fmt(pair.parts[0].mass)+' Earths';
      $('silicateMass').textContent=fmt(pair.parts[1].mass)+' Earths';
      $('pairOrbit').textContent=fmt(pair.separation)+' km apart · '+pair.days.toFixed(2)+' days per orbit';
    }
    $('construction').hidden=$('homeViews').hidden=!homeView();
    $('solarView').setAttribute('aria-pressed',ui.view==='orbit');
    $('moonView').setAttribute('aria-pressed',ui.view==='2');
    const close=ui.view==='globe';
    $('globeView').setAttribute('aria-pressed',close);
    $('surfaceTools').hidden=!close;
    $('lunarTools').hidden=ui.view!=='2';
    for(const mode of ['Orbit','Scale','Face'])$('lunar'+mode).setAttribute('aria-pressed',ui.lunar===mode.toLowerCase());
    $('moonLight').hidden=!faceView();$('moonLight').setAttribute('aria-pressed',ui.moonLight);
    $('weather').hidden=!close;
    $('ground').checked=ui.ground;
    for(const key of ['clouds','daylight'])$(key).setAttribute('aria-pressed',ui[key]);
    for(const key of ['paths','history','labels'])$(key).parentElement.hidden=close||faceView();
    if(binary)$('history').parentElement.hidden=true;
    $('linear').parentElement.hidden=homeView()||systemScale();
    $('satellites').hidden=!host;
    $('regular').setAttribute('aria-pressed',!nested&&!ui.swarm);
    $('swarm').setAttribute('aria-pressed',ui.swarm);
    $('pair').setAttribute('aria-pressed',nested);
    $('pair').textContent=host===3?'Moon 8 pair':'Submoon';
    const members=sys.bodies.filter(b=>b.parent===host);
    $('mapTitle').textContent=nested ? (host===3?'Moon 8 · binary':'Moon 8 · submoon') :
      ui.swarm ? members.filter(b=>b.family==='irregular').length+' outer satellites' :
      host ? sys.bodies[host].name+' · '+members.filter(b=>b.family==='major').length+' major moons' :
      ui.view==='inner' ? 'Inner system' : 'Single star · 5 Gyr';
    $('mapDetail').textContent=ui.swarm?'Amber retrograde · blue prograde':
      nested?'Barycentric view · enlarged bodies':(ui.linear ? 'Linear' : 'Compressed')+' distances · enlarged bodies';
    if(systemScale()){
      $('mapTitle').textContent='1:1 scale';
      $('mapDetail').textContent='';
    }
    if(homeView())$('mapDetail').textContent=ui.view==='orbit'?'1–1.31 AU · Moon spacing enlarged':'Linear distance · enlarged bodies';
    if(binary){$('mapTitle').textContent='L5 reserve · 1:1 scale';$('mapDetail').textContent='';}
    if(close)$('mapDetail').textContent='Earth 10,000 years ago · reconstruction';
    if(ui.view==='2'&&ui.lunar==='scale')$('mapDetail').textContent='True scale · shared center of mass';
    if(faceView())$('mapDetail').textContent=ui.moonLight?'From Corinthius · daylight':'From Corinthius · stellar lighting';
    sys.precession=ui.precession;
    $('orbitPanel').hidden=skyMode()||shoreMode();$('lightPanel').hidden=!skyMode();
    $('shorePanel').hidden=$('wide').hidden=!shoreMode();
    $('scene').classList.toggle('shore',shoreMode());
    $('shoreView').setAttribute('aria-pressed',shoreMode());
    for(const id of shoreSettings)$(id).checked=ui[id];
    if(!shoreMode())expand(false);
    $('above').hidden=skyMode()||faceView();
    $('sky').setAttribute('aria-label',skyMode()?'Neighboring stars. Select a star in the sky or inspector.':'Orbital diagram. Select a body in the diagram or inspector.');
    if(close)$('sky').setAttribute('aria-label','Corinthius, a reconstruction of early Holocene Earth. Drag to rotate and scroll to zoom.');
    if(faceView())$('sky').setAttribute('aria-label','Moon seen from Corinthius. Scroll to zoom.');
    if(shoreMode()){
      $('legend').hidden=$('above').hidden=true;
      $('sky').setAttribute('aria-label','Sky over Victoria. Drag to look around and scroll to zoom.');
    }
    if(skyMode()){
      $('legend').hidden=true;
      starPanel();
    }
    for (const key of ['labels','paths','linear','precession','history']) $(key).checked=ui[key];
    dirty=true;
  }
  function fit(){
    ui.zoom=1;dirty=true;
    if(shoreMode()){ui.zoom=Horizon.waterline.zoom;aim(180,11);return;}
    if(skyMode()){
      locate();
      if(Number(ui.population)){
        const frame=scene.fieldAt(sys,ui,sys.day);
        const position=s=>frame ? frame.position(s.id) : Orbits.relativePosition(s,sys);
        const axis=position(selectedStar());
        const angle=Math.max(...populations.get(ui.population).map(s=>Orbits.separation(axis,position(s))));
        ui.zoom=clamp(.63/Math.tan(angle*Orbits.deg),.4,6);
      }
      return;
    }
    if(ui.view==='globe'){ui.yaw=355;ui.pitch=ui.ground?41:17;return;}
    ui.yaw=0;ui.pitch=homeView()?57:Number(ui.view)===4 ? 48 : 32;
  }
  function select(b){
    ui.selected=b.id;
    if(b.moon&&faceView())ui.lunar='orbit';
    ui.scope='body';
    if(systemScale()){
      ui.zoom=Math.min(ui.zoom,maxZoom(ui));
    }else if(b.parent && Number(ui.view)!==b.id &&
      (ui.view!==String(b.parent)||ui.swarm!==(b.family==='irregular'))){
      ui.swarm=b.family==='irregular';ui.view=String(b.parent);fit();
    }
    else if(!b.parent && ((Number(ui.view)&&Number(ui.view)!==b.id)||(ui.view==='inner'&&b.id>2&&b.region!=='asteroids')||(ui.view==='orbit'&&b.id>2)||(ui.view==='globe'&&b.id!==2))){
      ui.view='system';ui.swarm=false;fit();
    }
    showView();editor();
  }
  for(const el of $('view').children) el.onclick=()=>{
    const view=el.dataset.view;
    ui.view=view;ui.swarm=false;fit();
    if(skyMode()){showView();document.querySelector('aside').scrollTop=0;return;}
    select(sys.bodies[Number(view)||(['inner','orbit'].includes(view) ? 2 : 0)]);
  };
  $('systemScale').onclick=()=>{
    if(systemScale())return;
    ui.view='scale';ui.zoom=1;showView();
  };
  $('enlarged').onclick=()=>{
    if(!systemScale())return;
    let b=sys.bodies[ui.selected];
    while(b.parent)b=sys.bodies[b.parent];
    ui.view='system';ui.zoom=1;select(b);
  };
  $('focusBody').onclick=()=>{
    const b=sys.bodies[ui.selected],r=Orbits.radiusKm(b);
    if(r>0)ui.zoom=Math.min(maxZoom(ui),Orbits.systemExtentKm(sys)*(b.kind==='gas'?.31:.42)/r);
    dirty=true;
  };
  function updateScale(b,kmPerPixel){
    const d=2*Orbits.radiusKm(b),px=d/kmPerPixel;
    $('diameter').textContent='Diameter '+fmt(d)+' km';
    $('pixelSize').textContent=Number(px.toPrecision(3))+' px across';
    $('focusBody').disabled=d===0;
    updateRuler(kmPerPixel);
  }
  function updateRuler(kmPerPixel){
    const unit=kmPerPixel>=Orbits.AU/1000?Orbits.AU:1;
    const target=Math.min(126,sky.clientWidth*.21)*kmPerPixel/unit;
    const power=10**Math.floor(Math.log10(target));
    const span=power*(target>=power*5?5:target>=power*2?2:1);
    $('ruler').style.setProperty('--length',span*unit/kmPerPixel+'px');
    $('ruler').textContent=fmt(span)+(unit===1?' km':' AU');
  }
  $('regular').onclick=()=>{ui.view=String(rootGiant());ui.swarm=false;fit();select(sys.bodies[Number(ui.view)]);};
  $('swarm').onclick=()=>select(sys.bodies.find(b=>b.parent===rootGiant()&&b.family==='irregular'));
  $('pair').onclick=()=>select(sys.bodies[rootGiant()===3 ? 31 : 32]);
  for(const [title,filter] of [
    ['Star and planets',b=>!b.parent],
    ['Corinthius',b=>b.parent===2],
    ['Giant I',b=>b.parent===3&&b.family!=='irregular'],
    ['Giant II',b=>b.parent===4&&b.family!=='irregular'],
    ['Companions',b=>b.parent>4],
    ['Giant I · outer swarm',b=>b.parent===3&&b.family==='irregular'],
    ['Giant II · outer swarm',b=>b.parent===4&&b.family==='irregular']
  ]){
    const group=document.createElement('optgroup');group.label=title;
    for(const b of sys.bodies.filter(filter))group.append(new Option(b.name,b.id));
    $('body').append(group);
  }
  $('body').onchange=()=>select(sys.bodies[Number($('body').value)]);
  for(const key of ['labels','paths','linear','precession','history']) $(key).onchange=()=>{
    ui[key]=$(key).checked;
    if(key==='history'&&ui.history)ui.precession=true;
    if(!ui.precession)ui.history=false;
    showView();
  };
  $('warp').oninput=()=>{ui.warp=$('warp').valueAsNumber;showRate();};
  $('fit').onclick=fit;
  $('above').onclick=()=>{ui.pitch=90;ui.yaw=0;if(!systemScale())ui.zoom=1;dirty=true;};
  function maxZoom(cfg,model=sys){
    if(cfg.view==='scale')return Orbits.systemExtentKm(model)/Math.max(.1,Orbits.radiusKm(model.bodies[cfg.selected]));
    if(cfg.view==='shore')return 120;
    return cfg.view==='globe'||(cfg.view==='2'&&cfg.lunar==='face')?2.5:20;
  }
  function zoom(factor){ui.zoom=clamp(ui.zoom*factor,shoreMode()?.65:.3,maxZoom(ui));dirty=true;}
  $('in').onclick=()=>zoom(systemScale()?2:1.25);$('out').onclick=()=>zoom(systemScale()?.5:.8);
  const sky=$('sky');
  let drag=null;
  sky.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*(systemScale()?.003:.001)));};
  sky.onpointerdown=e=>{
    if(drag||e.button!==0||faceView())return;
    sky.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:ui.yaw,pitch:ui.pitch,moved:false};
  };
  sky.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const x=e.clientX-drag.x,y=e.clientY-drag.y;
    if(Math.hypot(x,y)>3) drag.moved=true;
    if(!drag.moved)return;
    if(shoreMode()){
      const f=Horizon.camera(drag.yaw,drag.pitch,ui.zoom,sky.clientWidth,sky.clientHeight).f;
      aim(drag.yaw-Math.atan(x/f)/Orbits.deg,drag.pitch+Math.atan(y/f)/Orbits.deg);
      return;
    }
    if(skyMode()){
      const step=1/(Math.min(sky.clientWidth,sky.clientHeight*1.35)*.46*ui.zoom*Orbits.deg);
      ui.yaw=Orbits.wrap(drag.yaw-x*step);ui.pitch=clamp(drag.pitch-y*step,-90,90);
    }else{
      ui.yaw=Orbits.wrap(drag.yaw+x*.4);ui.pitch=clamp(drag.pitch+y*.35,-90,90);
    }
    dirty=true;
  };
  sky.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    if(!drag.moved&&!shoreMode()){
      const box=sky.getBoundingClientRect(),b=scene.pick(e.clientX-box.left,e.clientY-box.top);
      if(b?.reserve)inspectReserve(b.reserve,ui.view==='l5'?b.material:null);
      else if(b)skyMode()?chooseStar(b.id,false):select(b);
    }
    drag=null;
  };
  sky.onlostpointercapture=()=>{drag=null;dirty=true;};
  $('forward').onclick=()=>playback(1);$('reverse').onclick=()=>playback(-1);$('pause').onclick=()=>playback(0);
  function jump(day){playback(0);if(Number.isFinite(day))sys.day=clamp(day,-1e7,1e7);}
  $('plus').onclick=()=>jump(sys.day+Number($('step').value));
  $('minus').onclick=()=>jump(sys.day-Number($('step').value));
  $('epoch').onfocus=()=>playback(0);
  $('epoch').onchange=()=>jump($('epoch').valueAsNumber);
  $('epoch').onblur=()=>{dirty=true;};
  $('epoch').onkeydown=e=>{if(e.key==='Enter')e.currentTarget.blur();};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&document.body.classList.contains('expanded')){expand(false);return;}
    if($('guide').open||e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select'))return;
    if(shoreMode()){
      if(e.key.toLowerCase()==='f'){$('wide').click();return;}
      const delta={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(delta){
        e.preventDefault();const step=(e.shiftKey?15:4)/ui.zoom;
        aim(ui.yaw+step*delta[0],ui.pitch+step*delta[1]);return;
      }
    }
    const command={j:-1,k:0,l:1,' ':playing ? 0 : 1}[e.key.toLowerCase()];
    if(command!==undefined && !(e.key===' '&&e.target.matches('button'))){e.preventDefault();playback(command);}
  });
  $('info').onclick=()=>{playback(0);$('guide').showModal();};
  function refresh() {showView();showRate();editor();playback(0);}
  $('reset').onclick=()=>{
    if(confirm('Discard current edits and return to the initial model?')){
      sys=createSystem();ui=initial();chosenTrack=null;refresh();
    }
  };
  $('save').onclick=()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({version:13,sys,ui})],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='corinthius-day-'+Math.floor(sys.day)+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  };
  $('open').onclick=()=>{playback(0);$('file').click();};
  $('file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    try{
      const ok=condition=>{if(!condition)throw Error('Invalid settings');};
      const within=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi;
      ok(file.size<512000);
      const data=JSON.parse(await file.text()),next=createSystem(),cfg=initial();
      ok(Number.isInteger(data.version)&&within(data.version,1,13)&&within(data.sys.day,-1e7,1e7)&&within(data.sys.dustOffset,-1e10,1e10));
      next.day=data.sys.day;next.dustOffset=data.sys.dustOffset;
      if(data.version>=4){
        const validVector=v=>Array.isArray(v)&&v.length===3&&v.every(x=>within(x,-maxSpeed,maxSpeed));
        const home=data.sys.bodies[0].velocity;
        ok(validVector(home));next.bodies[0].velocity=home;
        for(const [key,v] of Object.entries(data.sys.starVelocities)){
          ok(String(Number(key))===key&&Number.isInteger(Number(key))&&scene.stars[Number(key)-1]&&validVector(v));
          next.starVelocities[key]=v;
        }
      }
      const old=data.version===1 ? Orbits.create(true).bodies : null;
      if(!old)for(const k of Object.keys(next.reserves)){
        if(data.version<6&&(k==='l5'||k==='debris'))continue;
        ok(within(data.sys.reserves[k],0,100000));next.reserves[k]=data.sys.reserves[k];
      }
      if(data.version<6){
        // Rebuild the former second planet, retaining other bodies and clock.
        const source=data.sys.bodies[2].mass;
        ok(within(source,.132,13.2));
        if(source>=Orbits.rebuild.planet+Orbits.rebuild.moon)Object.assign(next.reserves,Orbits.residue(source));
        else{
          const ratio=source/Orbits.rebuild.source;
          for(const b of [next.bodies[2],next.bodies[next.bodies[2].moon]])b.mass*=ratio;
          next.reserves.l5*=ratio;next.reserves.debris*=ratio;
        }
      }
      for(const b of next.bodies){
        if(data.version<6&&(b.moon||b.family==='lunar'))continue;
        if(old&&!old[b.id])continue;
        if(data.version===2&&b.region==='asteroids'){
          // Take the dwarf from the old reserve, including depleted belts.
          b.mass=Math.min(b.mass,next.reserves.asteroids);
          next.reserves.asteroids-=b.mass;
          continue;
        }
        const src=data.sys.bodies[b.id];ok(src.id===b.id);
        for(const [key,,,lo,hi] of [...fields(b),['spin0','','',0,360]]){
          if(old&&src[key]===old[b.id][key])continue;
          ok(within(src[key],lo,hi));b[key]=src[key];
        }
      }
      for(const key of Object.keys(cfg)){
        if(data.version<12&&key==='sunLabel')continue;
        if(data.version<11&&key==='mountainArrows')continue;
        if(data.version<10&&key==='lift')continue;
        if(data.version<9&&['localWeather','skyNames'].includes(key))continue;
        if(!Object.hasOwn(data.ui,key)&&(data.version<6||data.version<7&&['clouds','daylight'].includes(key)||data.version<8&&['ground','lunar','moonLight'].includes(key)))continue;
        ok(typeof data.ui[key]===typeof cfg[key]);cfg[key]=data.ui[key];
      }
      if(data.version<8){
        const planet=next.bodies[2],moon=next.bodies[planet.moon];
        if(planet.tilt===23.44)planet.tilt=template[2].tilt;
        if(moon.spin0===0&&Math.abs(moon.spin-1/27.284606296913235)<1e-10){
          moon.spin=moon.rate/Orbits.period(moon,next.bodies);
          moon.spin0=Orbits.wrap(moon.node+moon.peri+moon.phase+180);
        }
      }
      ok(['orbit','scale','face'].includes(cfg.lunar));
      if(cfg.view==='2'&&cfg.lunar==='face')ok(cfg.selected===next.bodies[2].moon&&cfg.zoom<=2.5);
      ok([...$('scope').options].some(o=>o.value===cfg.scope)&&[...$('highlight').options].some(o=>o.value===cfg.highlight));
      ok(views.includes(cfg.view)&&Number.isInteger(cfg.selected)&&next.bodies[cfg.selected]);
      if(cfg.view==='globe')ok(cfg.selected===2&&cfg.zoom<=2.5);
      if(cfg.view==='shore')ok(cfg.zoom>=.65);
      if(cfg.view==='l5')ok(next.reserves.l5>0);
      ok(Number.isInteger(cfg.starId)&&scene.stars[cfg.starId-1]);
      ok(populations.has(cfg.population)&&scene.matches(scene.stars[cfg.starId-1],cfg.population));
      ok(Number.isInteger(cfg.observer)&&next.bodies[cfg.observer]?.parent===0);
      ok(Number.isInteger(cfg.warp)&&rates[cfg.warp]&&within(cfg.zoom,.3,maxZoom(cfg,next))&&within(cfg.pitch,-90,90)&&within(cfg.yaw,0,360));
      sys=next;ui=cfg;chosenTrack=null;refresh();
    }catch{alert('Unable to read this model. Your current settings are unchanged.');}
    finally{e.target.value='';}
  };
  function tick(now) {
    const elapsed=Math.max(0,Math.min(.25,(now-previous)/1000));previous=now;
    if(playing&&!document.hidden){
      sys.day+=elapsed*playing*rates[ui.warp];
      if(Math.abs(sys.day)>=1e7)jump(sys.day);
      dirty=true;
    }
    if((playing||dirty)&&document.activeElement!==$('epoch'))$('epoch').value=Number(sys.day.toFixed(6));
    if(dirty){
      const b=sys.bodies[ui.selected],st=scene.render(sys,ui,!!playing||!!drag?.moved);
      if(st&&shoreMode()){
        updateShore(st);
      }else if(st&&skyMode()){
        updateSky(st);
      }else if(st) {
        if(ui.view==='l5')updateRuler(st.kmPerPixel);
        else if(homeView())updateShower(st.encounter);
        if(ui.view==='globe')updateWeather(st.weather);
        if(!b.id)$('context').textContent=describe(b);
        $('period').textContent=b.id ? periodLabel(Orbits.period(b,sys.bodies)/b.rate) : 'G2 V';
        $('speed').textContent=b.id ? st.speed.toFixed(3)+' km/s' : '5 Gyr';
        $('rotation').textContent=periodLabel(1/Math.abs(b.spin))+(b.spin<0 ? ' ↶' : '');
        if(systemScale())updateScale(b,st.kmPerPixel);
        const magnification=ui.zoom<1000?ui.zoom.toFixed(1):Number(ui.zoom.toPrecision(3)).toLocaleString('en-US');
        $('cameraAngle').textContent=(faceView()?'':Math.round(ui.pitch)+'°  ·  ')+magnification+'×';
      }
      dirty=false;
    }
    requestAnimationFrame(tick);
  }
  new ResizeObserver(()=>dirty=true).observe(sky);
  document.addEventListener('visibilitychange',()=>{previous=performance.now();dirty=true;});
  refresh();
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches) playback(1);
  requestAnimationFrame(tick);
})();
