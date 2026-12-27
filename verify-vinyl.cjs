const {chromium,webkit,devices}=require('playwright-core');
const url='http://127.0.0.1:4175/vinyl/';
const log=(...args)=>console.log('CHECK '+args.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '));
async function exercise(browser, options, name) {
  const page=await browser.newPage(options);
  const say=(...t)=>log(name,...t);
  const errors=new Set();
  page.on('pageerror',e=>say('page error',String(e).slice(0,120)));
  page.on('response',r=>{
    const host=new URL(r.url()).hostname;
    if(host==='open.spotify.com' && r.url().includes('/embed/'))say('Embed HTTP',r.status(),r.request().resourceType(),new URL(r.url()).pathname);
    if(r.status()>=400 && !errors.has(host)){errors.add(host);say('HTTP',host,r.status(),r.request().resourceType())}
  });
  page.on('console',m=>{if(m.text().startsWith('STATE'))say(m.text());else if(/notallowederror|autoplay policy|user gesture|user didn't interact/i.test(m.text()))say('Autoplay refused')});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.record');
  await page.evaluate(()=>{
    let at=performance.now();
    const report=(...args)=>console.log('STATE '+Math.round(performance.now()-at)+' '+args.join(' '));
    for(const key of ['select','mount','request','update','promptPlay','unavailable']){
      const original=GuestStream.prototype[key];
      GuestStream.prototype[key]=function(...args){
        let e=args[0];
        report(key,key==='request'?e:key==='update'?[e.isPaused,e.isBuffering,e.position,e.duration]:key==='select'?(args[1]?'album':'track'):'', 'ready='+this.ready,'gesture='+navigator.userActivation?.isActive);
        return original.apply(this,args)
      }
    }
    const arm=document.querySelector('#arm'),bed=document.querySelector('.bed'),room=document.querySelector('#listen');
    for(const ev of ['transitionstart','transitionend','transitioncancel'])arm.addEventListener(ev,e=>report(ev,e.propertyName));
    new MutationObserver(()=>report('flight',room.classList.contains('placing'))).observe(room,{attributes:true,attributeFilter:['class']});
    const request=GuestStream.prototype.request;
    GuestStream.prototype.request=function(method) {
      if(['play','restart','resume'].includes(method)){
        report('PLAY_CHECK',room.classList.contains('placing'),bed.classList.contains('cueing'),arm.getAnimations().length,arm.style.transform);
      }
      return request.call(this,method)
    }
    const hint=document.querySelector('#cueHint');
    new MutationObserver(()=>report(hint.textContent)).observe(hint,{childList:true});
  });
  await page.waitForSelector('#receiver iframe',{state:'attached',timeout:10000});
  await page.frameLocator('#receiver iframe').locator('button').first().waitFor({state:'attached',timeout:12000});
  await page.waitForTimeout(5000);
  await page.evaluate(({name})=>{
    if(name!=='Regular'){
      const st=document.createElement('style');st.textContent='#arm{transition-duration:.17s,.07s,.07s!important}';document.head.append(st);
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(frames, opts){return animate.call(this,frames,{...opts,duration:390})};
    }
    const play=GuestStream.prototype.play;
    let fire,elapsed=false;
    const time=name==='Regular'?2700:name==='Compact'?920:0;
    window.addEventListener('pointerup',()=>{ 
      console.log('STATE tap at '+performance.now());
      if(time)setTimeout(()=>{elapsed=true;console.log('STATE tap callback at '+performance.now()+' finished='+!!fire);if(fire)fire()},time);
    },{once:true,capture:true});
    GuestStream.prototype.play=function(...args){
      console.log('STATE contact at '+performance.now());
      if(!time||elapsed)play.apply(this,args);
      else fire=()=>play.apply(this,args)
    };
  },{name});
  await page.locator('.record').tap();
  await page.waitForTimeout(6500);
  say('outcome',await page.evaluate(()=>[document.querySelector('#cueHint').textContent,document.querySelector('#motor').dataset.on]));
  await page.close()
}
(async()=>{
  const browser=await webkit.launch({headless:true});
  try {for(const name of ['Compact','Natural'])await exercise(browser,{...devices['iPhone 13'],reducedMotion:'reduce'},name)} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});