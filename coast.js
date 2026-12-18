// A continuous, fixed coastal panorama in local azimuth and altitude.
// Red = illuminated rock/foliage, green = atmospheric distance, blue = snow.
// The palette is applied at draw time so ridges and trees darken at dusk.
function createShore(noise){
  const w=8192,h=1200,horizon=560,ppd=16;
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const c=canvas.getContext('2d',{willReadFrequently:true}),random=Orbits.random(19863);
  const image=c.createImageData(w,h),pixels=image.data;
  const {smooth}=Horizon;
  // The measured skyline is sampled separately at the camera resolution.
  // Taper the invented shore into the measured sector across the strait.
  const forest=new Float32Array(w),ground=new Float32Array(w);
  for(let x=0;x<w;x++){
    const a=(x/w-.5)*360,n=Math.abs(a);
    const hills=smooth((78-n)/39),near=smooth((57-n)/27);
    const measured=Math.max(smooth((n-102)/10),smooth((a-50)/8)*smooth((103-a)/7));
    const r=noise(x*.125,142),crag=noise(x*.5,837);
    const ridge=Math.abs(noise(x*.5,263)-.54)+.48*Math.abs(crag-.45);
    const far=(1-measured)*ppd*(.16+(.46+2*hills)*(.38+r*1.24-1.65*ridge+.76*(noise(x*2,735)-.45)));
    const mid=(1-measured)*ppd*(.04+(.27+2.8*hills)*(.14+noise(x*.75,282)+.36*noise(x*2,101)));
    const low=(1-measured)*ppd*((2+2.2*noise(x*.5,9))*hills+.4*(noise(x*.5,91)-.43));
    const wood=ppd*(-.3+near*(2+noise(x*.125,860)*4.2));
    forest[x]=wood;
    const bank=-20-4*noise(x*.125,602)+near*9+5*smooth((65-n)/30)+
      5*smooth((noise(x*.25,926)-.5)*3)+4*noise(x,43);
    const beach=ppd*(bank+(-7.8+1.3*noise(x*.25,54)-bank)*smooth((n-113)/42));
    ground[x]=beach;
    const foot=Math.max(0,Math.floor(horizon-Math.max(far,mid,low,wood,beach)));
    for(let y=foot;y<h;y++){
      const alt=horizon-y,index=(y*w+x)*4;
      let shade=0,dist=0,snow=0;
      if(alt>0&&alt<=far){
        const stone=noise(x*1.5+y*1.32,y*.73);
        const fissure=noise(x*3-y*1.78,y*1.32);
        shade=12+43*stone+39*fissure;
        dist=165+40*(1-alt/far);
      }
      if(measured<1&&alt<=mid&&alt>-.25){
        shade=25+27*noise(x*.5-y*.42,y);
        dist=110+38*(1-alt/mid);snow=0;
      }
      if(measured<1&&alt<=low&&alt>=-1.4){
        shade=14+28*noise(x*.5,y*.4);
        dist=55+32*(1-alt/Math.max(1,low));snow=0;
      }
      if(alt<=wood&&near>0&&alt>=-near*480*(.53+noise(x*.7,124)+.31*noise(x*3,422))){
        shade=14+30*noise(x*.5,y);dist=19;snow=0;
      }
      if(alt<=beach){
        const k=noise(x*.5+y*.09,y*.9),m=noise(x*1.5,y*5);
        shade=12+Math.max(0,114*k+74*m+29*random()-51);
        dist=near>.55?5:10;snow=0;
      }
      if(!dist)continue;
      pixels[index]=shade;pixels[index+1]=dist;pixels[index+2]=snow;pixels[index+3]=255;
    }
  }
  c.putImageData(image,0,0);
  // Irregular stepped boughs and drooping sprays over a tapered trunk.
  function fir(x,base,height,tone,depth){
    const lean=(random()-.5)*height*.15;
    c.fillStyle='rgb('+tone+','+depth+',0)';
    c.beginPath();c.moveTo(x-height*.009,base);c.lineTo(x+lean,base-height);
    c.lineTo(x+height*.009,base);c.fill();
    const width=height*(.19+.13*random()),count=Math.ceil(8+height*.14);
    const skirt=.64+.32*random();
    for(let i=0;i<count;i++){
      const t=(i+random())/count*skirt,cy=base-height*(1-t),cx=x+lean*(1-t);
      const reach=width*Math.pow(t,.78)*(.36+.86*random())+.4;
      const fall=reach*(.08+random()*.42),dx=i%2?reach:-reach;
      c.beginPath();c.moveTo(cx,cy-height*.021);
      for(let j=1;j<=7;j++)c.lineTo(cx+dx*j/7,cy+fall*j/7-random()*.022*height);
      for(let j=7;j>=1;j--){
        c.lineTo(cx+dx*(j-.22)/7,cy+fall*j/7+random()*.045*height);
        c.lineTo(cx+dx*(j-.84)/7,cy+fall*j/7+random()*.013*height);
      }
      c.lineTo(cx,cy+.023*height);c.fill();
    }
  }
  for(let layer=0;layer<3;layer++){
    for(let x=2700;x<5500;x+=1+layer*3+random()*7){
      const a=Math.abs(x/w-.5)*360,f=smooth((53-a)/11);
      if(!f)continue;
      const height=(23+24*layer+random()**3*(41+layer*36))*f;
      fir(x,horizon-forest[x|0]+(8+layer*14)*f,height,13+random()*28,45-layer*16);
    }
  }
  for(const [az,height] of [[-42,242],[-39,356],[-36,285],[-25,232],[-20,193],[-15,384],
    [-11,302],[-3,166],[1,233],[14,164],[17,356],[20,419],[25,265],[28,372],[39,198],[42,257]]){
    const x=Math.round(w*(.5+az/360));
    fir(x,horizon-forest[x]+78,height,16+random()*23,4);
  }
  // Thin beach grasses on the rocky lip.
  for(let i=0;i<7*w;i++){
    const x=i%w;
    if(noise(x*.25,750)<.39)continue;
    const y=horizon-ground[x]+random()*(i<w?16:155);
    const length=2+random()**3*(43-26*smooth((Math.abs(x/w-.5)*360-112)/40));
    c.strokeStyle='rgb('+(39+Math.floor(122*random()))+',3,0)';
    c.beginPath();c.moveTo(x,y);
    c.quadraticCurveTo(x+2,y-length*.8,x+length*(random()*.64-.53),y-length);
    c.stroke();
  }
  return {w,h,horizon,ppd,ground,data:c.getImageData(0,0,w,h).data};
}

