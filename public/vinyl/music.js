'use strict';
(()=>{
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)), el=(tag,cls)=>{let n=document.createElement(tag);if(cls)n.className=cls;return n};
const N=catalog.length,PI=Math.PI,wrap=x=>((x%N)+N)%N,relative=d=>wrap(d+N/2)-N/2,compact=matchMedia('(max-width:760px)'),low=matchMedia('(prefers-reduced-motion: reduce)'),lim=(n,a,b)=>Math.max(a,Math.min(n,b)),num=n=>String(n).padStart(2,'0');
const room=$('#room'),rack=$('#sleeves'),screen=$('#library'),listen=$('#listen'),jump=$('#jump'),library=$('#collection'),art=$('#art');
const texture=(name)=>{let m=new Image();m.onload=()=>paint();m.src='room/'+name+'.webp';return m};
let w=0,h=0,base=0,size=0,gap=0,sag=0,aim=0,pos=0,active=-1,drag=null,mode='room',suppressClick=false,raf=0,pr=0,deckID=0,side=0,pick=0,session=0,up=false,turning=false,angle=0,omega=0,motorRAF=0,motorClock=0,fx=false,audio,seq=0;
const wood=texture('walnut'),spines=texture('spines');
const sleeves=catalog.map((r,i)=>{
 const b=el('button','record'+(r.key==='ella'?' gold':'')),s=el('span','sleeve'),im=el('img');
 b.setAttribute('aria-label',r.title+', '+r.artist);im.alt='';if([0,1,N-1].includes(i))im.src=r.image;im.draggable=false;im.decoding='async';if([0,1,N-1].includes(i))im.fetchPriority='high';
 s.append(im);b.append(el('span','peek'),s);
 b.onclick=e=>{if(suppressClick&&e.detail)return;openDeck(i)};
 rack.append(b);return b
});
const spanCurve=x=>Math.pow((x-w/2)/(w/2),2);
const floor=x=>base+sag*spanCurve(x),soffit=x=>base-size*1.214-16-sag*.6*spanCurve(x);
function measure(){
 if(room.hidden)return;
 w=rack.clientWidth;h=rack.clientHeight;
 size=Math.round(Math.min((h-58)/1.4,compact.matches?w*.65:Math.max(w*.235,h*.48)));
 gap=size*(compact.matches?1.01:1.067);sag=Math.min(w*.042,size*.185);
 base=Math.round(h-sag-18);
 rack.style.setProperty('--size',size+'px');paint();place()
}
function paint(){
 if(!w||!h||room.hidden)return;
 const d=Math.min(devicePixelRatio||1,2),c=screen.getContext('2d');screen.width=w*d;screen.height=h*d;c.scale(d,d);
 const y0=soffit(w*.5),sy=base-y0,af=x=>floor(x)+6,wallBottom=x=>floor(x)-size*.077,near=x=>floor(x)+15+size*.035+spanCurve(x)*8;
 const grad=(a,b,...colors)=>{let g=c.createLinearGradient(0,a,0,b);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g};
 const stripe=(above,below,fill,tex,opacity=.4)=>{
  c.save();c.beginPath();for(let x=0;x<=w+6;x+=6)c.lineTo(x,above(x));for(let x=w+6;x>=0;x-=6)c.lineTo(x,below(x));c.lineTo(0,below(0));c.closePath();c.clip();c.fillStyle=fill;c.fillRect(0,0,w,h);
  if(tex?.naturalWidth){c.globalAlpha=opacity;let factor=tex===wood?.62:.5;c.scale(factor,factor);c.fillStyle=c.createPattern(tex,'repeat');c.fillRect(0,0,w/factor,h/factor)}
  c.restore()
 };
 const band=(fn,t,color,offset=0)=>{c.beginPath();c.moveTo(0,fn(0)+offset);for(let x=1;x<w+4;x+=3)c.lineTo(x,fn(x)+offset);c.strokeStyle=color;c.lineWidth=t;c.stroke()};
 const spot=(x,y,a,b,start,end)=>{
  c.save();c.translate(x,y);c.scale(a,b);let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,start);g.addColorStop(.4,end);g.addColorStop(1,'#99471300');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
 };
 const zero=()=>0;
 stripe(zero,near,grad(0,y0,'#0c0907','#20120d'));
 if(spines.naturalWidth){
  c.save();let ht=Math.max(150,size*.78),wid=ht*4.8;c.globalAlpha=.61;
  for(let x=0;x<w;x+=3){let offset=(x+w*.1)%wid/wid*2398;c.drawImage(spines,offset,0,4/wid*2398,500,x,soffit(x)-ht,3.8,ht)}
  c.restore()
 }
 stripe(zero,soffit,grad(0,y0,'#080606ed','#0b0706a6','#0c080676','#10090342','#10080394'));
 stripe(soffit,af,grad(y0,base,'#372115','#402415','#26160e','#1a0e0a'));
 c.save();c.beginPath();for(let x=0;x<=w+5;x+=5)c.lineTo(x,soffit(x));c.lineTo(w,base+sag+3);c.lineTo(0,base+sag+3);c.closePath();c.clip();
 if(wood.naturalWidth){c.save();c.globalAlpha=.16;c.rotate(PI/2);c.scale(.54,.54);c.fillStyle=c.createPattern(wood,'repeat');c.fillRect(0,-w*2,h*2,w*2);c.restore()}
 for(let x=0;x<w;){
  let dx=Math.min(22,size*.045)*(1+.4*spanCurve(x)),g=c.createLinearGradient(x,0,x+dx,0);
  ['#1a0d07a3','#2512086e','#68391337','#1308054d','#0d06057c'].forEach((a,i)=>g.addColorStop([0,.09,.16,.9,1][i],a));
  c.fillStyle=g;c.fillRect(x,0,dx+.5,h);x+=dx
 }
 for(let n=-Math.ceil(w/gap/2);n<=w/gap/2;n++){
  let x=w/2+gap*n,y=soffit(x),a=n===0?1:.7;
  spot(x,y+7,size*.59,sy*.79,'rgba(255,201,127,'+a+')','rgba(255,151,73,'+a*.46+')');
  spot(x,y+2,size*.29,sy*.29,'#ffe7b5cf','#ffab564a')
 }
 c.restore();
 stripe(x=>soffit(x)-18,x=>soffit(x)-3,'#20120c',wood,.38);
 band(soffit,1.3,'#d58b5466',-18);band(soffit,5,'#100802',-3);
 c.save();c.shadowColor='#ff913a';c.shadowBlur=18;band(soffit,2,'#d3914d');c.restore();
 for(let n=-Math.ceil(w/gap/2);n<=w/gap/2;n++){
  let x=w/2+gap*n,y=soffit(x);c.fillStyle='#ffdc9b';c.beginPath();c.ellipse(x,y,size*.105,2.1,0,0,PI*2);c.fill()
 }
 c.save();c.shadowColor='#030100';c.shadowBlur=19;c.shadowOffsetY=13;band(near,8,'#080403e6',-3);c.restore();
 stripe(wallBottom,af,grad(base-size*.09,base+sag+9,'#30170a','#5b341d','#2b160a'),wood,.46);
 band(wallBottom,2,'#301808');
 for(let n=-Math.ceil(w/gap/2);n<=w/gap/2;n++){let x=w/2+gap*n;spot(x,floor(x)-5,size*.66,23,'#f3a45b83','#e48e483d')}
 stripe(af,near,'#281309',wood,.64);band(af,1.4,'#e3a469d6');band(af,1,'#b3754a80',3);band(near,4,'#160a04');band(near,1,'#d68a4d75',-4);
 c.save();c.shadowColor='#ff7e226e';c.shadowBlur=14;band(near,1.5,'#b473439e',1);c.restore()
}
function place(){
 const count=Math.floor(w/gap/2)+2;
 sleeves.forEach((b,i)=>{
  let dist=relative(i-pos),a=Math.abs(dist),a1=Math.min(1,a);
  if(a>count){
    if(b.style.visibility!=='hidden'){b.style.visibility='hidden';b.inert=true}
    return
  }
  const cover=b.querySelector('img');
  if(!cover.src)cover.src=catalog[i].image;
  const angle=dist*2*PI/N;
  const x=gap*(dist*.83+.17*Math.sin(angle)/(2*PI/N));
  const strength=Math.pow(Math.cos(a1*PI/2),2);
  const x0=w/2+x-size*.045*strength,curve=spanCurve(x0);
  const z=1+curve*.08, k=(.867+strength*.133)*z;
  const tilt=-Math.atan(2.0*x/w*(compact.matches?.62:.78))*180/PI;
  const height=floor(x0)-size-2-4*curve;
  b.style.transform='translate3d('+(x0-size*.5)+'px,'+height+'px,0) perspective('+(size*3.2)+'px) rotateY('+tilt+'deg) scale('+k+')';
  b.style.left='0px';
  b.style.setProperty('--shade',String(.018+.21*(1-strength)+.26*lim(curve,0,1)));
  b.style.setProperty('--draw',12.1*strength+'%');b.style.setProperty('--peek',lim(strength*5,0,1));
  b.style.zIndex=String(120-Math.round(10*a));b.style.visibility='visible';
  b.inert=Math.abs(x0-w/2)>w/2+size*.31;
  b.style.opacity=String(lim(1.3-Math.max(0,Math.abs(x0-w/2)/w-.5)*3,0,1))
 });
}
function selected(i){
 if(active===i)return;
 if(active>=0){sleeves[active].removeAttribute('aria-current');sound('click')}
 active=i;refreshAccount();let r=catalog[i];sleeves[i].setAttribute('aria-current','true');
 $('#artist').textContent=r.artist;$('#album').textContent=r.title;
 $('#artist').classList.toggle('long',r.artist.length>19);$('#album').classList.toggle('long',r.title.length>39);
 $('#stamp').textContent=[r.year,r.genre].filter(Boolean).join('   ·   ');
 $('#card').classList.toggle('dense',r.artist.length>30||r.title.length>47);
 $('#currentNo').textContent=num(i+1);jump.value=i+1;jump.setAttribute('aria-valuetext',r.artist+', '+r.title);
 if(!low.matches)$('#card').animate([{opacity:.42,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:245,easing:'ease-out'})
}
function ease(now){
 const dt=pr?Math.min(.08,(now-pr)/1000):.016;pr=now;raf=0;
 if(drag||mode!=='room'){pr=0;return}
 let d=aim-pos;pos+=d*(1-Math.exp(-dt*12.7));
 if(Math.abs(d)<.002||low.matches){pos=aim;pr=0;rack.classList.remove('moving')}else raf=requestAnimationFrame(ease);
 place()
}
function roll(target){
 aim=Math.round(target);selected(wrap(aim));rack.classList.add('moving');if(!raf)raf=requestAnimationFrame(ease)
}
function focusAt(i){roll(aim+relative(i-wrap(aim)))}
function move(direction){if(mode==='room')roll(aim+direction);else openDeck(wrap(deckID+direction))}
function surprise(){
 const i=wrap((mode==='room'?active:deckID)+1+Math.floor(Math.random()*(N-1)));
 if(mode==='room')focusAt(i);else openDeck(i)
}
rack.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||mode!=='room')return;
 suppressClick=false;drag={x:e.clientX,y:e.clientY,id:e.pointerId,from:pos,px:e.clientX,time:e.timeStamp,speed:0}
};
rack.onpointermove=e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!suppressClick&&Math.abs(dy)>Math.abs(dx)&&Math.abs(dy)>10){drag=null;roll(aim);return}
 if(!suppressClick&&Math.abs(dx)<5)return;
 if(!suppressClick){suppressClick=true;rack.setPointerCapture(e.pointerId);rack.classList.add('moving')}
 drag.speed=drag.speed*.42+.58*(e.clientX-drag.px)/Math.max(4,e.timeStamp-drag.time);
 drag.px=e.clientX;drag.time=e.timeStamp;
 pos=drag.from-dx/(gap*.88);selected(wrap(Math.round(pos)));place()
};
function endDrag(e){
 if(!drag||e.pointerId!==drag.id)return;
 const d=drag;drag=null;if(!suppressClick){roll(aim);return}
 let travel=e.clientX-d.x,delta=(e.timeStamp-d.time>115?0:d.speed)*155/(gap*.88),target=Math.round(pos-lim(delta,-2.25,2.25));
 if(e.type==='pointercancel')target=Math.round(pos);
 else if(Math.abs(travel)>Math.min(35,gap*.16)&&target===Math.round(d.from))target-=Math.sign(travel);
 roll(target)
}
rack.onpointerup=rack.onpointercancel=endDrag;
let wheelSum=0,lastWheel=0,previousWheel=0;
room.addEventListener('wheel',e=>{
 if(e.ctrlKey||mode!=='room')return;
 const y=Math.abs(e.deltaY)>Math.abs(e.deltaX);if(y&&document.documentElement.scrollHeight>innerHeight+6)return;
 e.preventDefault();if(e.timeStamp-previousWheel>180)wheelSum=0;previousWheel=e.timeStamp;
 if(e.timeStamp-lastWheel<220)return;wheelSum+=(y?e.deltaY:e.deltaX)*(e.deltaMode===1?20:1);
 if(Math.abs(wheelSum)>32){move(Math.sign(wheelSum));wheelSum=0;lastWheel=e.timeStamp}
},{passive:false});
$('#shelfCount').textContent=N;jump.max=N;$('#total').textContent=num(N);jump.oninput=()=>focusAt(Number(jump.value)-1);
all('[data-skip]').forEach(b=>b.onclick=()=>move(+b.dataset.skip));$('#random').onclick=surprise;
let ctx,buffer;
function sound(type){
 if(!fx||!ctx)return;
 try{
  if(ctx.state==='suspended')ctx.resume();
  const t=ctx.currentTime,noise=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();noise.buffer=buffer;f.type='lowpass';f.frequency.value=type==='click'?800:2700;
  let length=type==='click'?.084:.28;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.36,t+.012);noise.connect(f).connect(g).connect(ctx.destination);noise.start(t,Math.random());
  g.gain.exponentialRampToValueAtTime(.0001,t+length);noise.stop(t+length+.02)
 }catch{}
}
$('#fx').onclick=()=>{
 if(!ctx){try{ctx=new(window.AudioContext||window.webkitAudioContext)();buffer=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++){data[i]=(Math.random()-.5)*.24;if(Math.random()<.00048)for(let k=0;k<37&&i+k<data.length;k++)data[i+k]+=Math.exp(-k/7)*1.6*(Math.random()-.5)}}catch{$('#fx span').textContent='Sound unavailable';return}}
 fx=!fx;$('#fx').setAttribute('aria-pressed',String(fx));if(fx)sound('click')
};
const bed=$('.bed'),arm=$('#arm'),lp=$('#vinyl'),disk=$('#spinning'),hand=$('#needle'),sides=$('#sides'),list=$('#tracklist'),link=$('#trackLink');
const delay=(ms)=>new Promise(resolve=>setTimeout(resolve,low.matches?0:ms)),abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
// Degrees per second at 33⅓ or 45 rpm, for both the motor and the listener.
const platterSpeed=()=>['vinyl-2807','vinyl-2764'].includes(catalog[deckID].key)?270:200;
function transport(t){
 motorRAF=0;
 if(document.hidden||mode!=='listen'||scrub){motorClock=0;return}
 const dt=motorClock?lim((t-motorClock)/1000,0,.1):.016;motorClock=t;
 const speed=turning?platterSpeed():0;
 omega+=lim(speed-omega,-560*dt,410*dt);angle=(angle+omega*dt)%360;
 if(low.matches){omega=0;angle=0}
 disk.style.transform='rotate('+angle+'deg)';
 if(!low.matches&&(turning||omega>0))motorRAF=requestAnimationFrame(transport);else motorClock=0
}
// In deck coordinates the pivot is (1200,230) and the spindle is (520,500).
// Solve the stylus arc against the radii used when drawing each side.
const pivotRadius=Math.hypot(680,270),armLength=Math.hypot(65,609),tipOffset=Math.atan2(65,609);
function grooveAngle(fraction){
 const radius=(404-243*fraction)*856/840;
 const offset=Math.acos((pivotRadius**2+armLength**2-radius**2)/(2*pivotRadius*armLength));
 return (Math.atan2(680,270)-tipOffset-offset)*180/PI
}
function degree(i){return grooveAngle((i+.5)/Math.max(1,sideSongs().length))}
function point(a){
 let z=a*PI/180;arm.style.transform='rotate('+a+'deg)';
 hand.style.left=100*(1200-65*Math.cos(z)-609*Math.sin(z))/1400+'%';
 hand.style.top=100*(230-65*Math.sin(z)+609*Math.cos(z))/1000+'%'
}
function motor(on){
 bed.classList.toggle('shifting',on&&turning&&!cue);
 turning=on;$('.player').classList.toggle('on',on);
 if(!armDrag)point(on?degree(pick):0);
 if(!motorRAF)motorRAF=requestAnimationFrame(transport)
}
function grooves(r){
 const c=$('#grooves').getContext('2d');c.clearRect(0,0,840,840);let n=sideSongs().length||7;
 for(let i=0;i<=n;i++){let radius=404-243*i/n;c.beginPath();c.arc(420,420,radius,0,PI*2);c.strokeStyle=r.key==='ella'?'#d1903573':'#09080aaa';c.lineWidth=3.25;c.stroke();c.strokeStyle='#ffddb855';c.lineWidth=.6;c.stroke()}
 disk.classList.toggle('gold',r.key==='ella');disk.style.setProperty('--label',r.label);
 $('#label').style.color=['ella','metallica'].includes(r.key)?'#ffe3b1':'#19130f';
 $('#label strong').textContent=r.key==='ella'?'Ella & Louis':r.artist;
 $('#labelTitle').textContent=r.title;
 $('#labelSide').textContent=r.sides.length>1?abc[side]:'';
 $('#smallrpm').textContent=platterSpeed()===270?'45':'';
 $('#label strong').classList.toggle('compact',r.artist.length>20)
}
function currentTrack(){return sideSongs()[pick]}
// Two digital tracks can share a single position on the sleeve.
const trackNumber=(song,index)=>song.number??(index+1);
const sources=$('#sources'),audioEl=$('#audio'),hint=$('#cueHint'),playButton=$('#motor');
const bindings=new Map();
let resumeAfterLogin=false,playing='idle',localURL='',activeLocal=null,libraryAlbum=0,tempFiles=[],activeSong=null;
const sideSongs=()=>catalog[deckID].sides[side]||[], localMode=()=>bindings.has(catalog[deckID].key);
const searchURL=(r,title=r.title)=>'https://open.spotify.com/search/'+encodeURIComponent(r.artist+' '+title);
const canListen=()=>localMode()||!!catalog[deckID].spotify;
const guestMode=()=>!localMode()&&!stream.connected;
const touchApple=/iPhone|iPad|iPod/.test(navigator.userAgent)||
 (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let advanceTask,cue=null,shelfStart=false,scrub=null,ignoreVinylClick=false;
function albumPosition(record,uri){
 for(let side=0;side<record.sides.length;side++){
   const pick=record.sides[side].findIndex(song=>GuestStream.uri(song.stream)===uri);
   if(pick!==-1)return {side,pick}
 }
 return null
}
const guest=new GuestStream($('#receiver'),(state,reason,uri)=>{
 if(mode!=='listen'||!catalog[deckID].spotify||!guestMode())return;
 // A fresh shelf selection has its own embed. A listener can press its
 // native Play before the arm lands, superseding the automatic start.
 if(cue&&shelfStart&&state==='playing'){
   activeSong=cue.song;cancelCue()
 }else if(cue){
   // A previous entity can still report playback while the new side loads.
   if(state==='playing')guest.pause();
   return
 }
 if(activeSong!==currentTrack())return;
 clearTimeout(advanceTask);
 if(guest.album&&state==='playing'){
   const at=albumPosition(guest.album,uri);
   if(at&&at.side!==side){
     // Stop at the physical side boundary until the listener flips the record.
     guest.pause();setAudio('ended');return
   }
   if(at&&at.pick!==pick){pick=at.pick;activeSong=currentTrack();showPick();if(!up)point(degree(pick))}
 }
 if(state==='ended'&&guest.album&&pick===sideSongs().length-1)guest.request('pause');
 if(state==='ended'&&!up&&!armDrag&&pick+1<sideSongs().length){
   if(!guest.album){chooseTrack(pick+1);return}
   // Let Spotify advance inside the already active album instead of replacing it.
   // If the embed stopped at the preview boundary, try the next groove directly.
   const song=activeSong;
   advanceTask=setTimeout(()=>{
     if(mode==='listen'&&guest.album&&song===activeSong&&playing==='playing'&&!armDrag)chooseTrack(pick+1)
   },2400);
   return
 }
 setAudio(state,reason)
});
const stream=new RecordStream({
  account(){
    refreshAccount();
    if(mode==='listen'&&playing==='idle'&&!localMode()&&stream.connected){
      if(!up&&resumeAfterLogin&&stream.device){resumeAfterLogin=false;startTrack()}
      else setAudio('idle')
    }
  },
  problem(message){
    resumeAfterLogin=false;
    if(mode==='listen'&&!localMode())setAudio('error',message);
    if(mode==='room'||sources.open){
      if(!sources.open)settings();
      $('#connectError').textContent=message;$('#connectError').hidden=false
    }
  },
  state(status,uri){
    if(mode!=='listen'||localMode()||!catalog[deckID].spotify)return;
    if(uri){
      const i=sideSongs().findIndex(s=>'spotify:track:'+new URL(s.stream).pathname.split('/').pop()===uri);
      if(i<0)return;
      if(pick!==i){pick=i;activeSong=currentTrack();showPick();if(!up)point(degree(pick))}
    }
    setAudio(status)
  },
  restore(record){
    if(!record)return;
    const i=catalog.findIndex(r=>r.key===record.key);
    if(i<0)return;
    if(record.deck&&catalog[i].spotify&&catalog[i].sides[record.side]?.[record.pick]){resumeAfterLogin=true;history.replaceState(null,'','#record/'+record.key);openDeck(i,{side:record.side,pick:record.pick},true)}
    else focusAt(i)
  }
});
function refreshAccount(){
 const allowLogin=!!stream.client;
 $('#join').hidden=!allowLogin;
 $('#premiumDetails').hidden=!allowLogin;
 const text=stream.device?'Spotify connected':stream.connecting?'Connecting…':stream.connected?'Reconnect Spotify':'Spotify Premium';
 for(const id of ['#connectShelf','#connectDeck']){
   const b=$(id), songFiles=bindings.has(catalog[mode==='room'?active:deckID]?.key);
   const name=songFiles?'My files':id==='#connectDeck'&&!stream.connected?'Playback settings':text;
   b.lastElementChild.textContent=id==='#connectShelf'?name.replace(' Spotify','').replace('Spotify connected','Connected').replace('Spotify Premium','Connect'):name;b.dataset.state=stream.device||songFiles?'ready':'';
   b.setAttribute('aria-label',name==='Playback settings'?name:name+' · Playback settings')
 }
 if(!allowLogin){
    $('#connectShelf').lastElementChild.textContent='Settings';
    $('#connectShelf').setAttribute('aria-label','Playback settings')
 }
 $('#join').textContent=stream.device?'Use Spotify':stream.connected?'Reconnect':mode==='listen'?'Connect and play':'Connect Spotify';
 $('#join').disabled=!!stream.connecting;$('#unlink').hidden=!stream.connected;
 $('#accountStatus').textContent=stream.device?'Connected to this browser. Put on a record to listen.':stream.connecting?'Connecting this turntable to Spotify…':stream.connected?'Reconnect this browser to play full tracks.':'Choose a record to hear an available preview. Connect your own Spotify Premium account for full tracks.';
 if(!allowLogin)$('#accountStatus').textContent='Use the Spotify player under the turntable to hear available previews. Open Spotify to listen with your own account.';
}
function canPause(){
 return playing==='playing'||(!shelfStart&&(playing==='loading'||playing==='cueing'))
}
function shouldSpin(){
 return playing==='playing'||playing==='loading'||playing==='cueing'||playing==='tap'
}
function setAudio(state,problem=''){
 if(scrub)dropScrub();
 const rec=catalog[deckID],enabled=canListen();
 if(!enabled)state='idle';
 playing=state;
 if(state!=='cueing'&&state!=='loading'&&state!=='tap')shelfStart=false;
 // Set touch-action before the first finger lands, even at 0:00.
 lp.classList.toggle('playable',state==='playing'||(state==='loading'&&guestMode()&&!guest.album));
 lp.title=state==='playing'?'Hold and turn the record to seek. Release to play.':'';
 $('#findAlbum').hidden=enabled;
 listen.classList.toggle('search-only',!enabled);
 playButton.hidden=!enabled;
 lp.disabled=hand.disabled=!enabled;
 if(!enabled){
   lp.setAttribute('aria-label','Vinyl record');lp.setAttribute('aria-pressed','false');
   hint.textContent='No matching Spotify album for this edition.';
   hint.classList.remove('alert');listen.classList.remove('needs-tap');motor(false);return
 }
 listen.classList.toggle('needs-tap',state==='tap');
 if(state==='tap'){
   const receiver=$('#receiver'),rect=receiver.getBoundingClientRect();
   if(rect.bottom>innerHeight||rect.top<0)receiver.scrollIntoView({block:'center',behavior:low.matches?'instant':'smooth'})
 }
 const running=canPause();
 const label=running?'Pause':state==='paused'?'Resume':state==='ended'?'Replay':'Play';
 playButton.lastElementChild.textContent=label;playButton.dataset.on=String(running);
 lp.setAttribute('aria-label',label+' record');lp.setAttribute('aria-pressed',String(running));
 const current=(rec.sides.length>1?abc[side]:'')+trackNumber(currentTrack(),pick)+' · '+currentTrack().name;
 hint.classList.toggle('alert',state==='error');
 hint.textContent=problem||(state==='cueing'?'Cueing '+current+'…':state==='loading'?'Starting '+current+'…':state==='playing'?current:
 state==='ended'?(rec.sides.length>1?'End of side '+abc[side]+' · Flip the record to keep listening':'End of album · Tap the record to replay'):
 state==='paused'?'Paused · '+current:'Tap the vinyl or drag the needle to a track');
 // The stylus stays in its groove during buffering, even on touch devices.
 if(!up&&mode==='listen')motor(shouldSpin());
}
function releaseFile(){
 activeLocal=null;
 audioEl.onplaying=audioEl.onended=audioEl.onpause=audioEl.onerror=null;
 if(localURL){audioEl.pause();audioEl.removeAttribute('src');audioEl.load();URL.revokeObjectURL(localURL);localURL=''}
}
function stopTrack(nextRecord=null){
 dropScrub();
 clearTimeout(advanceTask);
 cancelCue();activeSong=null;shelfStart=false;
 // Silence the old side during a flip, keeping the official player mounted.
 if(!nextRecord?.spotify||localMode()||bindings.has(nextRecord.key))guest.stop();
 else if(guest.wanted||guest.started)guest.pause();
 stream.stop();releaseFile();playing='idle';
 if(mode==='listen')motor(false)
}
function localPlay(song,file,resume){
 if(!file){releaseFile();setAudio('error','Choose a file for '+song.name+' in My files.');return}
 if(!resume||activeLocal!==file||audioEl.ended){
   releaseFile();activeLocal=file;localURL=URL.createObjectURL(file);audioEl.src=localURL
 }
 const id=localURL,valid=()=>id===localURL&&currentTrack()===song&&mode==='listen';
 audioEl.onplaying=()=>{if(valid()&&!audioEl.paused)setAudio('playing')};
 audioEl.onpause=()=>{if(!scrub&&valid()&&audioEl.paused&&!audioEl.ended&&playing==='playing')setAudio('paused')};
 audioEl.onended=()=>{
   if(!valid())return;
   if(pick+1<sideSongs().length)chooseTrack(pick+1);else setAudio('ended')
 };
 audioEl.onerror=()=>{if(valid())setAudio('error','Cannot play this file. Try a different audio format.')};
 setAudio('loading');
 audioEl.play().catch(e=>{if(valid()&&e.name!=='AbortError')setAudio('error',e.name==='NotAllowedError'?'Tap Play to allow sound.':'This audio file could not be played.')})
}
function cancelCue(){
 cue=null;bed.classList.remove('cueing')
}
async function lowerNeedle(){
 const request=cue;
 // Follow the actual CSS sweep and drop, including interrupted or reduced motion.
 if(!low.matches){
   bed.classList.add('cueing');
   await Promise.allSettled(arm.getAnimations().map(a=>a.finished));
   if(request!==cue||armDrag)return;
   bed.classList.remove('cueing');
   await Promise.allSettled(arm.getAnimations().map(a=>a.finished));
   if(request!==cue||armDrag)return
 }
 cue=null;playTrack(request)
}
function startTrack({resume=false,byTrack=false,fromShelf=false}={}){
 dropScrub();
 clearTimeout(advanceTask);
 resumeAfterLogin=false;const song=currentTrack(),r=catalog[deckID];
 if(!canListen()||!song){setAudio('idle');return}
 shelfStart=fromShelf&&guestMode();
 resume=resume&&activeSong===song&&playing==='paused';
 // Keep native album advances on Apple devices. An explicit groove, even A1,
 // always targets the exact track so old album events cannot move the arm.
 const useAlbum=resume?guest.album===r:side===0&&pick===0&&playing!=='ended';
 const album=touchApple&&!r.byTrack&&!byTrack&&useAlbum?r:null;
 const request={song,resume,album};
 // Only switch immediately when the needle is already on the record.
 // During placement or descent, retarget the cue without starting audio.
 if(turning&&!cue&&!up){playTrack(request);return}
 cue=request;
 if(guestMode())guest.select(song,album);
 setAudio('cueing');
 if(!up)lowerNeedle()
}
function playTrack({song,resume,album}){
 activeSong=song;
 if(localMode()){
   const r=catalog[deckID],file=bindings.get(r.key)[r.sides.flat().indexOf(song)];
   localPlay(song,file,resume);return
 }
 if(!stream.connected){
   guest.play(song,resume,album);return
 }
 if(resume)stream.resume(sideSongs().slice(pick));else stream.play(sideSongs().slice(pick))
}
function toggleAudio(){
 if(mode!=='listen'||!canListen()||scrub)return;
 clearTimeout(advanceTask);
 if(cue){
   if(shelfStart){
     const request=cue;
     cancelCue();playTrack(request);return
   }
   const resume=cue.resume;
   cancelCue();setAudio(resume?'paused':'idle');return
 }
 if(guestMode()&&guest.uri&&(playing==='tap'||(shelfStart&&playing==='loading'))){
   guest.retryStart();return
 }
 if(canPause()){
   if(localMode()){audioEl.pause();setAudio('paused')}else if(guestMode())guest.pause();else stream.pause()
 }else{
   if(playing==='ended'){pick=0;showPick()}
   startTrack({resume:true})
 }
}
playButton.onclick=toggleAudio;
lp.onclick=e=>{if(!e.detail||!ignoreVinylClick)toggleAudio()};

const scrubTime=$('#scrubTime');
function holdLocal(){
 const duration=audioEl.duration*1000,position=audioEl.currentTime*1000;
 if(audioEl.paused||!Number.isFinite(duration)||duration<=0)return null;
 audioEl.pause();
 return {duration,position,release(target){
   if(target!==null)audioEl.currentTime=target/1000;
   localPlay(activeSong,activeLocal,true)
 }}
}
function fingerAngle(e,box){
 const x=(e.clientX-box.left)/box.width-.5,y=(e.clientY-box.top)/box.height-.5;
 // Crossing the spindle gives no reliable direction.
 return Math.hypot(x,y)<.06?null:Math.atan2(y,x)*180/PI
}
function showScrubTime(){
 const time=ms=>Math.floor(ms/60000)+':'+num(Math.floor(ms/1000)%60);
 scrubTime.textContent=time(scrub.target)+'.'+Math.floor(scrub.target/100)%10+' / '+time(scrub.hold.duration)
}
lp.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||scrub)return;
 ignoreVinylClick=false;
 if(mode!=='listen'||up||armDrag||cue)return;
 if(playing!=='playing'&&!(playing==='loading'&&guestMode()))return;
 const hold=localMode()?holdLocal():guestMode()?guest.beginScrub():stream.beginScrub();
 if(!hold)return;
 const box=lp.getBoundingClientRect();
 scrub={id:e.pointerId,hold,box,last:fingerAngle(e,box),target:hold.position};
 ignoreVinylClick=true;
 lp.setPointerCapture(e.pointerId);
 clearTimeout(advanceTask);
 omega=motorClock=0;
 showScrubTime();scrubTime.hidden=false;
 hint.textContent='Turn the record to seek · Release to play'
};
lp.onpointermove=e=>{
 if(!scrub||e.pointerId!==scrub.id)return;
 const last=scrub.last,next=scrub.last=fingerAngle(e,scrub.box);
 if(last===null||next===null)return;
 // Unwrap each step so a finger can cross ±180° and turn several revolutions.
 const delta=(next-last+540)%360-180;
 angle=(angle+delta)%360;
 disk.style.transform='rotate('+angle+'deg)';
 scrub.target=lim(scrub.target+delta*1000/platterSpeed(),0,scrub.hold.duration-1);
 showScrubTime()
};
function dropScrub(){
 if(!scrub)return;
 const id=scrub.id;scrub=null;
 scrubTime.hidden=true;
 if(lp.hasPointerCapture(id))lp.releasePointerCapture(id)
}
function finishScrub(commit){
 if(!scrub)return;
 const {hold,target}=scrub;
 dropScrub();
 // A stationary finger or a cancelled drag should just resume the paused track.
 hold.release(commit&&Math.abs(target-hold.position)>=20?target:null)
}
lp.onpointerup=e=>{if(scrub?.id===e.pointerId)finishScrub(true)};
lp.onpointercancel=lp.onlostpointercapture=e=>{if(scrub?.id===e.pointerId)finishScrub(false)};
lp.oncontextmenu=e=>{if(scrub)e.preventDefault()};
window.addEventListener('blur',()=>finishScrub(false));
function showPick(){
 Array.from(list.children).forEach((li,i)=>li.firstChild.setAttribute('aria-current',String(i===pick)));
 link.hidden=!currentTrack();
 if(!currentTrack())return;
 link.textContent=currentTrack().stream?'Open track in Spotify':'Find track on Spotify';
 link.href=currentTrack().stream||searchURL(catalog[deckID],currentTrack().name);hand.setAttribute('aria-label','Cue groove '+trackNumber(currentTrack(),pick)+' · '+currentTrack().name+'. Drag the arm or use left and right keys.')
}
function chooseTrack(i){
 if(mode!=='listen')return;
 pick=lim(i,0,sideSongs().length-1);showPick();
 startTrack({byTrack:true})
}
function settings(){
 libraryAlbum=mode==='listen'?deckID:active;const r=catalog[libraryAlbum];
 tempFiles=[];$('#audioFiles').value='';$('#matchRows').replaceChildren();$('#fileHint').textContent='';
 $('#useFiles').hidden=true;$('#clearFiles').hidden=!bindings.has(r.key);
 $('#ownFiles').hidden=!r.sides.length;
 $('#fileStatus').textContent='Match files to '+r.title+' by song name or track number.';
 $('#connectError').hidden=!stream.error;$('#connectError').textContent=stream.error;
 refreshAccount();if(!sources.open)sources.showModal();sources.scrollTop=0
}
$('#connectShelf').onclick=$('#connectDeck').onclick=settings;
$('#privacy').onclick=()=>{settings();const info=sources.querySelector('details');info.open=true;info.scrollIntoView({block:'nearest'})};
$('#join').onclick=async()=>{
 if(!stream.connected){
  try{
   $('#join').disabled=true;
   await stream.signIn(stream.client,{key:catalog[libraryAlbum].key,deck:mode==='listen',side,pick});
  }catch(e){$('#connectError').hidden=false;$('#connectError').textContent=e.message;$('#join').disabled=false}
  return
 }
 if(mode==='listen')stopTrack();
 bindings.delete(catalog[libraryAlbum].key);sources.close();refreshAccount();
 if(mode==='listen')startTrack();else if(!stream.device)stream.connect()
};
$('#unlink').onclick=()=>{
 if(mode==='room'||!localMode())stopTrack();
 stream.disconnect();$('#connectError').hidden=true;
 if(mode==='listen'&&!localMode())setAudio('idle')
};
$('#pickFiles').onclick=()=>$('#audioFiles').click();
$('#audioFiles').onchange=e=>{
 tempFiles=Array.from(e.target.files);if(!tempFiles.length)return;
 const r=catalog[libraryAlbum],rows=$('#matchRows'),songs=r.sides.flat(),matches=matchAlbumFiles(r.sides,tempFiles);
 rows.replaceChildren();
 const titles=r.sides.flatMap((s,j)=>s.map((t,i)=>(r.sides.length>1?abc[j]:'')+trackNumber(t,i)+' · '+t.name));
 for(const file of tempFiles){
   const label=el('label'),select=el('select');label.textContent=file.name;
   select.add(new Option('Skip this file',''));
   titles.forEach((s,i)=>select.add(new Option(s,String(i))));
   const i=matches.indexOf(file);select.value=i>=0?String(i):'';
   label.append(select);rows.append(label)
 }
 $('#fileHint').textContent=matches.filter(Boolean).length+' of '+songs.length+' songs matched. Check the titles before playing.';
 $('#useFiles').hidden=false;
};
$('#useFiles').onclick=()=>{
 const r=catalog[libraryAlbum],allSongs=r.sides.flat(),files=allSongs.map(()=>null);
 for(const [i,s] of all('#matchRows select').entries()){
   if(!s.value)continue;
   if(files[+s.value]){$('#fileHint').textContent='Select just one file for each song.';return}
   files[+s.value]=tempFiles[i]
 }
 if(!files.some(Boolean)){$('#fileHint').textContent='Select a track for at least one file.';return}
 stopTrack();bindings.set(r.key,files);sources.close();refreshAccount();
 const first=allSongs[mode==='listen'&&files[allSongs.indexOf(currentTrack())]?allSongs.indexOf(currentTrack()):files.findIndex(Boolean)];
 const s=r.sides.findIndex(t=>t.includes(first)),p=r.sides[s].indexOf(first);
 if(mode==='room'){openDeck(libraryAlbum,{side:s,pick:p});return}
 side=s;pick=p;grooves(r);tracklist();startTrack()
};
$('#clearFiles').onclick=()=>{
 if(mode==='listen')stopTrack();bindings.delete(catalog[libraryAlbum].key);
 refreshAccount();sources.close();if(mode==='listen')setAudio('idle')
};
sources.onclose=()=>{tempFiles=[];$('#audioFiles').value='';$('#matchRows').replaceChildren()};
function tracklist(){
 const r=catalog[deckID];list.replaceChildren();sides.replaceChildren();
 const divided=r.sides.length>1;
 $('#flip').hidden=!divided;
 if(!divided)sides.textContent=r.spotify?'Spotify tracklist':'Tracklist';
 if(divided)r.sides.forEach((s,j)=>{
  let b=el('button');b.textContent=r.sides.length>2?abc[j]:'Side '+abc[j];b.setAttribute('aria-label','Side '+abc[j]);b.setAttribute('aria-pressed',String(side===j));b.onclick=()=>changeSide(j);sides.append(b)
 });
 sideSongs().forEach((tr,i)=>{
  const li=el('li'),b=el('button'),no=el('span'),nm=el('span');no.textContent=(divided?abc[side]:'')+trackNumber(tr,i);nm.textContent=tr.name;
  b.append(no,nm);b.insertAdjacentHTML('beforeend','<svg aria-hidden="true"><use href="#wave"/></svg>');
  b.setAttribute('aria-label',(canListen()?'Play ':'Select ')+tr.name);b.onclick=()=>chooseTrack(i);li.append(b);list.append(li)
 });
 if(divided){
  const next=abc[(side+1)%r.sides.length];
  $('#flip span').textContent=r.sides.length>2?'Side '+next:'Flip to '+next
 }
 showPick()
}
function viewInfo(){
 const r=catalog[deckID];$('#thumb').src=r.image;$('#thumb').alt=r.title+' album cover';$('#recordtitle').textContent=r.title;$('#performer').textContent=r.artist;$('#recordtitle').classList.toggle('long',r.title.length>35);
 const format=r.format??(r.key==='vinyl-2807'?'7″ single':r.key==='vinyl-2867'?'10″':r.sides.length>1?(r.sides.length===2?'LP':(r.sides.length/2)+' LP'):'');
 $('#year').textContent=[r.year,r.genre,format,r.key==='ella'?'Yellow vinyl':''].filter(Boolean).join(' · ');
 const note=$('#editionHint');
 note.textContent=[r.detail, r.review?'Exact pressing unconfirmed.':'',r.sides.length===1?(r.spotify?'Track order follows the digital release.':'The side break is unconfirmed.'):!r.sides.length?'This pressing is in our collection. Its track list is still unconfirmed.':''].filter(Boolean).join(' ');
 note.hidden=!note.textContent;
 $('#findAlbum').href=searchURL(r);
 $('#albumLink').hidden=!r.spotify;
 $('#artsrc').hidden=!r.source;
 $('#sidesrc').hidden=!r.edition;
 $('#connectDeck').hidden=!r.sides.length;
 $('#selectedTrack').hidden=!r.sides.length;
 $('#tracklist').hidden=!r.sides.length;
 $('#albumLink').href=r.spotify||searchURL(r);
 $('#albumLink').setAttribute('aria-label','Open '+r.spotifyName+' in Spotify');
 if(r.source)$('#artsrc').href=r.source;
 if(r.edition)$('#sidesrc').href=r.edition;

 tracklist()
}
function anim(target,frames,duration,easing='cubic-bezier(.22,.62,.22,1)'){
 if(low.matches||!target.animate)return Promise.resolve();
 return target.animate(frames,{duration,easing}).finished.catch(()=>{})
}
async function changeSide(next){
 if(up||next===side||!catalog[deckID].sides[next])return;
 const token=++session;resumeAfterLogin=false;up=true;stopTrack(catalog[deckID]);
 side=next;pick=0;tracklist();startTrack();
 await delay(410);if(token!==session)return;
 sound('lift');
 await anim(lp,[{transform:'perspective(900px) rotateY(0)'},{transform:'perspective(900px) translateY(-7%) rotateY(90deg) scale(1.09)'}],370,'ease-in');
 if(token!==session)return;
 angle=0;disk.style.transform='rotate(0)';grooves(catalog[deckID]);
 await anim(lp,[{transform:'perspective(900px) translateY(-7%) rotateY(-90deg) scale(1.09)'},{transform:'perspective(900px) rotateY(0)'}],460);
 if(token!==session)return;seatRecord()
}
function seatRecord(){
 up=false;
 if(cue){motor(true);lowerNeedle()}
 else if(shouldSpin())motor(true);
 else if(resumeAfterLogin&&stream.device)startTrack()
}
$('#flip').onclick=()=>changeSide((side+1)%catalog[deckID].sides.length);
function cleanFlights(){all('.lifted').forEach(n=>n.remove());lp.getAnimations().forEach(a=>a.cancel());lp.style.opacity='';$('#thumb').style.opacity='';armDrag=null;bed.classList.remove('dragging')}
async function openDeck(i,track=null,skipHistory=false){
 const fromRoom=mode==='room',token=++session;if(!skipHistory)resumeAfterLogin=false;
 let photo=fromRoom?sleeves[i].querySelector('img'):$('#thumb'),from=photo.getBoundingClientRect();
 const flying=fromRoom&&!low.matches&&from.width>0&&from.right>0&&from.left<innerWidth;
 cleanFlights();up=true;drag=null;stopTrack(!fromRoom&&!skipHistory?catalog[i]:null);mode='listen';deckID=i;sound('lift');motor(false);
 let r=catalog[i];if(!skipHistory){
 let url='#record/'+r.key;
 if(fromRoom)history.pushState({record:r.key},'',url);else history.replaceState({record:r.key},'',url)
 }
 side=track?.side??0;pick=track?.pick??0;
 room.hidden=true;listen.hidden=false;
 viewInfo();refreshAccount();setAudio('idle');
 if(!skipHistory)startTrack({byTrack:!!track,fromShelf:fromRoom});
 if(!fromRoom){
  await delay(350);if(token!==session)return;
  await anim(lp,[{transform:'scale(1)',opacity:1},{transform:'translate(-45%,-12%) scale(1.07)',opacity:0}],245,'ease-in');
  if(token!==session)return
 }
 angle=omega=0;disk.style.transform='rotate(0deg)';grooves(r);
 window.scrollTo(0,0);$('#thumb').style.opacity=flying?0:1;lp.style.opacity=0;
 let to=$('#thumb').getBoundingClientRect();
 if(fromRoom){
  anim($('#deckarea'),[{opacity:0,transform:'translateY(12%) scale(.91)'},{opacity:1,transform:'none'}],540);
  anim($('#jacket'),[{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],530)
 }
 if(flying){
  let img=el('img','lifted');img.src=r.image;img.alt='';Object.assign(img.style,{top:from.top+'px',left:from.left+'px',width:from.width+'px',height:from.width+'px'});document.body.append(img);
  await anim(img,[{transform:'none'},{transform:'translateY(-5%) rotate(-5deg) scale(1.045)',offset:.22},{transform:'translate('+(to.left-from.left)+'px,'+(to.top-from.top)+'px) scale('+to.width/from.width+')'}],625);
  img.remove()
 }else if(fromRoom)await delay(300);
 if(token!==session)return;$('#thumb').style.opacity=1;
 let target=lp.getBoundingClientRect(),origin=$('#thumb').getBoundingClientRect(),x=origin.x+origin.width/2-target.x-target.width/2,y=origin.y+origin.height/2-target.y-target.height/2;
 lp.style.opacity=1;
 await anim(lp,[{transform:'translate('+x+'px,'+y+'px) scale('+(origin.width/target.width)+') rotate(-30deg)',opacity:.1},{transform:'translate('+(x*.6)+'px,'+(y*.33-25)+'px) scale(.9) rotate(-17deg)',offset:.45,opacity:1},{transform:'translateY(-3%) scale(1.05) rotate(-6deg)',offset:.8},{transform:'none'}],630);
 if(token!==session)return;
 seatRecord();
 if(fromRoom&&!skipHistory)$('#back').focus({preventScroll:true})
}
function leaveDeck(noHistory=false){
 if(mode!=='listen')return;
 session++;up=false;resumeAfterLogin=false;cleanFlights();stopTrack();mode='room';listen.hidden=true;room.hidden=false;window.scrollTo(0,0);
 aim=pos=deckID;selected(deckID);refreshAccount();measure();rack.classList.remove('moving');
 anim($('.rack'),[{opacity:.07,transform:'scale(1.14)'},{opacity:1,transform:'none'}],540);
 $('#put').focus({preventScroll:true});if(!noHistory)history.replaceState(null,'',location.pathname+location.search)
}
// Spotify can add same-page history entries while loading tracks. Return
// directly to the shelf so one click also clears the record link.
$('#back').onclick=()=>leaveDeck();
$('#put').onclick=()=>openDeck(active);
let armDrag=null;
hand.onpointerdown=e=>{
 if(up||scrub)return;hand.setPointerCapture(e.pointerId);armDrag={id:e.pointerId,x:e.clientX,y:e.clientY,last:pick};bed.classList.add('dragging')
};
hand.onpointermove=e=>{
 if(!armDrag||armDrag.id!==e.pointerId)return;let box=bed.getBoundingClientRect(),x=(e.clientX-box.x)/box.width*1400,y=(e.clientY-box.y)/box.height*1000;
 let a=lim((Math.atan2(1200-x,y-230)-tipOffset)*180/PI,grooveAngle(0),grooveAngle(1));point(a);
 let n=catalog[deckID].sides[side].length;armDrag.last=0;while(armDrag.last<n-1&&a>=grooveAngle((armDrag.last+1)/n))armDrag.last++;
 Array.from(list.children).forEach((li,i)=>li.firstChild.setAttribute('aria-current',String(i===armDrag.last)))
};
hand.onpointerup=e=>{
 if(!armDrag)return;bed.classList.remove('dragging');let d=armDrag;armDrag=null;
 if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5){toggleAudio();showPick()}else chooseTrack(d.last)
};
hand.onpointercancel=()=>{armDrag=null;bed.classList.remove('dragging');showPick();point(turning?degree(pick):0);if(cue&&!up)lowerNeedle()};
hand.onkeydown=e=>{
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.stopPropagation();e.preventDefault();chooseTrack(pick+(e.key==='ArrowRight'?1:-1))}
};
hand.onclick=e=>{if(!e.detail&&!up)toggleAudio()};
const term=$('#term'),decade=$('#decade'),tiles=$('#tiles');
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,'');
Array.from(new Set(catalog.filter(a=>a.year).map(a=>Math.floor(a.year/10)*10))).sort().forEach(y=>decade.add(new Option(y+'s',String(y))));
const filters=['#available','#physical'];
 for (const id of filters)$(id).onclick=()=>{$(id).setAttribute('aria-pressed',String($(id).getAttribute('aria-pressed')!=='true'));search()};
 function search(){
 let needle=norm(term.value);tiles.replaceChildren();
 catalog.forEach((r,i)=>{
  if($('#available').getAttribute('aria-pressed')==='true'&&!r.spotify)return;
  if($('#physical').getAttribute('aria-pressed')==='true'&&r.sides.length<2)return;
  if(decade.value&&Math.floor(r.year/10)*10!==+decade.value)return;
  let found=norm([r.artist,r.title,r.year,r.genre].join(' ')).includes(needle),hit;
  if(!found){for(let j=0;j<r.sides.length;j++){let k=r.sides[j].findIndex(t=>norm(t.name).includes(needle));if(k!==-1){hit={side:j,pick:k};break}}}
  if(!found&&!hit)return;
  const b=el('button','tile'),im=el('img'),t=el('span'),p=el('small');im.loading='lazy';im.src=r.image;im.alt='';
  t.textContent=r.artist;p.textContent=hit?r.sides[hit.side][hit.pick].name:[r.title,r.year].filter(Boolean).join(' · ');b.append(im,t,p);
  if(!r.spotify){const tag=el('small','no-stream');tag.textContent='Search only';b.append(tag)}
  b.setAttribute('aria-current',String(i===(mode==='room'?active:deckID)));
  b.onclick=()=>{library.close();openDeck(i,hit)};tiles.append(b)
 });
 $('#filterSummary').textContent=tiles.children.length+' of '+N;$('#count').textContent=N;$('#nothing').hidden=tiles.children.length>0
}
term.oninput=decade.onchange=search;
term.onkeydown=e=>{if(e.key==='Enter'&&tiles.children.length===1){e.preventDefault();tiles.firstChild.click()}};
$('#openIndex').onclick=()=>{for(const id of filters)$(id).setAttribute('aria-pressed','false');term.value='';decade.value='';search();library.showModal();library.scrollTop=0};
$('#zoom').onclick=()=>{$('#big').src=catalog[deckID].image;$('#big').alt=catalog[deckID].title;art.showModal()};
for(let dialog of [library,art,sources]){dialog.querySelector('.close').onclick=()=>dialog.close();dialog.onclick=e=>{if(e.target===dialog){const d=dialog.getBoundingClientRect();if(e.clientX<d.left||e.clientX>d.right||e.clientY<d.top||e.clientY>d.bottom)dialog.close()}}}
document.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.target.closest('.mast')||e.ctrlKey||e.altKey||e.metaKey||library.open||art.open||sources.open||e.target.matches('input,select,iframe'))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1)}
 if(e.key==='Escape'&&mode==='listen')$('#back').click();
 if(e.key==='Enter'&&mode==='room'&&e.target===document.body)openDeck(active);
 if(e.key===' '&&mode==='listen'&&e.target===document.body){e.preventDefault();$('#motor').click()}
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&mode==='listen'&&turning&&!motorRAF)motorRAF=requestAnimationFrame(transport);
});
// The URL fragment identifies a record. Skipping navigation must leave it intact.
$('.skip').onclick=e=>{
 e.preventDefault();
 $('#main').focus({preventScroll:true});
 $('#main').scrollIntoView()
};
function route(){
 let parts=location.hash.slice(1).split('/'),i=catalog.findIndex(r=>r.key===parts[1]);
 if(parts[0]==='record'&&i>=0)openDeck(i,null,true);
 else if(parts[0]==='connect'){history.replaceState(null,'',location.pathname+location.search);settings()}
 else leaveDeck(true)
}
window.addEventListener('popstate',route);
new ResizeObserver(measure).observe(rack);
selected(0);measure();route();
stream.start().catch(()=>stream.fail('Could not connect to Spotify. Try again.')).finally(()=>{
 if(!stream.connected)guest.prepare()
});
window.addEventListener('pagehide',()=>{if(mode==='listen'){stopTrack();setAudio('idle')}});
})();
