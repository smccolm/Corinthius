// Illustrative bulk mass fractions. Mixtures are by mass, including water's
// oxygen and hydrogen. These are inventories, not surface or ore abundances.
const Elements = (() => {
  const orbit = typeof module === 'undefined' ? Orbits : require('./orbits.js');
  const names = {H:'Hydrogen',He:'Helium',O:'Oxygen',Fe:'Iron',Si:'Silicon',Mg:'Magnesium',
    C:'Carbon',S:'Sulfur',Ni:'Nickel',N:'Nitrogen',Ca:'Calcium',Al:'Aluminium',other:'Other'};
  const colors = {H:'#87c6fa',He:'#b59ee8',O:'#7be1d9',Fe:'#e79363',Si:'#e5c387',Mg:'#add886',
    C:'#a4b4c9',S:'#f4d575',Ni:'#e3ae9c',N:'#859af2',Ca:'#cd97bb',Al:'#aec1d8',other:'#8894a3'};
  // Approximate ppm by mass in rock and metal, respectively. Rounded
  // starting analogues from Wang, Lineweaver & Ireland, arXiv:1708.08718,
  // Table 1 (mantle/core). These are assumptions for fictional materials.
  const minor={
    Li:['Lithium',1.6,1.6],F:['Fluorine',19,0],Na:['Sodium',2600,1370],
    P:['Phosphorus',82,2770],Cl:['Chlorine',16,460],K:['Potassium',237,206],
    Ti:['Titanium',1170,0],V:['Vanadium',85,122],Cr:['Chromium',2580,6590],
    Mn:['Manganese',1040,3260],Co:['Cobalt',103,2370],Cu:['Copper',28,154],
    Zn:['Zinc',54,29],Se:['Selenium',.076,8.6],Mo:['Molybdenum',.041,5],
    Pd:['Palladium',.0061,2.72],Ag:['Silver',.0056,.24],I:['Iodine',.0085,.092],
    Pt:['Platinum',.0069,5.45],Au:['Gold',.00092,.48],Pb:['Lead',.17,1.72],
    Th:['Thorium',.08,0],U:['Uranium',.02,0]
  };
  const tint=['#e9a4a7','#9de5be','#f4c684','#a6bbfa','#e1a5ef','#a2d4ec'];
  const rockPpm={N:2,He:.0046},metalPpm={N:93},gasPpm={};
  for(const [i,[key,[name,rock,metal]]] of Object.entries(minor).entries()){
    names[key]=name;colors[key]=tint[i%tint.length];
    rockPpm[key]=rock;metalPpm[key]=metal;
    // Dilute refractory material in gas. No stellar abundance fit implied.
    gasPpm[key]=.004*(.68*rock+.32*metal);
  }
  function allocate(mix,source,ppm){
    for(const [key,value] of Object.entries(ppm)){
      if(!value)continue;
      mix[key]=value*1e-6;
      mix[source]-=mix[key];
    }
    return mix;
  }
  const silicate=allocate({O:.45,Si:.22,Mg:.21,Fe:.065,Ca:.025,Al:.02,other:.01},'other',rockPpm);
  const alloy=allocate({Fe:.9,Ni:.065,S:.035},'Fe',metalPpm);
  const water={H:.1119,O:.8881};
  const volatiles={H:.19,C:.45,N:.36};
  const solar={H:.738,He:.248,O:.006,C:.0025,N:.0007,Fe:.0013,Si:.0007,Mg:.0007,S:.0003,
    Ni:.00007,Ca:.00006,Al:.00006,other:.00161};
  function blend(...parts){
    const mix={};
    for(const [weight,material] of parts){
      for(const [key,f] of Object.entries(material)) mix[key]=(mix[key]||0)+weight*f;
    }
    return mix;
  }
  const recipes={
    star:['Solar mixture',allocate(solar,'other',gasPpm)],
    gas:['Hydrogen-rich giant',blend([.68,{H:1}],[.24,{He:1}],[.04,water],[.03,silicate],[.01,volatiles])],
    coolGas:['Volatile-rich giant',blend([.62,{H:1}],[.24,{He:1}],[.07,water],[.05,silicate],[.02,volatiles])],
    iron:['Large metallic core',blend([.55,alloy],[.45,silicate])],
    rock:['Rock and metallic core',blend([orbit.rebuild.rockAlloy,alloy],[.675,silicate],[.005,water])],
    lunar:['Silicate Moon with a small core',blend([.99,silicate],[orbit.rebuild.moonAlloy,alloy])],
    stone:['Silicate rock',blend([.84,silicate],[.16,alloy])],
    sulfur:['Sulfur-rich rock',blend([.72,silicate],[.25,alloy],[.03,{S:1}])],
    carbon:['Carbonaceous rock',blend([.6,silicate],[.16,alloy],[.17,water],[.07,{C:1}])],
    ice:['Volatile ices and rock',blend([.56,water],[.09,volatiles],[.31,silicate],[.04,alloy])],
    ocean:['Ice shell and rock',blend([.28,water],[.59,silicate],[.13,alloy])],
    metal:['Nickel–iron',blend([.85,alloy],[.15,silicate])],
    rings:['Icy debris',blend([.93,water],[.07,silicate])],
    cloud:['Diffuse gas',allocate({H:.74,He:.25,other:.01},'other',gasPpm)]
  };
  // Keep the parent's bulk mixture for the planet. Subtract the Moon's
  // actual component masses before dividing the remaining stock 99 to 1.
  const {source,planet,moon}=orbit.rebuild;
  const remaining=source-planet-moon;
  const leftover=blend([(source-planet)/remaining,recipes.rock[1]],[-moon/remaining,recipes.lunar[1]]);
  recipes.l5=['L5 reserve',leftover];
  // The alloy is separated first. All remaining water stays with the silicates.
  const waterShare=.005*(source-planet)/(remaining*(1-orbit.l5MetalShare));
  recipes.l5Metal=['L5 · Metal',alloy];
  recipes.l5Silicate=['L5 · Silicate',blend([1-waterShare,silicate],[waterShare,water])];
  recipes.debris=['Dust and chunks',leftover];
  const beltClass=(a,q)=>a>10 ? (q<.85?'ice':'carbon') :
    q<.12 ? 'metal' : q<.85-.55*(a-2.16)/1.72 ? 'stone' : 'carbon';
  // Resolve 62 of the original 1,550 equal-mass populations into one dwarf.
  // The remaining tracers drive both rendering and the loose belt inventory.
  const samples=orbit.belts();
  let resolved=Math.round(samples.filter(p=>!p.outer).length*orbit.dwarfShare);
  const beltSamples=samples.filter(p=>{
    p.type=beltClass(p.a,p.mix);
    if(!p.outer&&p.type==='carbon'&&resolved>0){resolved--;return false;}
    return true;
  });
  for(const [key,outer] of [['asteroids',false],['kuiper',true]]){
    const particles=beltSamples.filter(d=>d.outer===outer);
    const counts={};
    for(const p of particles){
      const type=p.type;
      counts[type]=(counts[type]||0)+1;
    }
    recipes[key]=[outer?'Outer belt mixture':'Inner belt mixture',
      blend(...Object.entries(counts).map(([type,n])=>[n/particles.length,recipes[type][1]]))];
  }
  const reservoirs={
    l5:['L5 reserve',orbit.residue().l5,'l5'],debris:['Meteor belt',orbit.residue().debris,'debris'],
    asteroids:['Asteroid belt',orbit.beltMass*(1-orbit.dwarfShare),'asteroids'], kuiper:['Kuiper belt',.06,'kuiper'],
    ring3:['Giant I rings',.000001,'rings'], ring4:['Giant II rings',.000004,'rings'],
    cloud:['Outer gas clouds',0,'cloud']
  };
  const initial=()=>Object.fromEntries(Object.entries(reservoirs).map(([key,v])=>[key,v[1]]));
  const material=b=>b.material||['star','iron','rock','gas','coolGas','ocean','ocean','ice','ice','ice'][b.id];
  function inventory(sys,selected,scope){
    const b=sys.bodies[selected];
    let name,rows=[];
    function addBody(body){rows.push([orbit.massEarth(body),material(body)]);}
    function addRegion(key){rows.push([sys.reserves[key],reservoirs[key][2]]);}
    if(scope==='body'){
      name=recipes[material(b)][0];addBody(b);
    }else if(['system','outside','available'].includes(scope)){
      name={system:'All assigned mass',outside:'All except the star',available:'Includes rings and moons'}[scope];
      sys.bodies.filter(x=>(scope==='system'||x.id!==0)&&(scope!=='available'||x.kind!=='gas')).forEach(addBody);
      Object.keys(reservoirs).forEach(addRegion);
    }else if(scope==='moons3'||scope==='moons4'){
      const id=Number(scope.at(-1));
      name=sys.bodies[id].name+' · all satellites';
      sys.bodies.filter(x=>x.parent===id||sys.bodies[x.parent].parent===id).forEach(addBody);
    }else if(scope==='rebuild'){
      name='Rocky II redistribution';
      addBody(sys.bodies[2]);addBody(sys.bodies[sys.bodies[2].moon]);addRegion('l5');addRegion('debris');
    }else if(scope==='l5Metal'||scope==='l5Silicate'){
      const share=scope==='l5Metal'?orbit.l5MetalShare:1-orbit.l5MetalShare;
      name=recipes[scope][0];rows.push([share*sys.reserves.l5,scope]);
    }else if(scope==='asteroids'){
      name='Loose belt + dwarf';addRegion(scope);
      sys.bodies.filter(x=>x.region===scope).forEach(addBody);
    }else{
      name=recipes[reservoirs[scope][2]][0];addRegion(scope);
    }
    const mass=rows.reduce((s,[m])=>s+m,0);
    const fractions=mass ? blend(...rows.map(([m,t])=>[m/mass,recipes[t][1]])) : recipes[rows[0][1]][1];
    return {mass,name,fractions};
  }
  const peak=Object.fromEntries(Object.keys(names).map(key=>
    [key,Math.max(...Object.values(recipes).map(([,mix])=>mix[key]||0))]));
  return {recipes,names,colors,material,initial,inventory,reservoirs,beltClass,beltSamples,peak};
})();
if(typeof module!=='undefined')module.exports=Elements;