// A sloping rock shelf beyond the grass. Trace a radial section once per
// azimuth and keep the first visible rock on each downward line of sight.
// Each sample packs height above mean water in centimetres and face shade.
function createForeshore(shore,noise){
  const columns=new Array(shore.w),eye=Horizon.site.height,ppd=44;
  const {smooth,clamp}=Horizon;
  function column(i){
    const az=(i/shore.w-.5)*Orbits.TAU,dx=Math.sin(az),dy=Math.cos(az);
    const lip=-shore.ground[i]/shore.ppd,first=.56/Math.tan(lip*Orbits.deg);
    const row=new Uint16Array(Math.ceil(lip*ppd)+1);
    // The upper bank is steep, flattening out onto a broader tidal shelf.
    // A few resistant outcrops persist between coves at high water.
    const exponent=.57+.12*(noise(90*dx,90*dy)-.49);
    const spur=smooth((noise(260*dx,260*dy)-.53)*8);
    let top=row.length,last=1.27;
    for(let r=first;r<first*24;r+=.023+r*.003){
      const x=r*dx,y=r*dy,u=2.7*x+1.4*y,v=3*y-x;
      const q=noise(u*4,v*2),rock=noise(u*14+6*q,v*7),grain=noise(u*48,v*26);
      const ledge=smooth((q+.49*rock-.66)*4);
      const crack=Math.abs(noise(u*24,v*6)-.46);
      const offset=(.09+.23*spur)*(ledge-.54)+.33*(rock-.5)+.17*(grain-.5)-.055*smooth(1-15*crack);
      const z=eye-.56*(r/first)**exponent+smooth((r-first)*.9)*offset;
      const at=Math.max(0,Math.round(Math.atan2(eye-z,r)/Orbits.deg*ppd));
      if(at<top){
        const shade=1+Math.floor(126*clamp(.4+6*(last-z)+1.9*(grain-.5)+.71*(rock-.5)-.17*ledge));
        for(let j=at;j<top;j++){
          const height=z+(last-z)*(j-at)/(top-at);
          if(height>-3.2)row[j]=(Math.round(320+100*height)<<7)|shade;
        }
        top=at;
      }
      last=z;
    }
    return row;
  }
  return (i,alt)=>{
    // Build the shelf all the way around the point. The land mask covers
    // inland sections, including inlets between the trees and the bank.
    if(alt>-.9||alt<shore.ground[i]/shore.ppd-.05)return 0;
    const row=columns[i]??=column(i);
    return row[Math.round(-alt*ppd)]||0;
  };
}

