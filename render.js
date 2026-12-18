// Orthographic orbits over a perspective sky. Only the orbits use compression.
function createRenderer(sky, globe, invalidate=()=>{}) {
  const {TAU, deg, point, state, random} = Orbits;
  const g = sky.getContext('2d'), preview = globe.getContext('2d');
  const stars = Orbits.neighborhood(), dust = Elements.beltSamples;
  const debris=Orbits.debris();
  const textures = new Map(), sprite = document.createElement('canvas');
  const paint = sprite.getContext('2d');
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const mix = (a,b,c,s) => a.map((v,i) => v*c+b[i]*s);
  const unit = p => p.map(x=>x/(Math.hypot(...p)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function lookingFrom(pole,towardViewer){
    const front=unit(towardViewer),right=unit(cross(pole,front)),up=cross(front,right);
    return v=>[dot(right,v),dot(up,v),dot(front,v)];
  }

  function camera(yaw, elevation) {
    const c=Math.cos(yaw*deg), s=Math.sin(yaw*deg);
    const u=Math.sin(elevation*deg), v=Math.cos(elevation*deg);
    return p => [c*p[0]-s*p[1], u*(s*p[0]+c*p[1])+v*p[2], -v*(s*p[0]+c*p[1])+u*p[2]];
  }

  // Project the same moving catalogue in every view. Looking along camera
  // -Z puts longitude 90° - yaw and latitude -pitch at the field centre.
  const grid=[];
  for(let lon=0;lon<360;lon+=15)
    grid.push({main:lon===0,points:Array.from({length:181},(_,i)=>Orbits.direction(lon,i-90))});
  for(let lat=-75;lat<=75;lat+=15)
    grid.push({main:lat===0,points:Array.from({length:361},(_,i)=>Orbits.direction(i,lat))});

  // Cache only derived trajectory data. New systems, velocity edits and a
  // different central mass all require fresh day-zero initial conditions.
  let field,sourceSystem,sourceMass,sourceVelocities;
  function fieldAt(sys,ui,day){
    if(!ui.gravity)return null;
    if(sys!==sourceSystem||sourceMass!==sys.bodies[0].mass||sourceVelocities!==sys.starVelocities){
      field=Orbits.stellarGravity(stars,sys);
      sourceSystem=sys;sourceMass=sys.bodies[0].mass;sourceVelocities=sys.starVelocities;
    }
    return field.sample(day);
  }
  const matches=(s,filter)=>filter==='all'||(filter==='binary'?!!s.binary:s.group===Number(filter));
  function skyField(sys,ui,cam,w,h,origin){
    const full=ui.view==='lightbox', zoom=full ? ui.zoom : 1;
    const f=Math.min(w,h*1.35)*.46*zoom;
    const offset=origin ? state(sys.bodies[origin],sys).pos : null;
    const line=pos=>offset ? Orbits.sightline(pos,offset) : pos;
    const current=fieldAt(sys,ui,sys.day);
    const pastDay=sys.day-3652500;
    const previous=full&&ui.trails ? fieldAt(sys,ui,pastDay) : null;
    const filter=full?ui.population:'all';
    function project(p){
      const [x,y,z]=cam(p);
      if(z>=-1e-4)return null;
      return [w/2-f*x/z,h/2+f*y/z];
    }
    g.save();
    if(full&&ui.grid){
      g.lineWidth=1;
      for(const {main,points} of grid){
        g.strokeStyle=main?'#78c8c765':'#7da8cf29';
        g.beginPath();let pen=false;
        for(const p of points){
          const xy=project(p);
          if(xy){
            if(pen)g.lineTo(...xy);else g.moveTo(...xy);
          }
          pen=!!xy;
        }
        g.stroke();
      }
      g.font='11px Consolas, monospace';g.fillStyle='#87abbf';
      for(let lon=0;lon<360;lon+=15){
        const xy=project(Orbits.direction(lon,0));
        if(xy&&xy[1]>60&&xy[1]<h-55)g.fillText(lon+'°',xy[0]+5,xy[1]-6);
      }
    }
    const visible=[];
    let nearest=Infinity;
    for(const s of stars){
      const pos=current?current.position(s.id):Orbits.relativePosition(s,sys),sight=line(pos);
      const included=matches(s,filter);
      const distance=Math.hypot(...pos);
      const t=Math.min(1,s.light/(distance||1));
      if(full){
        if(distance<nearest){nearest=distance;nearestId=s.id;}
        const {lon,lat}=Orbits.bearing(sight);
        atlas[s.id-1]=[...hammer(lon,lat),t,included];
      }
      const xy=project(sight);
      if(!xy)continue;
      const [x,y]=xy;
      if(x<0||y<0||x>=w||y>=h)continue;
      if(!included){
        g.fillStyle='#adc6e14a';g.fillRect(x,y,1,1);
        continue;
      }
      const r=full ? .56+1.63*t**1.8 : .42+.8*t;
      if(full&&ui.trails){
        // Chord to the earlier barycenter, holding the orbital offset fixed.
        const past=project(line(previous?previous.position(s.id):Orbits.relativePosition(s,sys,pastDay)));
        if(past){
          const active=s.id===ui.starId;
          g.strokeStyle=active?'#95f6da':s.color;
          g.globalAlpha=active ? .88 : .12+.26*t;
          g.lineWidth=active ? 1.6 : .9;
          g.beginPath();g.moveTo(...past);g.lineTo(x,y);g.stroke();
          if(active){
            g.beginPath();g.arc(...past,3.5,0,TAU);g.stroke();
          }
          g.globalAlpha=1;
        }
      }
      const grouped=full&&s.group&&stars[ui.starId-1].group===s.group;
      if(grouped){
        g.strokeStyle='#72dcca';g.lineWidth=1;
        g.beginPath();g.arc(x,y,5,0,TAU);g.stroke();
      }
      if(full&&t>.43){
        const glow=g.createRadialGradient(x,y,0,x,y,7*r);
        glow.addColorStop(0,s.color+'99');glow.addColorStop(.26,s.color+'1e');glow.addColorStop(1,s.color+'00');
        g.fillStyle=glow;g.fillRect(x-7*r,y-7*r,14*r,14*r);
      }
      g.globalAlpha=full ? .42+.58*t : .25+.45*t;
      // The marker and hit target describe the system center. Draw the two
      // components at their actual angles when the field resolves them.
      let resolved=false;
      if(s.binary&&full&&zoom>1){
        const orbit=Orbits.binaryState(s,sys.day);
        const component=c=>project(sight.map((x,i)=>x+c.pos[i]/Orbits.AUperLy));
        const a=component(orbit.a),b=component(orbit.b);
        if(a&&b&&Math.hypot(a[0]-b[0],a[1]-b[1])>r*1.6){
          resolved=true;
          g.fillStyle=s.color;g.beginPath();g.arc(...a,r,0,TAU);g.fill();
          g.fillStyle='#ffce94';g.beginPath();g.arc(...b,r*.76,0,TAU);g.fill();
        }
      }
      if(!resolved){g.fillStyle=s.color;g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}
      if(full)visible.push({x,y,r,b:s,distance});
      g.globalAlpha=1;
    }
    g.restore();
    if(!full)return;
    hit=visible.sort((a,b)=>a.distance-b.distance);
    const selected=stars[ui.starId-1],target=visible.find(p=>p.b===selected);
    g.save();
    g.font='12px Consolas, monospace';g.lineWidth=3;
    g.textAlign='left';g.textBaseline='alphabetic';
    const labels=[];
    function caption(p,active){
      const {x,y,b}=p;
      const label='#'+String(b.id).padStart(4,'0')+'  '+p.distance.toFixed(2)+' ly';
      const l=x>w-137?x-130:x+18,top=y<87?y+28:y-14;
      if(!active&&(top<69||top>h-53||labels.some(([a,b])=>Math.abs(l-a)<130&&Math.abs(top-b)<25)))return;
      labels.push([l,top]);
      g.strokeStyle='#08121fee';g.strokeText(label,l,top);
      g.fillStyle=active?'#a2f4df':'#a8bfd6';g.fillText(label,l,top);
    }
    if(target){
      const {x,y}=target;
      caption(target,true);
      g.strokeStyle='#91efd7';g.lineWidth=1.3;
      g.beginPath();g.arc(x,y,12,0,TAU);
      for(const d of [-1,1]){
        g.moveTo(x+8*d,y);g.lineTo(x+18*d,y);
        g.moveTo(x,y+8*d);g.lineTo(x,y+18*d);
      }
      g.stroke();g.lineWidth=3;
    }
    if(ui.starLabels)for(const p of visible.slice(0,w<580?4:9))if(p!==target)caption(p,false);
    g.restore();
    const motion=Orbits.stellarMotion(selected,sys,current),sight=line(motion.pos);
    return {motion,apparent:Orbits.bearing(sight),shift:3600*Orbits.separation(motion.pos,sight),
      fov:2*Math.atan(w/(2*f))/deg,visible:visible.length};
  }

  // Hammer equal-area overview, with the same leftward longitudes as the sky.
  function hammer(lon,lat){
    const l=(Orbits.wrap(lon+180)-180)*deg/2,b=lat*deg;
    const d=Math.sqrt(1+Math.cos(b)*Math.cos(l));
    return [320-311*Math.cos(b)*Math.sin(l)/d,160-155.5*Math.sin(b)/d];
  }
  let nearestId=1;
  const atlas=new Array(stars.length);
  function overview(canvas,selected){
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,640,320);ctx.fillStyle='#07111c';
    ctx.beginPath();ctx.ellipse(320,160,311,155.5,0,0,TAU);ctx.fill();
    ctx.strokeStyle='#365167';ctx.lineWidth=1.7;ctx.stroke();
    ctx.strokeStyle='#1d3446';ctx.beginPath();
    for(let a=-150;a<=150;a+=30){
      for(let b=-90;b<=90;b+=2){
        if(b===-90)ctx.moveTo(...hammer(a,b));else ctx.lineTo(...hammer(a,b));
      }
    }
    for(let b=-60;b<=60;b+=30){
      ctx.moveTo(...hammer(-180,b));
      for(let a=-178;a<180;a+=2)ctx.lineTo(...hammer(a,b));
    }
    ctx.stroke();
    atlas.forEach(([x,y,t,included],i)=>{
      const s=stars[i],member=s.group&&s.group===selected.group&&included;
      const r=member?6:.6+2.3*t;
      ctx.fillStyle=member?'#95ffdb':s.color;ctx.globalAlpha=included?(member?1:.42+.58*t):.11;
      ctx.fillRect(x-r/2,y-r/2,r,r);
    });
    ctx.globalAlpha=1;ctx.strokeStyle='#9affe3';ctx.lineWidth=4;
    const [x,y]=atlas[selected.id-1];
    ctx.beginPath();ctx.arc(x,y,12,0,TAU);ctx.stroke();
  }
  function overviewPick(x,y){
    let best=Infinity,id;
    atlas.forEach(([a,b,,included],i)=>{
      if(!included)return;
      const d=(x*640-a)**2+(y*320-b)**2;
      if(d<best){best=d;id=i+1;}
    });
    return id;
  }

  function binaryDiagram(canvas,s,day){
    const ctx=canvas.getContext('2d'),b=s.binary,st=Orbits.binaryState(s,day);
    const mu=b.mass/(s.mass+b.mass);
    const scale=118/(b.a*(1+b.e)*(1-mu));
    // Face-on view in the pair's own plane, with periapsis on the right.
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.save();ctx.translate(canvas.width/2,canvas.height/2);
    const parts=[[st.a,-mu,'#ffcb86',s.mass],[st.b,1-mu,'#95dae9',b.mass]];
    for(const [,factor,ink] of parts){
      const a=b.a*scale*factor;
      ctx.strokeStyle=ink+'92';ctx.lineWidth=2;ctx.beginPath();
      ctx.ellipse(-a*b.e,0,Math.abs(a),Math.abs(a)*Math.sqrt(1-b.e*b.e),0,0,TAU);ctx.stroke();
    }
    ctx.strokeStyle='#c6deea';ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);
    ctx.moveTo(0,-7);ctx.lineTo(0,7);ctx.stroke();
    for(const [part,,ink,m] of parts){
      const x=dot(part.pos,b.axes[0])*scale,y=-dot(part.pos,b.axes[1])*scale;
      const r=6+6*Math.sqrt(m);
      const glow=ctx.createRadialGradient(x,y,0,x,y,r*3.8);
      glow.addColorStop(0,ink);glow.addColorStop(.32,ink+'55');glow.addColorStop(1,ink+'00');
      ctx.fillStyle=glow;ctx.fillRect(x-4*r,y-4*r,8*r,8*r);
      ctx.fillStyle=ink;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
    }
    ctx.restore();
    return st.separation;
  }

  // Decode the offline maps once, even when the clock is paused. Smaller
  // copies keep coastlines and clouds from flickering on the orbit markers.
  const maps=[],lunarMaps=[];
  let withClouds=true,weather;
  async function loadSurface(){
    const [land,weather,lunar]=await Promise.all([CorinthiusMaps.terrain,CorinthiusMaps.clouds,CorinthiusMaps.moon].map(async src=>{
      const img=new Image();img.src=src;await img.decode();return img;
    }));
    const buffer=document.createElement('canvas');
    const c=buffer.getContext('2d',{willReadFrequently:true});
    for(let h=land.height;h>12;h=Math.floor(h/2)){
      const w=h*2;
      buffer.width=w;buffer.height=h;
      c.imageSmoothingQuality='high';
      function read(img){
        c.drawImage(img,0,0,w,h);
        return c.getImageData(0,0,w,h).data;
      }
      const clear=read(land),clouds=read(weather);
      // The fourth channel stores water reflectivity. The source is an
      // unlit satellite mosaic with nearly black deep water.
      for(let p=0;p<clear.length;p+=4){
        const water=Math.min(1,Math.max(0,(clear[p+2]-clear[p+1]-6)/27))*Math.max(0,1-clear[p]/150);
        clear[p]=clear[p]*.91+8;
        clear[p+1]=clear[p+1]*.91+13+water*29;
        clear[p+2]=clear[p+2]*.91+17+water*62;
        clear[p+3]=255*water;
      }
      maps.push({w,h,clear,field:Weather.field(w,h,clear,clouds)});
      lunarMaps.push({w,h,clear:read(lunar)});
    }
    invalidate();
  }
  loadSurface().catch(err=>{console.error('Unable to load Corinthius surface',err);invalidate();});

  // Sample at pixel centers, wrapping at the antimeridian and clamping
  // over the poles. The equator and zero meridian match the spin indicator.
  function shadeSurface(map,lon,lat,z,sun,glint,pixels,off){
    const {w,h,clear:tex,field}=map;
    const x=(lon/TAU+2.5)*w-.5;
    const y=Math.max(0,Math.min(h-1,(.5-lat/Math.PI)*h-.5));
    const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b;
    const l=a%w,r=l===w-1?0:l+1;
    const i=4*(b*w+l),j=4*(b*w+r),row=b===h-1?0:w*4;
    const tl=(1-u)*(1-v),tr=u*(1-v),bl=(1-u)*v,br=u*v;
    const day=Math.max(0,sun);
    const light=.08+.92*Math.sqrt(day);
    const edge=1-z,rim=edge*edge*edge*(.15+.85*Math.min(1,day*4));
    if(!field){
      for(let k=0;k<3;k++){
        const tone=tl*tex[i+k]+tr*tex[j+k]+bl*tex[i+row+k]+br*tex[j+row+k];
        pixels[off+k]=(tone*1.15-33)*light;
      }
      return;
    }
    const band=field.rows[b],sea=tex[i+3]>125;
    const ice=Weather.ice(field,band,i/4,sea);
    const cloud=withClouds?Weather.cover(field,band,l+u,y):0;
    const ground=(1-cloud)*(1-ice),surface=ground*light;
    const white=light*(ice*(1-cloud)*208+cloud*240);
    const shine=glint*tex[i+3]*ground;
    pixels[off]=(tl*tex[i]+tr*tex[j]+bl*tex[i+row]+br*tex[j+row])*surface+rim*58+shine+white;
    pixels[off+1]=(tl*tex[i+1]+tr*tex[j+1]+bl*tex[i+row+1]+br*tex[j+row+1])*surface+rim*128+shine+white+light*(ice*(1-cloud)*18+cloud*7);
    pixels[off+2]=(tl*tex[i+2]+tr*tex[j+2]+bl*tex[i+row+2]+br*tex[j+row+2])*surface+rim*208+shine+white+light*(ice*(1-cloud)*35+cloud*14);
  }

  // Build seamless cylindrical albedo maps once. Shading and spin are applied per frame.
  function texture(b) {
    if (textures.has(b.id)) return textures.get(b.id);
    const base = [1,3,5].map(i=>parseInt(b.color.slice(i,i+2),16));
    const width=256,height=width/2;
    const tex = new Uint8ClampedArray(width*height*3), rng=random(98344+b.id*37);
    const fields = [8,16,32,64,128].map(n => {
      const grid=Float32Array.from({length:n*n},()=>rng()-.5);
      return (x,y)=>{
        const u=x*n,v=y*n,i=Math.floor(u),j=Math.floor(v),a=u-i,d=v-j;
        const f=(x0,y0)=>grid[((y0%n+n)%n)*n+(x0%n+n)%n];
        return (f(i,j)*(1-a)+f(i+1,j)*a)*(1-d)+(f(i,j+1)*(1-a)+f(i+1,j+1)*a)*d;
      };
    });
    for(let j=0;j<height;j++) for(let i=0;i<width;i++) {
      const x=i/width,y=j/height;
      let noise=0;
      fields.forEach((fn,k)=>noise+=fn(x,y)*.7**k);
      let level=1+.52*noise+.11*(rng()-.5), lift=0;
      if (b.kind==='gas') {
        const band=y+.016*noise+.009*Math.sin(TAU*x*2);
        const storm=Math.hypot((x-.42)*15,(y-.63)*28);
        level=1+.12*Math.cos(48*band)+.065*Math.sin(154*band)+.1*noise;
        lift=26+32*Math.cos(73*band)+24*noise;
        if(storm<1.4) level+=.22*Math.sin(storm*6);
      } else if (!b.id) {
        level=1.06+.19*noise+.19*(rng()-.5);
        lift=10+40*noise;
      } else if(b.material==='sulfur'){
        lift=25*Math.sin(noise*9);
        if(Math.abs(noise-.09)<.025){level=.35;lift=-10;}
      } else if(b.material==='ocean'||b.material==='ice'){
        level=1+.25*noise;
        if(Math.abs(noise+.05)<.02)level=.64;
        lift=22*Math.sin(3*y)+noise*17;
      } else if(noise>.12) lift=25;
      for(let k=0;k<3;k++) tex[(j*width+i)*3+k]=base[k]*level+lift*(k===2 ? 1.45 : 1);
    }
    if(textures.size>40)textures.delete(textures.keys().next().value);
    textures.set(b.id,tex);
    return tex;
  }
  function sphere(ctx,b,st,x,y,r,cam,light,guide=false,physical=false) {
    const [east,other,axis]=st.spinFrame.map(cam);
    const n=guide ? 206 : Math.max(12,Math.ceil(r>110?Math.min(r*2*devicePixelRatio,760):r*3));
    const levels=b.moon?maps:b.family==='lunar'?lunarMaps:null;
    const map=levels?.length ? levels.findLast(m=>m.w>=n*2.45)||levels[0] : null;
    if(map?.field)Weather.prepare(map.field,weather,withClouds);
    const angle=st.rotation*deg,tex=map?null:texture(b),width=256,height=128;
    const half=map&&unit([light[0],light[1],light[2]+1]);
    if(sprite.width!==n) sprite.width=sprite.height=n;
    const image=paint.createImageData(n,n), pixels=image.data;
    for(let j=0;j<n;j++) for(let i=0;i<n;i++){
      const a=(i+.5)*2/n-1,h=1-(j+.5)*2/n,rr=a*a+h*h;
      if(rr>1) continue;
      const z=Math.sqrt(1-rr);
      const lon=Math.atan2(other[0]*a+other[1]*h+other[2]*z,east[0]*a+east[1]*h+east[2]*z)-angle;
      const lat=Math.asin(Math.min(1,Math.max(-1,axis[0]*a+axis[1]*h+axis[2]*z)));
      const sun=light[0]*a+light[1]*h+light[2]*z;
      const off=(j*n+i)*4;
      pixels[off+3]=Math.min(1,(1-rr)*n/3)*255;
      if(map){
        const specular=half[0]*a+half[1]*h+half[2]*z;
        const glint=sun>0&&specular>.97 ? .17*specular**180 : 0;
        shadeSurface(map,lon,lat,z,sun,glint,pixels,off);
        continue;
      }
      const u=Math.floor(lon/TAU*width)&(width-1),v=Math.min(height-1,Math.floor((.5-lat/Math.PI)*height));
      const idx=(v*width+u)*3;
      let luminosity=b.id ? .24+.82*Math.max(0,sun)**.65 : .76+.36*z;
      if(!b.id)for(const spot of st.spots){
        const dy=lat-spot.lat;
        if(Math.abs(dy)>spot.r)continue;
        const dx=((lon-spot.lon+TAU*3.5)%TAU-Math.PI)*Math.cos(spot.lat);
        const d2=(dx*dx+dy*dy)/(spot.r*spot.r);
        if(d2<1)luminosity*=d2<.43 ? .25 : .55;
      }
      const rim = b.id ? 42*(1-z)**3 : 0;
      for(let k=0;k<3;k++) pixels[off+k]=tex[idx+k]*luminosity+rim;
    }
    paint.putImageData(image,0,0);
    if (!b.id && !guide && !physical) {
      const halo=ctx.createRadialGradient(x,y,r*.7,x,y,4.5*r);
      halo.addColorStop(0,'#ffdf9de0');halo.addColorStop(.12,'#ffa6365e');
      halo.addColorStop(.45,'#ff96261b');halo.addColorStop(1,'#ffa23900');
      ctx.fillStyle=halo;ctx.fillRect(x-5*r,y-5*r,10*r,10*r);
    }
    if(b.moon&&!physical){
      ctx.save();ctx.shadowColor='#63c9ff9e';ctx.shadowBlur=r>110?Math.min(17,r*.05):r*.16;
      ctx.drawImage(sprite,x-r,y-r,r*2,r*2);ctx.restore();
    }else ctx.drawImage(sprite,x-r,y-r,r*2,r*2);
    if (guide) {
      const meridian=mix(east,other,Math.cos(angle),Math.sin(angle));
      for(let i=-85;i<=85;i+=5) {
        const v=mix(meridian,axis,Math.cos(i*deg),Math.sin(i*deg));
        ctx.fillStyle=v[2]>0 ? '#fcfaf0df' : '#fcfaf03a';
        ctx.beginPath();ctx.arc(x+v[0]*r,y-v[1]*r,i===0 ? 5 : 1.8,0,TAU);ctx.fill();
      }
      ctx.strokeStyle='#90e5da';ctx.lineWidth=2;
      for(const d of [-1,1]){
        ctx.beginPath();ctx.moveTo(x+axis[0]*r*d*.94,y-axis[1]*r*d*.94);
        ctx.lineTo(x+axis[0]*r*d*1.25,y-axis[1]*r*d*1.25);ctx.stroke();
      }
    }
  }

  // Draw the far half, then the opaque planet, then the near half.
  function ringBands(b,st,x,y,cam,project,near,highlight,physical=false){
    const ring=Orbits.rings[b.id];
    const [u,v]=st.spinFrame.map(cam);
    const start=Math.atan2(-u[2],v[2])+(near?0:Math.PI);
    g.save();g.translate(x,y);
    g.transform(u[0],-u[1],v[0],-v[1],0,0);
    g.strokeStyle=highlight||ring.color;
    const r0=project(ring.inner),r1=project(ring.outer);
    const n=36;
    g.lineWidth=physical?(r1-r0)/(n+1):Math.max(.8,(r1-r0)/n+.2);
    for(let j=0;j<=n;j++){
      if(j===9||j===24||j===25)continue;
      g.globalAlpha=.28+.24*Math.cos(j*1.63)**2+.28*(j>10&&j<23);
      const radius=physical?r0+(j+.5)*g.lineWidth:r0+j*(r1-r0)/n;
      g.beginPath();g.arc(0,0,radius,start,start+Math.PI);g.stroke();
    }
    g.restore();
  }

  // An illustrative local flow through a stream. Direction comes from the
  // relative velocity at the node. The particles are tracers, not impactors.
  function localStream(sys,branch,intensity,cam,w,h,cx,cy,r,grit){
    if(!intensity)return;
    const [u,v]=cam(Orbits.streamVelocity(sys,branch)),span=Math.hypot(w,h),rng=random(grit?771:437);
    g.save();g.translate(cx,cy);g.rotate(Math.atan2(-v,u));
    const drift=sys.day*Math.hypot(u,v)*Orbits.AU/850000;
    for(let i=0;i<225;i++){
      const chunk=!grit&&i%7===0,phase=rng()+drift;
      const x=(phase-Math.floor(phase)-.5)*span,y=(rng()-.5)*span;
      const length=5+rng()*24;
      g.globalAlpha=intensity*(.18+.58*rng());
      if(chunk){
        g.fillStyle='#bb9e80';g.beginPath();g.arc(x,y,1.3+rng()*1.6,0,TAU);g.fill();
      }else{
        g.strokeStyle='#a2d4ed';g.lineWidth=.65;g.beginPath();g.moveTo(x-length,y);g.lineTo(x,y);g.stroke();
      }
    }
    // The bright limb marks the meteor shower. The visual scale is enlarged.
    for(let i=0;i<8;i++){
      const t=rng()+sys.day*7,phase=t-Math.floor(t);
      const y=(rng()-.5)*1.9*r,x=-Math.sqrt(r*r-y*y)-(1-phase)*r*.64;
      g.globalAlpha=intensity*Math.sin(phase*Math.PI);
      const grad=g.createLinearGradient(x-r*.32,y,x,y);
      grad.addColorStop(0,'#f8be7300');grad.addColorStop(1,'#fff7d6');
      g.fillStyle=grad;g.fillRect(x-r*.32,y,r*.32,1.7);
    }
    g.restore();
  }
  // Keep the visible part of an orbit smooth even when a planet fills
  // the screen. The chord error bound also lets us reject distant arcs.
  function scalePath(entry,axes,cam,project,kmPerPixel,cx,cy,w,h){
    const {b,unit,origin}=entry,a=b.a*unit/kmPerPixel;
    if(a<2)return;
    const [ox,oy]=project(origin),u=cam(axes[0]),v=cam(axes[1]);
    const minor=a*Math.sqrt(1-b.e*b.e);
    const pos=t=>{
      const x=a*(Math.cos(t)-b.e),y=minor*Math.sin(t);
      return [cx+ox+u[0]*x+v[0]*y,cy-oy-u[1]*x-v[1]*y];
    };
    function arc(t,step,p,q){
      const err=a*step*step/8,pad=err+2;
      if(Math.max(p[0],q[0]) < -pad || Math.min(p[0],q[0])>w+pad ||
         Math.max(p[1],q[1]) < -pad || Math.min(p[1],q[1])>h+pad)return;
      if(err<.25){g.moveTo(...p);g.lineTo(...q);return;}
      const half=step/2,mid=pos(t+half);
      arc(t,half,p,mid);arc(t+half,half,mid,q);
    }
    g.beginPath();
    arc(0,TAU,pos(0),pos(TAU));
    g.stroke();
  }

  // Names are clickable even when the body itself occupies a fraction of
  // a pixel. Fan the inner names out to either side in projected y order.
  function scaleLabels(marks,selected,cx,cy,top,w,h,key,ink){
    const margin=12,bottom=h-62;
    g.save();
    g.font='500 12px "Segoe UI", sans-serif';g.textBaseline='middle';
    const names=[];
    for(const p of marks){
      const {b,x,y,span}=p;
      if(x<0||x>w||y<top-10||y>bottom+10)continue;
      const text=b.name.split(' · ').at(-1),width=g.measureText(text).width;
      // Keep the fast inner bodies in fixed slots while they are clustered.
      // Sorting them at every conjunction makes the names trade places.
      const cluster=Math.hypot(x-cx,y-cy)<18&&span<3;
      let side=x>=cx-1?1:-1,ty=y;
      if(cluster){
        if(b.id===1||b.reserve){side=-1;ty=cy+(b.reserve?11:-11);}
        if(b.id===0||b.id===2){side=1;ty=cy+(b.id===0?-11:11);}
      }
      if(cx-Math.abs(x-cx)<width+span+40)side=-side;
      const target=x+side*(span+26);
      const anchor=Math.max(margin,Math.min(w-margin-width,target-(side<0?width:0)));
      const near=Math.abs(x-cx)<90&&span<8;
      const inset=Math.min(140,cx*.45,cx-width-margin);
      const left=near?cx+(side>0?inset:-inset-width):anchor;
      const color=b===selected?'#95f6d9':b.reserve?b.color:!b.id?'#ffda92':'#c6d9ea';
      names.push({...p,side,text,color,left,right:left+width,ty});
    }
    names.sort((a,b)=>a.ty-b.ty);
    for(const side of [-1,1]){
      const column=names.filter(p=>p.side===side);
      const spacing=Math.min(22,(bottom-top)/Math.max(1,column.length-1));
      // Merge overlapping runs until every label fits the column.
      const runs=[];
      for(const [i,p] of column.entries()){
        let sum=p.ty-i*spacing,count=1;
        while(runs.length&&runs.at(-1).mean>sum/count){
          const prev=runs.pop();sum+=prev.sum;count+=prev.count;
        }
        runs.push({sum,count,mean:sum/count});
      }
      let i=0;
      for(const {mean,count} of runs){
        const first=Math.max(top,Math.min(mean,bottom-(column.length-1)*spacing));
        for(let j=0;j<count;j++,i++)column[i].ty=first+i*spacing;
      }
    }
    for(const p of names){
      const {b,x,y,side,left,right,ty,color,span}=p;
      const end=side>0?left-6:right+6,elbow=end-side*10;
      const angle=Math.atan2(ty-y,elbow-x),gap=span+3;
      if(gap>Math.hypot(ty-y,elbow-x))continue;
      g.strokeStyle=color;g.globalAlpha=b===selected?.95:.58;g.lineWidth=1;
      g.beginPath();
      g.moveTo(x+gap*Math.cos(angle),y+gap*Math.sin(angle));
      g.lineTo(elbow,ty);g.lineTo(end,ty);g.stroke();
      if(span<3){
        g.strokeStyle=b===selected?color:b.color;
        g.globalAlpha=1;
        g.beginPath();g.moveTo(x-2.5,y);g.lineTo(x+2.5,y);
        g.moveTo(x,y-2.5);g.lineTo(x,y+2.5);g.stroke();
      }
      g.globalAlpha=1;
    }
    for(const {b,text,left,right,ty,color} of names){
      captions.push({b,left:left-4,right:right+4,top:ty-10,bottom:ty+10});
      g.lineWidth=4;g.strokeStyle='#091320ed';g.strokeText(text,left,ty);
      g.fillStyle=color;g.fillText(text,left,ty);
      if(key){
        const material=Elements.material(b)||b.reserve;
        const f=(Elements.recipes[material][1][key]||0)/Elements.peak[key];
        g.fillStyle=ink;g.fillRect(left,ty+9,(right-left)*Math.sqrt(f),1.5);
      }
    }
    g.restore();
  }
  function scaleMap(sys,ui,cam,w,h,inspected){
    const top=w<=760?108:70,cx=w/2,cy=(h+top-58)/2;
    const fit=Math.max(1,Math.min(w*.455,(h-top-58)/2));
    const local=ui.view==='l5';
    const {entries,kmPerPixel,project,reserve}=Orbits.systemProjection(sys,local?'l5':ui.selected,ui.zoom,fit,cam,ui.scope);
    const px=km=>km/kmPerPixel,selected=sys.bodies[ui.selected];
    inspected.kmPerPixel=kmPerPixel;
    const key=ui.chemistry||local?ui.highlight:'',ink=Elements.colors[key];
    const [sx,sy]=entries[0].xyz;
    // Loose inventories have no individual radii. Indicate their radial
    // ranges on the reference plane without drawing oversized particles.
    if(ui.paths&&!local&&ui.zoom<200){
      const tilt=Math.abs(Math.sin(ui.pitch*deg));
      const ranges=[...Orbits.beltRanges,[Orbits.rebuild.inner,Orbits.rebuild.outer]];
      for(const [i,[lo,hi]] of ranges.entries()){
        if(!sys.reserves[['asteroids','kuiper','debris'][i]])continue;
        g.fillStyle=['#f6c7801c','#91c1ff12','#b3e0ff1a'][i];
        g.beginPath();
        for(const a of [lo,hi]){
          const r=px(a*Orbits.AU);
          g.moveTo(cx+sx+r,cy-sy);
          g.ellipse(cx+sx,cy-sy,r,r*tilt,0,0,TAU);
        }
        g.fill('evenodd');
      }
    }
    for(const entry of entries){
      const {b,st}=entry,active=b===selected;
      if(local&&!b.reserve)continue;
      if(!b.id||(b.family==='irregular'&&!active))continue;
      const path=axes=>scalePath(entry,axes,cam,project,kmPerPixel,cx,cy,w,h);
      g.lineWidth=1;
      if(ui.history&&(active||(!selected.id&&b.id===1))){
        g.strokeStyle='#91dec829';
        for(let j=1;j<=18;j++)path(Orbits.axesAt(b,sys,sys.day-Orbits.apsidalYears(b)*365.25*j/36));
      }
      if(ui.paths){
        g.strokeStyle=b.reserve?b.color+'80':active?'#92e3d8a6':b.parent?'#90b9e34a':'#9fc5e657';
        path(st.axes);
      }
    }
    const visible=[];
    for(const entry of entries){
      const {b,xyz:[u,v,z],r}=entry,x=cx+u,y=cy-v;
      if(local&&!b.reserve)continue;
      const span=Orbits.rings[b.id]?px(Orbits.rings[b.id].outer):r;
      if(x+span<0||x-span>w||y+span<0||y-span>h)continue;
      visible.push({...entry,x,y,z,span});
    }
    visible.sort((a,b)=>a.z-b.z);
    for(const {b,st,x,y,r,span,pos} of visible){
      if(r<=0)continue;
      if(span<1){
        g.fillStyle=b.color;
        g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
        continue;
      }
      st.spinFrame??=Orbits.spinAxes(b,sys);
      if(!b.id)st.spots=Orbits.sunspots(sys.day).patches;
      const ring=near=>ringBands(b,st,x,y,cam,px,near,null,true);
      if(span>r)ring(false);
      sphere(g,b,st,x,y,r,cam,cam(unit(pos.map(v=>-v))),false,true);
      if(span>r)ring(true);
    }
    // Do not let a cloud of unresolved moons intercept clicks on its host.
    hit=visible.filter(p=>!p.b.parent||p.b===selected||p.r>=1||(
      p.b.family!=='irregular'&&px(p.b.a)>20));
    if(ui.labels){
      const split=reserve&&px(reserve.separation)>28;
      const marks=hit.filter(p=>p.b.reserve?split:p.b.family!=='irregular'||p.b===selected);
      if(reserve&&!split){
        const [u,v]=project(reserve.center.map(a=>a*Orbits.AU));
        marks.push({x:cx+u,y:cy-v,span:0,b:{name:'L5 reserve',reserve:'l5',color:'#ffda92'}});
      }
      if(local){
        g.strokeStyle='#e1efd0';g.beginPath();
        const [dx,dy]=project(reserve.center.map(v=>v*Orbits.AU));
        const x=cx+dx,y=cy-dy;
        g.moveTo(x-5,y);g.lineTo(x+5,y);g.moveTo(x,y-5);g.lineTo(x,y+5);g.stroke();
      }
      scaleLabels(marks,selected,cx,cy,top,w,h,key,ink);
    }
    return inspected;
  }

  let hit=[],captions=[],coast;
  const localField=()=>maps[0]?.field;
  const showerNight=sys=>Horizon.showerNight(sys,localField());
  const doubleEvening=(sys,weather)=>Horizon.doubleEvening(sys,localField(),weather);
  function render(sys,ui,moving=false) {
    captions=[];
    const w=sky.clientWidth,h=sky.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(!w||!h) return;
    if(sky.width!==Math.round(w*dpr)||sky.height!==Math.round(h*dpr)){
      sky.width=Math.round(w*dpr);sky.height=Math.round(h*dpr);
    }
    g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    g.textAlign='left';g.textBaseline='alphabetic';
    let cam=camera(ui.yaw,ui.pitch);
    const host=Number(ui.view)||0,inner=ui.view==='inner';
    const home=ui.view==='orbit',lunar=host===2;
    const bodies=sys.bodies, center=bodies[host], selected=bodies[ui.selected];
    const nested=host>4;
    if(ui.view==='lightbox')return skyField(sys,ui,cam,w,h,ui.observer);
    if(ui.view==='shore'){
      hit=[];
      coast??=createCoast();
      const st=Horizon.sample(sys);
      st.conditions=Horizon.conditions(localField(),st.weather,st.obs.solarHour);
      st.tide=Horizon.tideTable(sys);
      return coast.paint(g,sys,ui,w,h,st,stars,fieldAt,sphere,moving);
    }
    const close=ui.view==='globe';
    const face=lunar&&ui.lunar==='face',trueScale=lunar&&ui.lunar==='scale';
    const pair=lunar||close||home?Orbits.lunarPair(sys):null;
    withClouds=ui.clouds;
    weather=Weather.sample(sys);
    if(face){
      cam=lookingFrom(Orbits.axesAt(center,sys,sys.day,false)[2],pair.delta.map(x=>-x));
    }else if(close&&ui.ground){
      // Apply the body's rotation to the camera too. The geography stays
      // under the observer, while the star and sky continue to move.
      const axes=Orbits.spinAxes(selected,sys);
      const local=camera(ui.yaw-Orbits.rotation(selected,sys),ui.pitch);
      cam=p=>local([dot(p,axes[0]),dot(p,axes[1]),dot(p,axes[2])]);
    }
    skyField(sys,ui,cam,w,h,close?2:nested ? center.parent : host);
    const encounter=Orbits.shower(sys);
    function surface(b){
      const st=state(b,sys);
      st.spinFrame=Orbits.spinAxes(b,sys);
      if(!b.id)st.spots=Orbits.sunspots(sys.day).patches;
      return st;
    }
    const inspected=surface(selected);
    inspected.encounter=encounter;
    inspected.weather=weather;
    preview.clearRect(0,0,268,268);
    let previewCam=camera(0,12);
    if(selected.moon){
      // Look parallel to the plane of the orbit so the tilt is visible.
      const pole=Orbits.axesAt(selected,sys,sys.day,false)[2],front=cross(pole,inspected.spinFrame[2]);
      if(Math.hypot(...front)>1e-6)previewCam=lookingFrom(pole,front);
    }
    sphere(preview,selected,inspected,134,134,100,previewCam,unit([-.6,.35,.74]),true);
    if(ui.view==='scale'||ui.view==='l5')return scaleMap(sys,ui,cam,w,h,inspected);
    if(close||face){
      hit=[];
      const top=w<=(face?525:365)?122:100,bottom=61;
      const radius=Math.min(.44*w,.48*(h-top-bottom),334)*ui.zoom;
      const light=(face?ui.moonLight:ui.daylight) ? unit([-.34,.23,1]) :
        cam(unit((face?pair.moon:pair.planet).map(x=>-x)));
      sphere(g,selected,inspected,w/2,(h+top-bottom)/2,radius,cam,light);
      return inspected;
    }
    const orbiters=bodies.filter(b=>b.id && b.parent===host && (!home||b.id<=2)&&(!inner||b.id<=2||b.region==='asteroids') &&
      (ui.swarm ? b.family==='irregular' : b.family!=='irregular'));
    const key=ui.chemistry ? ui.highlight : '';
    const ink=Elements.colors[key];
    const fraction=t=>key ? (Elements.recipes[t][1][key]||0)/Elements.peak[key] : 0;
    const paired=nested||trueScale ? orbiters[0] : null;
    const mu=paired ? paired.mass/(paired.mass+center.mass) : 0;
    const radius=Math.max(host ? 0 : home ? 1.42 : inner ? 4 : 48,...orbiters.map(b=>b.a*(1+b.e)));
    const compress=x=>ui.linear||nested||home||lunar ? x : Math.log1p(x*(host ? 8e-6 : 2));
    const maxR=compress(radius);
    // Fit complete projected ellipses, including high inclinations and eccentric extrema.
    // Sampling their paths, rather than current positions, keeps the camera still in time.
    let extentY=ui.swarm ? 1 : host ? .15 : Math.abs(Math.sin(ui.pitch*deg))+.06;
    const paths=[];
    function addPath(b,day,factor=1,history=false,owner=b){
      const axes=Orbits.axesAt(b,sys,day), points=[];
      for(let j=0;j<144;j++){
        const p=point(b,axes,TAU*j/144);
        const r=Math.hypot(...p), ratio=compress(r)/(maxR*r);
        const [x,y]=cam(p);
        points.push([x*ratio*factor,y*ratio*factor]);
        if(!history)extentY=Math.max(extentY,Math.abs(y*ratio*factor));
      }
      paths.push({b:owner,points,history});
    }
    const target=selected===center ? orbiters[0] : selected;
    for(const b of orbiters){
      if(ui.swarm&&b!==target)continue;
      if(ui.history&&b===target){
        const cycle=Orbits.apsidalYears(b)*365.25;
        for(let j=18;j>0;j--)addPath(b,sys.day-cycle*j/36,1-mu,true);
      }
      addPath(b,sys.day,1-mu);
      if(paired)addPath(b,sys.day,-mu,false,center);
    }
    const topOffset=(host||home)&&w<760 ? 40 : 0;
    const scale=ui.zoom*Math.min(w*.455,(h-136-topOffset)*.5/Math.max(.22,extentY));
    const cx=w*.5,cy=h*.5+5+topOffset/2, size=Math.max(.53,Math.min(1.33,scale/385));
    function screen(p){
      const r=Math.hypot(...p), m=r ? scale*compress(r)/(r*maxR) : 0;
      const v=cam(p);
      return [cx+m*v[0],cy-m*v[1],v[2]];
    }
    for(const {b,points,history} of paths){
      if(!ui.paths&&!history)continue;
      const active=b.id===ui.selected;
      g.beginPath();
      for(const [x,y] of points) g.lineTo(cx+x*scale,cy-y*scale);
      g.closePath();
      g.strokeStyle=history ? '#91dec829' : active ? '#92e3d88c' : b.id>=5 && !host ? '#93b9ed31' : '#9fc5e651';
      g.lineWidth=active ? 1.4 : 1;g.stroke();
    }
    const lunarRadius=Math.max(29,Math.min(102,scale*.29));
    if(lunar&&!trueScale){
      localStream(sys,encounter.stream,encounter.ascending,cam,w,h,cx,cy,lunarRadius,false);
      localStream(sys,encounter.stream.descending,encounter.descending,cam,w,h,cx,cy,lunarRadius,true);
    }
    let reserveMarker;
    if(!host){
      const day=Orbits.dustDay(sys);
      if(!home)for (const d of dust){
        if(inner&&d.outer) continue;
        const angle=d.phase+d.n*day,p=Math.cos(angle),q=Math.sin(angle);
        const [u,v]=d.axes, factor=scale*compress(d.a)/maxR;
        const x=u[0]*p+v[0]*q,y=u[1]*p+v[1]*q,z=u[2]*p+v[2]*q;
        const proj=cam([x,y,z]);
        const f=fraction(d.type);
        g.fillStyle=key ? ink : d.outer ? '#a7c4f8' : '#e9cb9c';
        g.globalAlpha=key ? .05+.95*Math.sqrt(f) : Math.min(.8,.17+d.size*.34);
        const s=d.size*Math.min(1.6,size*1.35)*(1+2*Math.sqrt(f));
        g.fillRect(cx+proj[0]*factor,cy-proj[1]*factor,s,s);
      }
      g.globalAlpha=1;
      if(sys.reserves.debris>0){
        g.save();
        if(home&&ui.paths){
          for(const stream of Orbits.streams){
            const active=encounter.intensity>0&&encounter.stream===stream;
            g.strokeStyle=active?'#f5db93a8':'#9edcf840';g.lineWidth=active?1.6:1;
            for(const branch of [stream,stream.descending]){
              g.beginPath();
              for(let j=0;j<=160;j++){
                const [x,y]=screen(point(branch,branch.axes,j*TAU/160));
                g.lineTo(x,y);
              }
              g.stroke();
            }
          }
        }
        const f=fraction('debris');
        for(const d of debris){
          const [x,y]=screen(Orbits.grainPosition(d,day));
          const active=encounter.intensity>0&&d.stream===encounter.stream;
          g.globalAlpha=(home ? .85 : inner ? .52 : .28)*(key ? .13+.87*Math.sqrt(f) : d.chunk ? .94 : d.stream ? .75 : .53);
          g.fillStyle=ink||(d.chunk?'#eac29b':active?'#ffdc8a':d.stream?'#ade3f9':'#95b6d4');
          const width=d.size*(home ? 1.28 : inner ? .92 : .64);
          g.fillRect(x,y,width,width);
        }
        g.restore();
      }
      if(sys.reserves.l5>0){
        const pair=Orbits.l5Pair(sys),[x,y]=screen(pair.center),p=screen(state(bodies[2],sys).pos);
        const spacing=home?38:inner?25:17;
        reserveMarker={x,y,r:spacing*.67+4,b:{reserve:'l5'}};
        g.save();
        if(home&&ui.paths){
          g.strokeStyle='#eec58491';g.setLineDash([5,5]);g.lineWidth=1;
          g.beginPath();g.moveTo(cx,cy);g.lineTo(x,y);g.lineTo(p[0],p[1]);g.closePath();g.stroke();
        }
        // This diagram exaggerates the binary spacing as well as the bodies.
        const [u,v]=pair.axes.map(cam);
        if(ui.paths){
          g.save();g.translate(x,y);g.transform(u[0],-u[1],v[0],-v[1],0,0);
          g.setLineDash([]);g.lineWidth=1;
          for(const b of pair.parts){
            g.strokeStyle=b.color+'70';g.beginPath();
            g.arc(0,0,spacing*b.a/pair.separation,0,TAU);g.stroke();
          }
          g.restore();
        }
        const parts=pair.parts.map(b=>{
          const [a,d,z]=cam(b.pos.map((q,i)=>(q-pair.center[i])*Orbits.AU*spacing/pair.separation));
          return {b,a,d,z};
        });
        for(const {b,a,d} of parts.sort((a,b)=>a.z-b.z)){
          const st={spinFrame:pair.axes,rotation:pair.phase};
          sphere(g,b,st,x+a,y-d,(home?7:inner?5:4)*b.radius/pair.parts[1].radius,cam,cam(unit(b.pos.map(t=>-t))));
        }
        if(fraction('l5')){
          g.strokeStyle=ink;g.setLineDash([]);g.beginPath();
          g.arc(x,y,reserveMarker.r+4,0,TAU);g.stroke();
        }
        g.restore();
      }
    }
    const source=host ? state(nested ? bodies[center.parent] : center,sys) : null;
    const pairPos=paired ? state(paired,sys).pos : null;
    const draw=[center,...orbiters].map(b=>{
      const st=b===selected?inspected:surface(b);
      const [x,y,z]=paired ? screen(pairPos.map(v=>v*(b===center ? -mu : 1-mu))) :
        b===center ? [cx,cy,0] : screen(st.pos);
      const r=trueScale ? scale*Orbits.radiusKm(b)/maxR :
        lunar ? (b===center?lunarRadius:lunarRadius*.273) : b.family==='irregular' ? (b===selected?4:1.9) :
        home&&b.moon ? Math.max(12,19*size) :
        (b===center && host ? (ui.swarm?15:nested?36:Math.min(36,scale*compress(Orbits.radiusKm(b))/maxR/size)) : b.size)*size;
      const position=lunar?(b===center?pair.planet:pair.moon):host?source.pos:st.pos;
      const light=cam(unit(position.map(x=>-x)));
      return {b,st,x,y,z,r,light};
    }).sort((a,b)=>a.z-b.z);
    if(home){
      const b=bodies[bodies[2].moon],planet=draw.find(v=>v.b.id===2);
      const st=surface(b),[u,v,z]=cam(st.pos);
      const factor=(planet.r+17)/b.a;
      draw.push({b,st,x:planet.x+u*factor,y:planet.y-v*factor,z:planet.z+z/Orbits.AU,
        r:planet.r*.273,light:cam(unit(pair.moon.map(x=>-x)))});
      draw.sort((a,b)=>a.z-b.z);
    }
    hit=reserveMarker?[...draw,reserveMarker]:draw;
    if(paired){
      g.strokeStyle='#f0e2bd';g.lineWidth=1;g.beginPath();
      g.moveTo(cx-4,cy);g.lineTo(cx+4,cy);g.moveTo(cx,cy-4);g.lineTo(cx,cy+4);g.stroke();
    }
    for(const {b,st,x,y,r,light} of draw){
      if(b.moon&&encounter.intensity&& !lunar){
        g.save();g.strokeStyle='#fbd686';g.globalAlpha=encounter.intensity;
        g.lineWidth=1.6;g.setLineDash([3,4]);g.beginPath();g.arc(x,y,r+10,0,TAU);g.stroke();g.restore();
      }
      const f=fraction(Elements.material(b));
      if(f){
        g.strokeStyle=ink;g.lineWidth=1.7;g.beginPath();
        g.arc(x,y,r+3+Math.sqrt(f)*(ui.swarm ? 9 : 23),0,TAU);g.stroke();
      }
      if(b.family==='irregular'){
        g.fillStyle=b.inc>90?'#e8ac87':'#9acddd';
        g.beginPath();g.arc(x,y,r,0,TAU);g.fill();
      }else{
        if(b.kind==='gas'){
          const project=host&&!ui.swarm ? a=>scale*compress(a)/maxR : a=>r*a/Orbits.radiusKm(b);
          const tint=fraction('rings')>.01 ? ink : null;
          ringBands(b,st,x,y,cam,project,false,tint);
          sphere(g,b,st,x,y,r,cam,light);
          ringBands(b,st,x,y,cam,project,true,tint);
        }else sphere(g,b,st,x,y,r,cam,light);
      }
      if (b.id===ui.selected){
        g.beginPath();g.arc(x,y,r+5,0,TAU);g.strokeStyle='#96f4df';g.lineWidth=1.35;g.stroke();
      }
    }
    if (ui.labels) {
      const major=draw.filter(p=>p.b.family!=='irregular'||p.b===selected);
      const taken=major.map(({x,y,r})=>[x-r-7,y-r-7,x+r+7,y+r+7]);
      const occupied=rect=>taken.some(r=>rect[0]<r[2]&&rect[2]>r[0]&&rect[1]<r[3]&&rect[3]>r[1]);
      function label(x,y,r,text,ink,font='12px "Segoe UI", sans-serif') {
        g.font=font;g.textAlign='center';g.textBaseline='middle';
        const s=g.measureText(text).width/2+3;
        const candidates=[[0,r+15],[0,-r-15],[s+r+9,0],[-s-r-9,0],[s+r,15],[-s-r,15]];
        for(const [dx,dy] of candidates){
          const a=x+dx,b=y+dy,rect=[a-s,b-9,a+s,b+9];
          if(rect[0]<3||rect[1]<0||rect[2]>w-3||rect[3]>h-48||rect[1]<62+topOffset||occupied(rect))continue;
          taken.push(rect);
          g.lineWidth=3;g.strokeStyle='#091320dc';g.strokeText(text,a,b);
          g.fillStyle=ink;g.fillText(text,a,b);break;
        }
      }
      const priority=b=>b===selected ? -2 : b===center ? -1 : b.id;
      if(reserveMarker)label(reserveMarker.x,reserveMarker.y,reserveMarker.r,home?'L5 reserve · −60°':'L5 reserve','#ffda92');
      for(const {b,x,y,r} of major.sort((a,b)=>priority(a.b)-priority(b.b))){
        label(x,y,r,b.name.split(' · ').at(-1),
          b===selected ? '#9ef8e1' : b===center ? '#ffdfa8' : '#c1d4e9');
      }
      if(home){
        const [x,y]=screen([-1.12,.42,0]);
        label(x,y,3,'METEOR BELT','#b2cfe2','11px Consolas, monospace');
        for(const stream of Orbits.streams){
          const [x,y]=screen(stream.axes[0]);
          if(draw.some(p=>Math.hypot(x-p.x,y-p.y)<p.r+6))continue;
          g.strokeStyle='#ffdb92';g.lineWidth=1;g.strokeRect(x-2,y-2,4,4);
          label(x,y,3,stream.name,'#f0c988','11px Consolas, monospace');
        }
      }
      if(!host&&!home) for(const [a,title,theta] of [[2.8,'ASTEROID BELT',.96],[38,'KUIPER BELT',3.87]]){
        if(inner && a>4) continue;
        const p=theta-ui.yaw*deg,[x,y]=screen([a*Math.cos(p),a*Math.sin(p),0]);
        label(x,y,2,title,'#a4b5c7','11px Consolas, monospace');
      }
    }
    return inspected;
  }
  function pick(x,y){
    const label=captions.find(p=>x>=p.left&&x<=p.right&&y>=p.top&&y<=p.bottom);
    if(label)return label.b;
    return hit.filter(p=>Math.hypot(p.x-x,p.y-y)<Math.max(13,p.r+6))
      .sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0]?.b;
  }
  return {render,pick,stars,overview,overviewPick,fieldAt,matches,binaryDiagram,showerNight,doubleEvening,nearest:()=>nearestId};
}
