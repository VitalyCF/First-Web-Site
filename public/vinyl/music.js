'use strict';
(()=>{
const $=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)), el=(tag,cls)=>{let n=document.createElement(tag);if(cls)n.className=cls;return n};
const N=catalog.length,PI=Math.PI,wrap=x=>((x%N)+N)%N,relative=d=>wrap(d+N/2)-N/2,low=matchMedia('(prefers-reduced-motion: reduce)'),lim=(n,a,b)=>Math.max(a,Math.min(n,b)),num=n=>String(n).padStart(2,'0');
const rack=$('.rack'), slot=$('#sleeves'), listen=$('#listen'), jump=$('#jump'), rail=$('#position');
const library=$('#collection'), art=$('#art'), platter=$('#platter');
let mode='room', deckID=0, side=0, pick=0, session=0, up=false, turning=false;
let angle=0, omega=0, motorRAF=0, motorClock=0, fx=false;
let trackingRail=false;
let active=-1, cursor=0, destination=0, frame=0, lastFrame=0, drag=null, hold=null;
const clamp=t=>lim(t,0,1);
function smooth(t){t=clamp(t);return t*t*(3-2*t)}

// Two physical sleeves, with a small look-ahead window for the 121 covers.
// The cabinet and its row of spines are fixed in the background.
const cover=el('button','record');
const peek=el('span','peek');
function jacket(){
 const face=el('span','sleeve'), image=el('img');
 image.alt='';image.draggable=false;
 face.append(image);cover.append(face);
 return {face,image,index:-1}
}
const front=jacket(), other=jacket();
front.face.append(peek);slot.append(cover);
const nearby=new Map();
function prepare(i){
 for(const step of [0,1,-1,2,-2,3,-3]){
  const index=wrap(i+step);
  if(nearby.has(index))continue;
  const image=new Image();
  if(Math.abs(step)>1)image.fetchPriority='low';
  image.src=catalog[index].image;
  nearby.set(index,image)
 }
 for(const index of nearby.keys())if(Math.abs(relative(index-i))>4)nearby.delete(index)
}
function show(face,i){
 if(face.index===i)return;
 face.index=i;face.image.src=catalog[i].image
}
function showChoice(){
 const loaded=mode==='listen', same=loaded&&deckID===active;
 peek.hidden=same||placing;
 $('#put').hidden=same;
 $('#back').hidden=!loaded;
 $('#emptyDeck').hidden=loaded;
 $('#needle').disabled=!loaded||!canListen();
 $('.record-info').hidden=!loaded;
 $('#nowPlaying').hidden=!loaded;
 $('#nowPlaying').textContent=loaded?catalog[deckID].title+' · Tracks':'';
 const record=catalog[active];
 const action=same?(canListen()?(canPause()?'Pause':'Play'):'Find on Spotify'):'Put on';
 cover.setAttribute('aria-label',action+' '+record.title+' by '+record.artist);
 $('#put').setAttribute('aria-label','Put on '+record.title+' by '+record.artist)
}
function selected(i){
 if(active===i)return;
 if(active>=0){revealSleeve();sound('click')}
 active=i;
 const r=catalog[i];
 $('#artist').textContent=r.artist;$('#album').textContent=r.title;
 $('#stamp').textContent=[r.year,r.genre].filter(Boolean).join(' · ');
 cover.classList.toggle('gold',r.key==='ella');
 showChoice();
 if(mode==='room')refreshAccount()
}
function pose(face,offset){
 const d=smooth(Math.abs(offset)),turn=Math.sin(d*PI/2)*Math.sign(offset);
 const depth=slot.clientWidth*(.36*d+.29*d*d), lift=4*d+2.5*Math.sin(d*PI);
 face.style.transform='translate3d('+42*turn+'%,'+(-lift)+'%,'+(-depth)+'px) rotateY('+79*turn+'deg) scale('+(1-.1*d)+')';
 face.style.setProperty('--shade',.34*d);
 face.style.opacity=1-smooth((d-.84)/.16)
}
let railIndex=-1;
function showRail(value){
 rail.style.setProperty('--index',clamp(value/(N-1)));
 // The ruler follows the finger even while the jackets are catching up.
 const i=Math.round(value);
 if(i===railIndex)return;
 railIndex=i;
 $('#currentNo').textContent=num(i+1);
 jump.value=i+1;
 jump.setAttribute('aria-valuetext',(i+1)+' of '+N+', '+catalog[i].artist+', '+catalog[i].title)
}
function paintShelf(value,free=false){
 cursor=value;
 const nearest=Math.round(value), index=wrap(nearest);
 const offset=low.matches?0:nearest-value;
 if(active!==index){
  if(Math.abs(destination-value)<4)prepare(index);
  selected(index)
 }
 if(!free)showRail(index);
 show(front,index);
 other.face.hidden=!offset;
 rack.classList.toggle('moving',!!offset);
 pose(front.face,offset);
 peek.style.translate=16*(1-smooth(Math.abs(offset)*4))+'% 0';
 if(offset){
  const step=-Math.sign(offset);
  show(other,wrap(nearest+step));
  pose(other.face,offset+step)
 }
}
function stopFrame(){
 if(frame)cancelAnimationFrame(frame);
 frame=0
}
function settle(i=destination){
 stopFrame();trackingRail=false;
 destination=wrap(Math.round(i));
 prepare(destination);paintShelf(destination);preparePreview()
}
// A single animation follows the latest finger position. A long jump catches
// up in time proportional to the logarithm of its distance, even on mobile.
function follow(now){
 frame=0;
 const dt=lim(now-lastFrame,0,45);lastFrame=now;
 const delta=destination-cursor, distance=Math.abs(delta);
 if(distance<.003||low.matches){
  if(drag?.rail)paintShelf(destination,true);else settle();
  return
 }
 const speed=Math.max(.45,distance*.25);
 const step=Math.min(speed,Math.max(dt/38,distance*(1-Math.exp(-dt/65))),distance*(1-Math.exp(-dt/32)));
 paintShelf(cursor+Math.sign(delta)*step,trackingRail);
 frame=requestAnimationFrame(follow)
}
function aimAt(value){
 destination=value;
 if(low.matches){if(drag?.rail)paintShelf(Math.round(value),true);else settle(value);return}
 if(!frame){lastFrame=performance.now();frame=requestAnimationFrame(follow)}
}
function focusAt(i){
 if(placing||drag)return;
 trackingRail=false;prepare(i);aimAt(Math.round(cursor+relative(i-wrap(cursor))))
}
function move(step){
 if(placing||drag)return;
 trackingRail=false;aimAt(Math.round(destination)+step)
}
function surprise(){
 focusAt(wrap(active+1+Math.floor(Math.random()*(N-1))))
}
function slide(x){
 const box=$('.rail').getBoundingClientRect();
 const value=clamp((x-box.left)/box.width)*(N-1);
 showRail(value);aimAt(value)
}
jump.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||placing||drag)return;
 e.preventDefault();stopFrame();
 cursor=active+(cursor-Math.round(cursor));
 trackingRail=true;drag={id:e.pointerId,rail:true};
 jump.setPointerCapture(e.pointerId);
 rail.classList.add('scrubbing');slide(e.clientX)
};
jump.onpointermove=e=>{if(drag?.rail&&drag.id===e.pointerId)slide(e.clientX)};
function releaseRail(e){
 if(!drag?.rail||(e&&drag.id!==e.pointerId))return;
 if(e?.type==='pointerup')slide(e.clientX);
 const id=drag.id;drag=null;
 rail.classList.remove('scrubbing');
 if(jump.hasPointerCapture(id))jump.releasePointerCapture(id);
 const index=Math.round(destination);
 prepare(index);showRail(index);aimAt(index)
}
jump.onpointerup=jump.onpointercancel=jump.onlostpointercapture=releaseRail;
jump.oninput=()=>{
 // Touch browsers can still emit native input using the entire hit area.
 // Keep its value aligned with the shorter scale between the two numbers.
 if(drag?.rail)jump.value=railIndex+1;
 else if(!drag&&!placing)settle(+jump.value-1)
};
jump.max=N;$('#shelfCount').textContent=N;$('#total').textContent=num(N);
let suppressClick=false;
rack.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||placing||drag||e.target.closest('#position,.browse'))return;
 // Keep the touch on its original button. Moving implicit capture from the
 // jacket to the rack would bubble lostpointercapture and cancel the swipe.
 const owner=e.target.closest('.record')||rack;
 owner.setPointerCapture(e.pointerId);
 suppressClick=false;
 drag={owner,id:e.pointerId,x:e.clientX,y:e.clientY,unit:lim(rack.clientWidth*.22,64,116)}
};
function dragJacket(e){
 if(!drag||drag.rail||drag.id!==e.pointerId)return;
 const dx=drag.x-e.clientX;
 if(!drag.moved){
  if(Math.abs(dx)<9||Math.abs(dx)<Math.abs(drag.y-e.clientY))return;
  stopFrame();
  suppressClick=drag.moved=true;
  // Consecutive swipes can arrive before the previous sleeve settles.
  drag.origin=Math.round(trackingRail||Math.abs(destination-cursor)>1?cursor:destination);
  trackingRail=false;
  drag.from=cursor
 }
 const offset=lim(dx/drag.unit,-1,1);
 destination=drag.origin+offset;
 paintShelf(drag.from+(drag.origin+Math.sign(offset)-drag.from)*Math.abs(offset))
}
rack.onpointermove=dragJacket;
function endDrag(e){
 if(!drag||drag.rail||(e&&drag.id!==e.pointerId))return;
 if(e?.type==='lostpointercapture'&&e.target!==drag.owner)return;
 const released=e?.type==='pointerup';
 if(released)dragJacket(e);
 const old=drag;drag=null;
 if(!old.moved){
   // A touchscreen may omit the synthetic click after horizontal browsing.
   // Use the trusted release once, and leave mouse and keyboard clicks alone.
   if(released&&old.owner===cover&&e.pointerType==='touch'){
     suppressClick=true;
     if(Math.hypot(e.clientX-old.x,e.clientY-old.y)<10)return putRecord()
   }
   if(preview!==active)preparePreview();
   return
 }
 const dx=released?old.x-e.clientX:0;
 aimAt(old.origin+(Math.abs(dx)>=old.unit*.25?Math.sign(dx):0))
}
rack.onpointerup=rack.onpointercancel=rack.onlostpointercapture=endDrag;
// Keep native keyboard focus visible, without painting a focus ring on a
// record touched or dragged by hand. This also covers focus after ejection.
listen.addEventListener('pointerdown',()=>listen.classList.add('pointer-input'),true);
document.addEventListener('keydown',()=>listen.classList.remove('pointer-input'),true);
$('.scene').oncontextmenu=e=>e.preventDefault();
function endHold(){clearTimeout(hold);hold=null}
all('[data-skip]').forEach(button=>{
 const step=Number(button.dataset.skip);
 let repeated=false;
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  repeated=false;button.setPointerCapture(e.pointerId);
  function repeat(){repeated=true;move(step);hold=setTimeout(repeat,175)}
  hold=setTimeout(repeat,330)
 };
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=endHold;
 button.onclick=e=>{if(!repeated||!e.detail)move(step)}
});
window.addEventListener('blur',()=>{endHold();releaseRail();endDrag()});
let wheelSum=0,lastWheel=0;
rack.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||drag||placing)return;
 const delta=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX;
 if(e.timeStamp-lastWheel>140||delta*wheelSum<0)wheelSum=0;
 lastWheel=e.timeStamp;wheelSum+=delta*(e.deltaMode===1?20:1);
 e.preventDefault();
 if(Math.abs(wheelSum)>=68){move(Math.sign(wheelSum));wheelSum=0}
},{passive:false});
$('#random').onclick=surprise;
const full=$('#expandRoom');
full.hidden=!document.fullscreenEnabled;
full.onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  else await document.documentElement.requestFullscreen()
 }catch{full.hidden=true}
};
document.addEventListener('fullscreenchange',()=>{
 full.title=document.fullscreenElement?'Exit full screen':'Full screen';
 full.setAttribute('aria-label',full.title)
});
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
// Pixel coordinates on the 1586 × 992 deck. The rubber mat is a circle
// seen in projection. Compute the arm sweep in its unprojected plane.
const deckWidth=1586, deckHeight=992, projection=.72, diameter=956;
const pivotX=1195, pivotY=194, dx=pivotX-630, dy=(404-pivotY)/projection;
const pivotRadius=Math.hypot(dx,dy);
// The needle sits a little left of the shaft in the arm artwork.
const armLength=.395*Math.hypot(103,1634), tipOffset=Math.atan2(103,1634);
function grooveAngle(fraction){
 const radius=(404-243*fraction)*diameter/840;
 const offset=Math.acos((pivotRadius**2+armLength**2-radius**2)/(2*pivotRadius*armLength));
 return (Math.atan2(dx,dy)-offset-tipOffset)*180/PI
}
function degree(i){return grooveAngle((i+.5)/Math.max(1,sideSongs().length))}
const armPose=a=>'scaleY('+projection+') rotate('+a+'deg)';
function point(a){
 const z=a*PI/180+tipOffset;
 arm.style.transform=armPose(a);
 hand.style.left=100*(pivotX-armLength*Math.sin(z))/deckWidth+'%';
 hand.style.top=100*(pivotY+projection*armLength*Math.cos(z))/deckHeight+'%'
}
function motor(on){
 bed.classList.toggle('shifting',on&&turning&&!cue);
 turning=on;$('.player').classList.toggle('on',on);
 if(!armDrag)point(on?degree(pick):0);
 if(!motorRAF)motorRAF=requestAnimationFrame(transport)
}
function grooves(r){
 const c=disk.querySelector('canvas').getContext('2d');c.clearRect(0,0,840,840);let n=sideSongs().length||7;
 for(let i=0;i<=n;i++){let radius=404-243*i/n;c.beginPath();c.arc(420,420,radius,0,PI*2);c.strokeStyle=r.key==='ella'?'#d1903573':'#09080aaa';c.lineWidth=3.25;c.stroke();c.strokeStyle='#ffddb855';c.lineWidth=.6;c.stroke()}
 disk.classList.toggle('gold',r.key==='ella');disk.style.setProperty('--label',r.label);
 disk.querySelector('.disc-label').style.color=['ella','metallica'].includes(r.key)?'#ffe3b1':'#19130f';
 disk.querySelector('.disc-label strong').textContent=r.key==='ella'?'Ella & Louis':r.artist;
 disk.querySelector('.disc-title').textContent=r.title;
 disk.querySelector('.disc-side').textContent=r.sides.length>1?abc[side]:'';
 disk.querySelector('.disc-rpm').textContent=platterSpeed()===270?'45':'';
 disk.querySelector('.disc-label strong').classList.toggle('compact',r.artist.length>20)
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
// Warm the WebKit Embed in advance. The needle drop is the only cue to play.
const prepareOnShelf=/AppleWebKit/.test(navigator.userAgent)&&(touchApple||!/Chrome|Chromium|Android/.test(navigator.userAgent));
// WebKit only forwards a tap to a cross-origin player for about a second.
// Schedule the sleeve and arm together so slow paints don't add a frame
// between each motion. Within a browser every jacket uses the same timing.
const flightMs=prepareOnShelf?565:1600;
const contactMs=flightMs+285;
let previewTimer,preview=-1,queued=null;
function discardPreview(){
 clearTimeout(previewTimer);
 if(queued)queued.stop();
 queued=null;preview=-1
}
function preparePreview(){
 clearTimeout(previewTimer);
 if(!prepareOnShelf||placing)return;
 if(mode==='listen'&&active===deckID){discardPreview();return}
 // Wait for browsing to stop. Scrubbing through a stack never mounts a
 // player for each passing jacket, or changes the music on the turntable.
 function preparePlayer(){
   if(drag||frame||placing||stream.connected)return;
   const r=catalog[active];
   if(!r.spotify||bindings.has(r.key)){
     discardPreview();
     if(mode==='room')guest.stop();
     return
   }
   let player=guest;
   if(mode==='listen'){
     // Keep the sounding record intact. Only the settled jacket gets a
     // silent second controller, which is revealed in place on selection.
     if(!guest.api)return;
     if(!queued)queued=receiver($('#queued'));
     queued.api=guest.api;player=queued
   }
   preview=active;
   player.panel.inert=true;
   player.select(r.sides[0][0],touchApple&&!r.byTrack?r:null);
 }
 if(mode==='room'&&!guest.api&&!location.hash)preparePlayer();
 else previewTimer=setTimeout(preparePlayer,250)
}
let advanceTask,cue=null,shelfStart=false,scrub=null,ignoreVinylClick=false;
function albumPosition(record,uri){
 for(let side=0;side<record.sides.length;side++){
   const pick=record.sides[side].findIndex(song=>GuestStream.uri(song.stream)===uri);
   if(pick!==-1)return {side,pick}
 }
 return null
}
function receiver(panel){
 const player=new GuestStream(panel,(...event)=>{if(player===guest)guestEvent(...event)});
 return player
}
let guest=receiver($('#receiver'));
// On the first visit WebKit needs an actual player to receive the tap.
// The shelf is still browsable while it loads. Never hold a jacket back
// indefinitely if Spotify is offline.
let opening;
function revealSleeve(){
 if(!opening)return;
 clearTimeout(opening);opening=null;guest.onReady=null;
 cover.hidden=$('#put').disabled=$('#emptyDeck').disabled=false;
 $('#put span').textContent='Put it on';
 if(!low.matches&&mode==='room'&&active===0){
   cover.animate([{transform:'translateY(-4%) scale(.88) rotateY(-35deg)',opacity:.3},{transform:'none',opacity:1}],{duration:320,easing:'ease-out'})
 }
}
function guestEvent(state,reason,uri){
 if(state==='error')revealSleeve();
 if(mode!=='listen'||!catalog[deckID].spotify||!guestMode())return;
 // A late event from the previous source must never complete the new cue.
 if(cue&&state==='error'){
   activeSong=cue.song;cancelCue()
 }else if(cue||up){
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
}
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
 playButton.disabled=state==='cueing'&&shelfStart;
 showChoice();
 if(state!=='cueing'&&state!=='loading'&&state!=='tap')shelfStart=false;
 // Set touch-action before the first finger lands, even at 0:00.
 lp.classList.toggle('playable',state==='playing'||(state==='loading'&&guestMode()&&!guest.album));
 lp.title=state==='playing'?'Hold and turn the record to seek. Release to play.':'';
 const offline=state==='error'&&guestMode();
 const notice=$('#playHint');
 notice.textContent=!enabled?'No preview · Search Spotify or use your files':offline?'Spotify unavailable · Try Play again':'';
 notice.hidden=!notice.textContent;
 const find=$('#findAlbum');
 find.hidden=enabled&&!offline;
 find.href=offline?currentTrack().stream:searchURL(rec);
 find.textContent=offline?'Open in Spotify':'Find on Spotify';
 listen.classList.toggle('search-only',!enabled);
 playButton.hidden=!enabled;
 lp.disabled=hand.disabled=!enabled;
 if(!enabled){
   lp.setAttribute('aria-label','Vinyl record');lp.setAttribute('aria-pressed','false');
   hint.textContent='No matching Spotify album for this edition.';
   hint.classList.remove('alert');motor(false);return
 }
 const running=canPause();
 const label=running?'Pause':state==='paused'?'Resume':state==='ended'?'Replay':'Play';
 playButton.lastElementChild.textContent=playButton.disabled?'Cueing…':label;playButton.dataset.on=String(running);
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
 clearTimeout(cue?.timer);
 cue?.motion?.cancel();
 cue=null;bed.classList.remove('cueing');bed.classList.remove('handling')
}
function playOnContact(request){
 if(request!==cue||armDrag||up||!request.landed||request.timer)return;
 cue=null;bed.classList.remove('handling');playTrack(request)
}
async function lowerNeedle(){
 const request=cue;
 // Follow the actual CSS sweep and drop, including interrupted or reduced motion.
 if(request.motion){
   try{await request.motion.finished}catch{return}
 }else if(!low.matches){
   bed.classList.add('cueing');
   await Promise.allSettled(arm.getAnimations().map(a=>a.finished));
   if(request!==cue||armDrag)return;
   bed.classList.remove('cueing');
   await Promise.allSettled(arm.getAnimations().map(a=>a.finished));
   // CSS finished promises run just before the final transitionend event.
   // Return to the event loop so the landing frame is visible first.
   await delay(0);
   if(request!==cue||armDrag)return
 }
 request.landed=true;playOnContact(request)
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
 // During placement or descent, retarget the cue without starting audio.
 if(turning&&!cue&&!up){playTrack(request);return}
 if(cue)cancelCue();
 cue=request;
 setAudio('cueing');
 if(guestMode()){
   guest.panel.inert=true;
   guest.select(song,album)
 }else if(stream.connected&&!localMode())stream.activate();
 if(request!==cue)return;
 if(!up)lowerNeedle()
}
function playTrack({song,resume,album}){
 activeSong=song;
 if(localMode()){
   const r=catalog[deckID],file=bindings.get(r.key)[r.sides.flat().indexOf(song)];
   localPlay(song,file,resume);return
 }
 if(!stream.connected){
   guest.panel.inert=false;
   guest.play(song,resume,album);return
 }
 if(resume)stream.resume(sideSongs().slice(pick));else stream.play(sideSongs().slice(pick))
}
function toggleAudio(){
 if(mode!=='listen'||!canListen()||scrub)return;
 clearTimeout(advanceTask);
 if(cue){
   if(shelfStart)return;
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
function anim(target,frames,duration,easing='cubic-bezier(.22,.62,.22,1)',startTime){
 if(low.matches||!target.animate)return Promise.resolve();
 const motion=target.animate(frames,{duration,easing});
 if(startTime!=null)motion.startTime=startTime;
 return motion.finished.catch(()=>{})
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
let placing=false,departing=null;
// Only the picture of the previous pressing remains while the arm parks.
// The new disc can start sliding out immediately, even during a swap.
function liftPrevious(){
 if(low.matches||platter.hidden||!platter.getBoundingClientRect().width)return;
 const old=departing=el('span','departing');
 old.setAttribute('aria-hidden','true');
 const face=disk.cloneNode(true);
 face.removeAttribute('id');
 face.querySelector('canvas').getContext('2d').drawImage(disk.querySelector('canvas'),0,0);
 old.append(face,el('span','glints'));
 bed.append(old);
 anim(old,[{opacity:1,translate:'0 0',offset:0},{opacity:1,translate:'0 0',offset:.68},
   {opacity:0,translate:'0 -14%',scale:1.06}],flightMs*.6,'linear').then(()=>{
   old.remove();
   if(departing===old)departing=null
 })
}
function cleanFlights(){
 departing?.remove();departing=null;
 for(const target of [platter,lp,cover])target.getAnimations().forEach(a=>a.cancel());
 armDrag=null;bed.classList.remove('dragging');
 placing=false;listen.classList.remove('placing')
}
function setPlacing(value){
 placing=value;
 listen.classList.toggle('placing',value);
 jump.disabled=value;cover.disabled=value;
 showChoice()
}
// Move the actual record out of the selected jacket and onto the spindle.
// All distances use the live bounding boxes, including the stacked phone layout.
async function transfer(returning=false,previousArm=null){
 const a=slot.getBoundingClientRect(), b=platter.getBoundingClientRect();
 if(low.matches||!a.width||!b.width)return;
 const x=a.x+a.width/2, y=a.y+a.height/2;
 const dx=x-b.x-b.width/2, dy=y-b.y-b.height/2;
 const size=a.width*.975, ratio=size/b.width;
 const exit=Math.min(size*1.05,window.innerWidth-x-size*.53);
 const shift=exit-size*1.05;
 const path=[], sleevePath=[];
 const samples=50;
 for(let j=0;j<=samples;j++){
  const t=returning?1-j/samples:j/samples;
  const draw=smooth(t/.46), fly=smooth((t-.39)/.61), tilt=smooth((t-.32)/.56);
  const sx=shift*draw*(1-fly);
  const px=(dx+size*.16*(1-draw)+exit*draw)*(1-fly);
  const py=dy*(1-fly)-size*(.17*smooth(t/.48)*(1-fly)+.34*Math.sin(fly*PI));
  const scale=ratio+(1-ratio)*fly;
  // Orthographic tilt of a flat disc, without creating a 3D surface.
  const projected=scale*Math.cos(Math.acos(projection)*tilt);
  path.push({transform:'translate('+px+'px,'+py+'px) scale('+scale+','+projected+') rotate('+(-9*Math.sin(t*PI))+'deg)',zIndex:t<.44?2:t>.96?3:8});
  sleevePath.push({translate:sx+'px 0'})
 }
 const ms=returning?780:flightMs;
 const startTime=document.timeline?.currentTime;
 if(!returning&&prepareOnShelf&&cue){
  const request=cue,home=armPose(0),groove=armPose(degree(pick));
  bed.classList.add('handling');
  request.motion=arm.animate([
    {transform:previousArm||home,scale:1,offset:0,easing:'ease-in-out'},
    {transform:home,scale:.98,offset:.24},
    {transform:home,scale:.98,offset:ms/contactMs,easing:'ease-in-out'},
    {transform:groove,scale:.98,offset:1-80/contactMs,easing:'ease-out'},
    {transform:groove,scale:1,offset:1}
  ],{duration:contactMs});
  if(startTime!=null)request.motion.startTime=startTime;
  // Keep the command in the original tap's timer. Neither the timer nor
  // animation completion alone can start playback. Eject cancels both.
  if(guestMode())request.timer=setTimeout(()=>{
   request.timer=null;playOnContact(request)
  },925)
 }
 await Promise.all([anim(cover,sleevePath,ms,'linear',startTime),anim(platter,path,ms,'linear',startTime)])
}
async function openDeck(i,track=null,skipHistory=false){
 const fromRoom=mode==='room', token=++session;
 revealSleeve();
 const previousArm=fromRoom?null:arm.style.transform;
 if(!skipHistory)resumeAfterLogin=false;
 endHold();releaseRail();endDrag();cleanFlights();
 clearTimeout(previewTimer);
 up=true;
 // Reuse the prepared source only for the chosen sleeve.
 const prepared=!skipHistory&&preview===i&&!stream.connected&&!bindings.has(catalog[i].key);
 stopTrack(prepared&&fromRoom?catalog[i]:null);
 if(prepared&&queued){
   // Moving an iframe to another DOM parent reloads it and loses the tap.
   guest.panel.id='queued';guest=queued;queued=null;
   guest.panel.id='receiver'
 }
 discardPreview();
 mode='listen';deckID=i;settle(i);setPlacing(true);
 const r=catalog[i];
 if(!skipHistory){
  const url='#record/'+r.key;
  if(fromRoom)history.pushState({record:r.key},'',url);
  else history.replaceState({record:r.key},'',url)
 }
 side=track?.side??0;pick=track?.pick??0;
 viewInfo();refreshAccount();setAudio('idle');
 if(!skipHistory)startTrack({byTrack:!!track,fromShelf:true});
 // Deep links show a seated record without starting playback.
 if(!skipHistory){
  window.scrollTo(0,0)
 }
 if(!fromRoom&&!skipHistory)liftPrevious();
 sound('lift');angle=omega=0;disk.style.transform='rotate(0deg)';grooves(r);
 platter.hidden=false;
 if(!skipHistory)await transfer(false,previousArm);
 if(token!==session)return;
 setPlacing(false);seatRecord()
}
async function leaveDeck(noHistory=false){
 if(mode!=='listen')return;
 const token=++session,returning=!placing&&!noHistory;
 endHold();releaseRail();endDrag();cleanFlights();
 up=false;resumeAfterLogin=false;discardPreview();stopTrack();
 if(!noHistory)history.replaceState(null,'',location.pathname+location.search);
 mode='room';setPlacing(true);refreshAccount();
 $('#motor').hidden=true;$('#findAlbum').hidden=true;$('#playHint').hidden=true;
 listen.classList.remove('search-only');
 if(returning){
  await delay(350);if(token!==session)return;
  if(active===deckID)await transfer(true);
  else await anim(lp,[{opacity:1},{transform:'translateY(-12%)',opacity:0}],230);
  if(token!==session)return
 }
 platter.hidden=true;setPlacing(false);preparePreview();
 if(!noHistory)cover.focus({preventScroll:true})
}
function putRecord(){
 if(opening||placing||drag)return;
 settle();
 if(mode==='listen'&&active===deckID){
  if(canListen())return toggleAudio();
  return $('#findAlbum').click()
 }
 return openDeck(active)
}
$('#back').onclick=()=>leaveDeck();
$('#put').onclick=$('#emptyDeck').onclick=putRecord;
cover.onclick=e=>{if(!suppressClick||!e.detail)return putRecord()};
$('#nowPlaying').onclick=e=>{
 e.preventDefault();$('.record-info').scrollIntoView({block:'start',behavior:low.matches?'instant':'smooth'})
};
all('[data-deck]').forEach(button=>button.onclick=()=>openDeck(wrap(deckID+Number(button.dataset.deck))));
let armDrag=null;
hand.onpointerdown=e=>{
 if(mode!=='listen'||up||scrub||(cue&&shelfStart))return;hand.setPointerCapture(e.pointerId);armDrag={id:e.pointerId,x:e.clientX,y:e.clientY,last:pick};bed.classList.add('dragging')
};
hand.onpointermove=e=>{
 if(!armDrag||armDrag.id!==e.pointerId)return;
 const box=bed.getBoundingClientRect();
 const x=(e.clientX-box.x)/box.width*deckWidth,y=(e.clientY-box.y)/box.height*deckHeight;
 let a=lim((Math.atan2(pivotX-x,(y-pivotY)/projection)-tipOffset)*180/PI,grooveAngle(0),grooveAngle(1));point(a);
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
  b.setAttribute('aria-current',String(i===active));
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
 if(e.key==='Escape'&&mode==='listen'&&!document.fullscreenElement)$('#back').click();
 if(e.key==='Enter'&&e.target===document.body)putRecord();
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
if(prepareOnShelf&&!location.hash&&catalog[0].spotify&&!stream.connected){
 cover.hidden=$('#put').disabled=$('#emptyDeck').disabled=true;
 $('#put span').textContent='Loading…';
 guest.onReady=revealSleeve;
 opening=setTimeout(revealSleeve,5500)
}
settle(0);point(0);route();
stream.start().catch(()=>stream.fail('Could not connect to Spotify. Try again.')).finally(()=>{
 if(!stream.connected)guest.prepare()
});
window.addEventListener('pagehide',()=>{
 discardPreview();
 if(mode==='listen'){stopTrack();setAudio('idle')}
});
window.addEventListener('pageshow',e=>{if(e.persisted)preparePreview()});
})();