// CPU sky renderer. A cached ray per pixel keeps the local landscape still
// while the planet turns. Uses only the same 2D canvas as the orrery.
function createCoast(){
  const {TAU,deg,random}=Orbits;
  const {clamp,smooth,dot,unit,cross}=Horizon;
  const rng=random(22494);
  // Seamless fractal noise. Construct the octaves once, then advect two
  // different scales through the sky at the annual weather phase.
  const field=new Float32Array(1024*1024);
  for(let cell=128,gain=.38;cell>=1;cell>>=1,gain*=.63){
    const size=1024/cell,grid=Float32Array.from({length:size*size},rng);
    for(let y=0,k=0;y<1024;y++){
      const row=Math.floor(y/cell),v=smooth(y/cell-row);
      const a=row*size,b=((row+1)%size)*size;
      for(let x=0;x<1024;x++,k++){
        const l=Math.floor(x/cell),r=(l+1)%size,u=smooth(x/cell-l);
        field[k]+=gain*((grid[a+l]*(1-u)+grid[a+r]*u)*(1-v)+(grid[b+l]*(1-u)+grid[b+r]*u)*v);
      }
    }
  }
  function noise(x,y){
    const a=Math.floor(x),b=Math.floor(y),s=x-a,t=y-b;
    const l=a&1023,r=(a+1)&1023,i=(b&1023)*1024,j=(b+1&1023)*1024;
    return (field[i+l]*(1-s)+field[i+r]*s)*(1-t)+(field[j+l]*(1-s)+field[j+r]*s)*t;
  }
  const shore=createShore(noise),shelf=createForeshore(shore,noise);
  const buffer=document.createElement('canvas'),c=buffer.getContext('2d',{willReadFrequently:true});
  let rays,frame,lastCamera,lastProfile,mountains,rocks;
  function prepare(w,h,cam,profiles){
    if(buffer.width!==w||buffer.height!==h){
      buffer.width=w;buffer.height=h;
      rays=new Float32Array(w*h*5);frame=c.createImageData(w,h);
      mountains=new Uint8Array(w*h*4);
      rocks=new Uint16Array(w*h);
      lastCamera=null;
    }
    if(lastProfile===profiles[0]&&lastCamera&&lastCamera.f===cam.f&&lastCamera.forward.every((v,i)=>v===cam.forward[i]))return;
    lastCamera=cam;lastProfile=profiles[0];
    const {forward:d,right:r,up:u,f}=cam;
    for(let j=0,k=0;j<h;j++){
      const dy=(h/2-j-.5)/f;
      for(let i=0;i<w;i++,k+=5){
        const dx=(i+.5-w/2)/f,len=1/Math.sqrt(1+dx*dx+dy*dy);
        const x=(d[0]+r[0]*dx+u[0]*dy)*len,y=(d[1]+r[1]*dx+u[1]*dy)*len,z=(d[2]+r[2]*dx+u[2]*dy)*len;
        rays[k]=x;rays[k+1]=y;rays[k+2]=z;
        const a=Math.atan2(x,y),s=Math.asin(z)/deg;
        const ix=Math.floor(shore.w*(.5+a/TAU))&(shore.w-1);
        const iy=Math.floor(shore.horizon-s*shore.ppd);
        rocks[j*w+i]=shelf(ix,s);
        rays[k+3]=iy<0?-1:iy>=shore.h?-2:iy*shore.w+ix;
        rays[k+4]=rngGrain(i,j);
        // Fine angular sampling keeps the far summit and the much nearer
        // ridge distinct even when their silhouettes are just minutes apart.
        const az=Orbits.wrap(a/deg),sector=az<107?1:0,profile=profiles[sector];
        // Join the extra edge columns to the surrounding landscape. Keep
        // the measured 58–96° and 112–248° sectors at their true angles.
        const join=sector?smooth((az-45)/6)*smooth((103-az)/7):smooth((258-az)/10);
        const sample=join>0?Horizon.relief(profile,az,(s+.05)/join-.05):0,m=(j*w+i)*4;
        mountains[m]=sample;
        if(sample){
          const band=sample>>5;
          const km=Horizon.peaks[sector].km[band];
          const elevation=km*1000*(s*deg+km*(1-profile.k)/12742);
          const detail=noise(az*550+s*341,s*890)+.52*noise(az*3160-s*1420,s*2450);
          mountains[m+1]=clamp((elevation-1380)/530)*255;
          mountains[m+2]=clamp(detail-.22)*255;
          mountains[m+3]=Math.round(km);
        }
      }
    }
  }
  function rngGrain(i,j){
    let n=Math.imul(i,374761393)+Math.imul(j,668265263);
    n=Math.imul(n^(n>>>13),1274126177);
    return ((n^(n>>>16))&255)/255-.5;
  }
  function paintStars(sys,st,cam,w,h,stars,fieldAt,ui,night){
    if(!night)return;
    const {obs}=st;
    // Faint unresolved points are a fixed part of the distant background.
    // They have no catalogue IDs or simulated local mass.
    c.fillStyle='#d1e6ff';
    for(const point of distant){
      const v=obs.local(point.dir);
      if(v[2]<=0)continue;
      const p=cam.project(v);
      if(!p||p.x<0||p.y<0||p.x>=w||p.y>=h)continue;
      c.globalAlpha=night*point.strength*smooth(v[2]*6);
      c.fillRect(p.x,p.y,1,1);
    }
    const sample=fieldAt(sys,ui,sys.day);
    for(const s of stars){
      const pos=sample?sample.position(s.id):Orbits.relativePosition(s,sys);
      const v=obs.local(Orbits.sightline(pos,obs.pos));
      if(v[2]<0)continue;
      const p=cam.project(v);
      if(!p||p.x<-5||p.x>w+5||p.y<-5||p.y>h+5)continue;
      const dist=Math.hypot(...v),power=Math.min(1.3,s.light/dist);
      const shimmer=.92+.08*Math.sin(sys.day*86400*1.6+s.id*57);
      const brightness=night*shimmer*(.24+.76*smooth(v[2]/dist*5));
      const size=.47+power*.85;
      c.globalAlpha=brightness*Math.min(1,.46+power);
      c.fillStyle=s.color;
      c.beginPath();c.arc(p.x,p.y,size,0,TAU);c.fill();
      if(power>.67){
        c.globalAlpha=brightness*.12;
        c.beginPath();c.arc(p.x,p.y,size*2.5,0,TAU);c.fill();
      }
    }
    c.globalAlpha=1;
  }
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(.27,color+'55');g.addColorStop(1,color+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function objects(sys,st,cam,w,h,sphere){
    const sunAlt=st.sun.alt;
    const lights=st.reserve?.lights??[];
    for(const b of [...st.planets,...lights,st.moon]){
      if(b.apparent+b.size<0)continue;
      const p=cam.project(b.dir);
      if(!p)continue;
      const {x,y,depth}=p,r=cam.f*Math.tan(b.size*deg)/depth;
      if(x<-r-4||x>w+r+4||y<-r-4||y>h+r+4)continue;
      if(b===st.moon){
        const m=sys.bodies[b.id],a=Orbits.state(m,sys);
        a.spinFrame=Orbits.spinAxes(m,sys);
        // The visible hemisphere faces the observer. Project the world
        // spin axes and illumination into the tangent plane at the Moon.
        const up=unit(cross(cam.right,b.dir)),right=cross(b.dir,up);
        const view=v=>{const d=st.obs.local(v);return [dot(right,d),dot(up,d),-dot(b.dir,d)];};
        c.globalAlpha=.36+.64*smooth((8-sunAlt)/14);
        c.save();
        c.filter='brightness(1.9)';
        sphere(c,m,a,x,y,r,view,view(b.light));
        c.restore();
        c.globalAlpha=1;
      }else if(lights.includes(b)){
        // A point spread around each true sightline. In a wide field
        // the two images blend naturally, without moving the lights apart.
        const light=smooth((-sunAlt-.7)/7)*b.glow;
        if(light<.01)continue;
        c.save();
        c.globalCompositeOperation='lighter';
        c.globalAlpha=.36*light;
        glow(x,y,10+3*r,b.color);
        c.globalAlpha=light;
        glow(x,y,4+1.5*r,b.color);
        c.fillStyle='#fffcf1';c.beginPath();c.arc(x,y,Math.max(1,r),0,TAU);c.fill();
        c.restore();
      }else{
        const light=smooth((-sunAlt-1)/7)*Math.min(1,b.glow*2.6+.025);
        if(light<.015)continue;
        c.globalAlpha=light;
        glow(x,y,4+6*b.glow,b.color);
        c.beginPath();c.arc(x,y,Math.max(r,.46+1.15*b.glow),0,TAU);c.fillStyle='#fff5dc';c.fill();
        c.globalAlpha=1;
      }
    }
  }
  function drawNames(ctx,st,ui,w,h,reserved){
    const bounds=ctx.canvas.getBoundingClientRect();
    for(const control of ctx.canvas.parentElement.querySelectorAll('#view,#homeViews,#wide,.map-note,#camera')){
      const rect=control.getBoundingClientRect();
      if(rect.width&&rect.height)reserved.push({left:rect.left-bounds.left-4,right:rect.right-bounds.left+4,
        top:rect.top-bounds.top-4,bottom:rect.bottom-bounds.top+4});
    }
    // Use CSS pixels so that lowering the rendering resolution during
    // playback never changes the layout or suppresses a close pair.
    const cam=Horizon.camera(ui.yaw,ui.pitch,ui.zoom,w,h);
    ctx.save();
    ctx.font='500 13px "Segoe UI", sans-serif';
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineJoin='round';
    const targets=st.objects.filter(body=>body===st.sun?ui.sunLabel:ui.skyNames);
    const labels=Horizon.skyLabels(targets,cam,w,h,name=>ctx.measureText(name).width,reserved);
    ctx.beginPath();
    for(const {x,y,r,tx,ty,width} of labels){
      ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,TAU);
      const dx=Math.max(tx,Math.min(tx+width,x))-x,dy=ty-y,d=Math.hypot(dx,dy);
      if(d>r+10){
        ctx.moveTo(x+dx*r/d,y+dy*r/d);
        ctx.lineTo(x+dx*(d-6)/d,y+dy*(d-6)/d);
      }
    }
    ctx.lineWidth=2.6;ctx.strokeStyle='rgba(5,16,31,.63)';ctx.stroke();
    ctx.lineWidth=1;ctx.strokeStyle='#ffefcc';ctx.stroke();
    ctx.lineWidth=3;ctx.strokeStyle='rgba(5,16,31,.85)';ctx.fillStyle='#fff3d5';
    for(const {name,tx,ty} of labels){
      ctx.strokeText(name,tx,ty);ctx.fillText(name,tx,ty);
    }
    ctx.restore();
  }
  function meteors(st,cam,day,night){
    if(!night)return;
    for(const t of Horizon.trails(day,st.radiants)){
      const a=cam.project(t.tail),b=cam.project(t.head);
      if(!a||!b||Math.hypot(a.x-b.x,a.y-b.y)<1)continue;
      c.globalAlpha=t.light*night;
      const g=c.createLinearGradient(a.x,a.y,b.x,b.y);
      g.addColorStop(0,'#75c5ff00');g.addColorStop(.68,'#bbe5ffc2');g.addColorStop(1,'#ffffe6');
      c.strokeStyle=g;c.lineWidth=1.45;
      c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
      glow(b.x,b.y,3.6,'#fff2bc');
    }
    c.globalAlpha=1;
  }
  // The distant, unresolved background is illustrative. Keep its pole
  // fixed in the stellar frame so it rises and sets with the lightbox.
  const pole=Orbits.direction(161,31),basis=unit(cross(pole,[0,0,1])),across=cross(pole,basis);
  const distant=Array.from({length:12500},()=>{
    const t=rng()*TAU,lat=(rng()-rng())*.55;
    const dir=unit(basis.map((x,i)=>x*Math.cos(t)+across[i]*Math.sin(t)+pole[i]*lat));
    return {dir,strength:.06+.42*rng()**2};
  });
  function paint(ctx,sys,ui,w,h,st,stars,fieldAt,sphere,moving){
    const ratio=Math.min(1.45,devicePixelRatio||1,Math.sqrt((moving?252000:1060000)/(w*h)));
    const W=Math.round(w*ratio),H=Math.round(h*ratio);
    const cam=Horizon.camera(ui.yaw,ui.pitch,ui.zoom,W,H);
    const profiles=Horizon.peaks.map(peak=>Horizon.profile(peak,ui.lift));
    prepare(W,H,cam,profiles);
    c.clearRect(0,0,W,H);
    const sun=st.sun.dir,moon=st.moon.dir,alt=st.sun.alt;
    const noon=smooth((alt+1)/20),day=smooth((alt+10)/15),night=smooth((-alt-3)/10);
    const moonlight=st.moon.lit*smooth(moon[2]*4)*night;
    const dusk=smooth((alt+13)/11)*(1-smooth((alt-1)/15));
    const air=st.conditions,veil=ui.localWeather?air.cloud:0,rain=ui.localWeather?air.rain:0;
    const fog=ui.localWeather?air.fog:0,windSpeed=ui.localWeather?air.wind:5;
    // Contrast falls with distance through damp air. This is an illustrative
    // extinction coefficient per km, independent of camera magnification.
    const extinction=ui.localWeather?.013+.061*veil*veil+.08*rain+.15*fog:.003;
    const chop=clamp(windSpeed/48),from=(ui.localWeather?air.from:260)*deg;
    const windX=Math.sin(from),windY=Math.cos(from);
    const cloudColor=day*(1-.32*rain),blue=day*(1-.56*rain);
    const flow=st.weather.day/365*1024;
    const time=sys.day*86400;
    const u=st.obs.local(basis),v=st.obs.local(across),n=st.obs.local(pole);
    paintStars(sys,st,cam,W,H,stars,fieldAt,ui,night*(1-.25*moonlight));
    objects(sys,st,cam,W,H,sphere);
    meteors(st,cam,sys.day,night);
    const cosmos=c.getImageData(0,0,W,H).data,out=frame.data;
    const land=shore.data,disc=1-Math.cos(st.sun.size*deg),haze=1-noon;
    const sunBright=smooth((alt+1.5)/1.9);
    // Local wind transports several scales of moisture across a curved
    // sky dome. Integral texture traversals close the weather year.
    const wind=flow*959+43*Math.sin(71*st.weather.phase),drift=flow*117+48*Math.sin(24*st.weather.phase);
    const ripples=1024*(time/173-Math.floor(time/173));
    const swell=TAU*(time/6.8%1),crossSea=TAU*(time/4.7%1);
    const earthshine=night*(.3+.7*moonlight);
    // The eye stays fixed to the land. Only the rendered beach has limits
    // for extreme orbital edits. The chart reports the full computed tide.
    const tide=Math.max(-2.6,Math.min(1.26,st.tide.height));
    const eye=Horizon.site.height-tide,rad=Math.sin(st.obs.dip*deg)*Math.sqrt(eye/Horizon.site.height);
    for(let i=0,k=0,o=0;i<W*H;i++,k+=5,o+=4){
      const x=rays[k],y=rays[k+1],z=rays[k+2],index=rays[k+3]*4,grain=rays[k+4];
      const sea=z < -rad,skyZ=Math.abs(z);
      const depth=1/(1+4.6*skyZ);
      const d=Math.max(0,1-x*sun[0]-y*sun[1]-skyZ*sun[2]);
      const m=Math.max(0,1-x*moon[0]-y*moon[1]-skyZ*moon[2]);
      const toward=1/(1+2.3*d);
      const amber=dusk*(.19+.81*toward);
      const light=1/(1+1.9*skyZ);
      const horizon=depth*depth,low=horizon*horizon;
      const scatter=sunBright*(.17+.83*day)*(.5+.5*noon);
      const halo=scatter*(52/(1+d*16)+103/(1+d*320)+185/(1+d*5400));
      const lunar=moonlight*(14/(1+12*m)+55/(1+250*m));
      // Broad sky gradient, horizon extinction and a short copper afterglow.
      let red=4+12*horizon+day*(18+128*horizon+24*light)+amber*(128*depth+62*horizon)+halo+lunar;
      let green=9+21*depth+day*(81+91*horizon+26*light)+amber*(6*horizon-49*light)+halo*(.59+.41*noon)+lunar*1.09;
      let blueC=22+23*depth+day*(148+30*horizon+27*light)-amber*(114*low+57*depth)+halo*(.28+.72*noon)+lunar*1.3;
      if(!sea){
        if(night){
          const lat=x*n[0]+y*n[1]+z*n[2];
          const plane=1/(1+28*lat*lat);
          const lon=Math.atan2(x*u[0]+y*u[1]+z*u[2],x*v[0]+y*v[1]+z*v[2])/TAU;
          const nx=lon*1024,ny=lat*311+400;
          const dust=noise(nx,ny),fine=noise(nx*4,ny*3);
          const lane=lat+.14*dust-.065;
          const density=plane*(1-.85/(1+650*lane*lane));
          const band=night*(1-.5*moonlight)*(1-horizon)*density*
            Math.max(0,152*dust+83*fine-68+grain*29);
          red+=band*.8;green+=band*.9;blueC+=band*1.1;
        }
        if(d<disc*1.6){
          const core=smooth((1.6-d/disc)/.78);
          red+=core*210;green+=core*178;blueC+=core*(75+180*noon);
        }
        const opacity=cosmos[o+3]/255;
        if(opacity){
          red+=(cosmos[o]-red*night)*opacity;
          green+=(cosmos[o+1]-green*night)*opacity;
          blueC+=(cosmos[o+2]-blueC*night)*opacity;
        }
      }
      let coverage=0;
      if(ui.localWeather){
        const height=135/(skyZ+.115),a=x*height-wind,b=y*height+drift;
        const puff=noise(a,b),detail=noise(a*3+flow*33,b*3-flow*5);
        const high=noise(x*height*.71-flow*693,y*height*1.47+flow*212);
        const vapor=.69*puff+.25*detail+.14*high;
        const level=.747-veil*.47-.13*rain;
        const cover=smooth((vapor-level+.079)*6.2);
        const cirrus=.47*smooth((high+.28*detail-.73)*5);
        coverage=(cover+(1-cover)*cirrus)*(1-(.38-.25*rain)*low);
        // A displaced sample approximates self-shadowing towards the light.
        const shadow=noise(a+sun[0]*14+3,b+sun[1]*14-2);
        const edge=clamp(.49+(puff-shadow)*3.8+(detail-.53)*1.35-cover*.2);
        const lit=day*(75+edge*89+depth*33+29*noon)*(.96-.45*rain)+moonlight*17;
        const fire=amber*(.3+.7*edge)*(.56+.44*light)*(1-rain);
        const silver=halo*(.53+.61*edge)*(1-rain);
        const cr=9+lit+fire*141+silver+edge*6+lunar;
        const cg=15+lit*(1.08-.29*haze)+fire*46+silver*.8+edge*8+lunar;
        const cb=26+lit*(1.16-.23*haze)-fire*12+silver*.5+edge*13+lunar;
        red+=(cr-red)*coverage;green+=(cg-green)*coverage;blueC+=(cb-blueC)*coverage;
      }
      if(sea){
        // Intersect the local sea plane. Widen the specular path on the
        // broken water close to the headland and darken steep view angles.
        const t=eye/(skyZ+.002),east=x*t,north=y*t;
        const along=windX*east+windY*north,across=windY*east-windX*north;
        const q=noise(6*across+ripples,16*along+2*ripples);
        const ripple=noise(47*across+q*29-ripples,88*along+4*ripples);
        const rolling=Math.sin(.39*north+.16*east-swell+q*1.7);
        const chopWave=Math.sin(1.4*along+crossSea+q*3);
        // Crossed, shorter wave trains break up the long swell. Suppress
        // frequencies too fine to resolve near the horizon.
        const fine=clamp(skyZ*72)*Math.sin(6.7*north+2.4*east-3*crossSea+9*q+3*ripple);
        const wave=.32*q+.68*ripple+.078*grain+(.034+.045*chop)*rolling+
          .07*chop*chopWave+(.046+.069*chop)*fine;
        const bright=clamp((wave-.44)*4);
        const water=(.10+.55*depth)*(.58+.53*bright+.18*ripple)*(1-.28*chop);
        const azSun=(x*sun[1]-y*sun[0]),azMoon=(x*moon[1]-y*moon[0]);
        const width=.00012+.00055*chop+(.04+.08*chop)*skyZ*skyZ;
        const spec=sunBright?toward*toward*toward*sunBright*clamp((wave-.49)*8)/(1+azSun*azSun/width)*(1-.73*coverage):0;
        const shimmer=moonlight&&m<1?moonlight*(1-m)**5*bright/(1+azMoon*azMoon/width):0;
        red=red*water+spec*410+shimmer*135+4;
        green=green*water+spec*(251+100*noon)+shimmer*161+7+day*(14+clamp(skyZ*8)*13);
        blueC=blueC*water+spec*(107+140*noon)+shimmer*189+11+day*24;
        // Whitecaps, moving wash over the shelf and wet rock below the
        // high-water mark. No frame history is needed to reverse time.
        let foam=smooth((wave+.14*chop-.817)*14)*chop;
        const rock=rocks[i];
        if(rock){
          const z=(rock>>7)/100-3.2,shade=(rock&127)/128;
          const wash=(.065+.19*chop)*(.76*rolling+.43*chopWave+.4*(q-.5));
          const dry=z-tide-wash;
          const edge=1-smooth(Math.abs(dry)/(.082+.16*chop));
          foam=Math.max(foam,edge*clamp(.32+3*(ripple-.34)+.34*fine)*(.7+.3*chop));
          if(dry>0){
            const wet=1-smooth(dry/.48),weed=1-smooth((z+.34)/1.41);
            const lit=day*(1-.54*rain),matte=(1-.42*wet)*(1-.23*weed);
            const facet=noise(x*890+z*7,y*815-z*44);
            const rockLight=(8+lit*(20+107*shade+grain*28+43*(facet-.44))+moonlight*17)*matte;
            const glint=wet*(.04+.45*smooth((shade-.53)*3.9));
            red=rockLight*(1.04-.04*weed)+glint*red;
            green=rockLight*(1+.08*weed)+glint*green;
            blueC=rockLight*(.96-.38*weed)+glint*blueC+3;
          }
        }
        if(foam){
          const crest=18+day*(187-88*rain)+moonlight*49;
          red+=(crest*.89-red)*foam;green+=(crest-green)*foam;blueC+=(crest*1.04-blueC)*foam;
        }
      }
      // At the panorama edges, the near shore and its trees are in front
      // of the distant headland. The green channel encodes distance.
      const foreground=index>=0&&land[index+3]&&land[index+1]<96;
      const ridge=foreground?0:mountains[o];
      const occlusion=ridge||index===-8?1:index<0?0:land[index+3]/255;
      if(ridge){
        const band=ridge>>5,slope=(ridge&31)/31,texture=mountains[o+2]/255;
        const height=mountains[o+1]/255;
        const snow=smooth((height+.65*texture+.36*slope+.32*st.weather.north-1.23)*3.1);
        const haze=.16+.061*band;
        const lit=day*(1-.68*rain);
        const face=lit*(22+22*texture+37*slope+snow*(57+78*slope+39*texture));
        const air=lit*(1-.45*amber)+.55*amber;
        const rock=face*(1-haze*.78)+moonlight*(6+snow*19);
        red=6+rock*.91+haze*(14+air*148+amber*85);
        green=10+rock+haze*(20+air*172+amber*23);
        blueC=18+rock*1.06+haze*(26+air*184-amber*12);
        // High slopes spend less of the sightline in the marine layer.
        const path=mountains[o+3]/(1+.65*height);
        const mist=(1-Math.exp(-extinction*path))*(.18+.82*day);
        const light=day*(1-.42*rain);
        red+=(14+light*(168+16*veil)+amber*98-red)*mist;
        green+=(23+light*(192-6*veil)+amber*25-green)*mist;
        blueC+=(32+light*(208-31*veil)-amber*38-blueC)*mist;
      }else if(occlusion>0){
        const dist=index<0?.02:land[index+1]/255,cap=index<0?0:land[index+2]/255;
        const ground=index<0?0:land[index];
        const near=z>-.53?ground:ground+(15+59*noise(x*794,y*794)+13*grain-ground)*smooth((-z-.53)/.11);
        const rock=near*(.1+.76*blue)+cap*(9+141*cloudColor+amber*43);
        const fog=(.78+.13*grain)*dist;
        const moss=smooth((dist-.01)*9);
        const lr=2+rock*(.86+.07*moss)+fog*(21+68*day+amber*115)+earthshine*3;
        const lg=6+rock*(1.04-.1*moss)+fog*(28+95*day+amber*18)+earthshine*4;
        const lb=10+rock*(.49+.54*moss)+fog*(44+132*day-amber*42)+earthshine*6;
        red+=(lr-red)*occlusion;green+=(lg-green)*occlusion;blueC+=(lb-blueC)*occlusion;
      }
      const distance=sea?1/(1+skyZ*16):ridge ? .4+.076*(ridge>>5) : occlusion ? .08 : low;
      const mist=clamp((.72*rain+.91*fog)*distance);
      const jitter=grain*(2+5*occlusion);
      out[o]=red+(17+(96+67*fog)*day-red)*mist+jitter;
      out[o+1]=green+(24+(103+64*fog)*day-green)*mist+jitter;
      out[o+2]=blueC+(33+(111+62*fog)*day-blueC)*mist+jitter;
      out[o+3]=255;
    }
    c.putImageData(frame,0,0);
    ctx.save();
    ctx.drawImage(buffer,0,0,w,h);
    if(rain>.01)precipitation(ctx,time,w,h,rain,air.snow,-windSpeed*(windX*cam.right[0]+windY*cam.right[1]));
    const reserved=[];
    // Mark the sightline from above. Never paint a summit in front of
    // the ridge. The measured angular depth decides which rock is visible.
    st.landmark=null;
    for(const [i,mountain] of Horizon.peaks.entries()){
      const profile=profiles[i];
      const peak=cam.project(Horizon.direction(mountain.data.az,profile.rim??profile.summit));
      if(!peak||peak.x<0||peak.x>=W||peak.y<0||peak.y>=H)continue;
      if(ui.zoom>=8)st.landmark=mountain;
      if(!ui.mountainArrows)continue;
      const x=peak.x*w/W,y=peak.y*h/H;
      reserved.push({left:x-38,right:x+38,top:y-66,bottom:y-10});
      ctx.save();
      ctx.font='12px "Segoe UI", sans-serif';ctx.textAlign='center';
      ctx.strokeStyle='#fff2cd';ctx.fillStyle='#fff2cd';ctx.lineWidth=1.2;
      ctx.shadowColor='#061223';ctx.shadowBlur=4;
      ctx.fillText(mountain.name,x,y-52);
      ctx.beginPath();ctx.moveTo(x,y-45);ctx.lineTo(x,y-14);
      ctx.moveTo(x-3,y-17);ctx.lineTo(x,y-13);ctx.lineTo(x+3,y-17);ctx.stroke();
      ctx.restore();
    }
    if(ui.skyNames||ui.sunLabel)drawNames(ctx,st,ui,w,h,reserved);
    ctx.restore();
    const pair=st.reserve&&st.reserve.apparent>=0&&cam.project(st.reserve.dir);
    st.reserveInView=!!pair&&pair.x>=0&&pair.x<W&&pair.y>=0&&pair.y<H;
    st.fov=cam.fov;return st;
  }
  function precipitation(ctx,t,w,h,rain,snow,drift){
    const r=random(4723);
    ctx.lineWidth=snow?2:1;ctx.lineCap='round';
    ctx.strokeStyle=snow?'#eef8ff':'#bcd8ec';
    const slope=drift*(snow?.037:.012);
    for(let i=0;i<rain*610;i++){
      const speed=(.43+r())*(snow?.14:1.6),length=snow?.7:6+11*r();
      const y=(r()+t*speed)%1,x=(r()+(y<0?y+1:y)*slope*(h+20)/w)%1;
      const px=(x<0?x+1:x)*w,py=(y<0?y+1:y)*(h+20)-20;
      ctx.globalAlpha=(snow?.72:.23)*(.3+.7*r())*rain;
      ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+length*slope,py+length);ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  return {paint};
}
