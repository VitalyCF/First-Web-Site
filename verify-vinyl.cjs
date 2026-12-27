const {chromium,webkit,devices}=require('playwright-core');
const url='https://kirshchenya.com/vinyl/';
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
    const order=window.order=[];
    window.discs=[];
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames, options){
      if(this.id==='platter') {
        window.discs.push(options.duration);
        report('incoming', options.duration,document.querySelector('#spinning .disc-title').textContent);
      }
      return animate.call(this,frames,options);
    };
    for(const ev of ['transitionstart','transitionend','transitioncancel'])arm.addEventListener(ev,e=>{
      report(ev,e.propertyName);
      if(ev==='transitionend'&&!room.classList.contains('placing')){
        if(e.propertyName==='transform')order.push('sweep');
        if(e.propertyName==='scale'&&!bed.classList.contains('cueing')&&order.at(-1)==='sweep')order.push('drop');
      }
    });
    let wasFlying=false;
    new MutationObserver(()=>{
      const now=room.classList.contains('placing');
      if(!wasFlying&&now)order.push('flight');
      if(wasFlying&&!now)order.push('land');
      wasFlying=now;
    }).observe(room,{attributes:true,attributeFilter:['class']});
    new MutationObserver(()=>report('flight',room.classList.contains('placing'))).observe(room,{attributes:true,attributeFilter:['class']});
    const request=GuestStream.prototype.request;
    GuestStream.prototype.request=function(method) {
      if(['play','restart','resume'].includes(method)){
        order.push(room.classList.contains('placing')||bed.classList.contains('cueing')||arm.getAnimations().length?'early':'play');
        report('PLAY_CHECK',room.classList.contains('placing'),bed.classList.contains('cueing'),arm.getAnimations().length,arm.style.transform);
      }
      return request.call(this,method)
    }
    const hint=document.querySelector('#cueHint');
    new MutationObserver(()=>report(hint.textContent)).observe(hint,{childList:true});
  });
  if(name.endsWith('iPhone')){
  await page.waitForSelector('#receiver iframe',{state:'attached',timeout:10000});
  await page.frameLocator('#receiver iframe').locator('button').first().waitFor({state:'attached',timeout:12000});
  await page.waitForTimeout(4400);
  }
  say('before',await page.evaluate(()=>[location.hash,document.querySelector('#jump').value,document.querySelector('#platter').hidden]));
  await page.locator('.record').tap();
  await page.waitForTimeout(450);
  await page.evaluate(()=>{ document.querySelector('#vinyl').click(); document.querySelector('#motor').click(); });
  try{await page.waitForFunction(()=>document.querySelector('#motor').dataset.on==='true' || document.querySelector('#listen').classList.contains('needs-tap') || document.querySelector('#cueHint').classList.contains('alert'),null,{timeout:15500})}catch{}
  await page.waitForTimeout(750);
  say('final',await page.evaluate(()=>({hint:document.querySelector('#cueHint').textContent, iframe:document.querySelector('#receiver iframe')?.getAttribute('allow'), button:document.querySelector('#motor span').textContent,frame:document.querySelector('#receiver iframe')?.clientWidth})));
  await page.waitForTimeout(2500);
  say('first play',await page.evaluate(()=>[location.hash,document.querySelector('.player').classList.contains('on'),document.querySelector('#playHint').textContent]));
  if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true'))){
    say('testing fallback');
    await page.locator('.play-retry').tap({timeout:8000});
    await page.waitForTimeout(2800);
    if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true')))throw Error('First song stalled');
  }

  await page.locator('[data-skip="1"]').tap();
  await page.waitForTimeout(4900);
  say('queued',await page.evaluate(()=>[document.querySelector('#receiver iframe')?.clientWidth,document.querySelector('#queued iframe')?.clientWidth]));
  await page.locator('.record').tap();
  await page.waitForTimeout(8100);
  say('second disc',await page.evaluate(()=>[location.hash,document.querySelector('#cueHint').textContent,document.querySelector('#motor').dataset.on,document.querySelector('#playHint').textContent]));

  if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true'))&&name.startsWith('WebKit')){
    say('testing second fallback');
    await page.locator('.play-retry').tap({timeout:8000});
    await page.waitForTimeout(3300);
  }
  if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true')))throw Error('Second song stalled');
  const flights=await page.evaluate(()=>window.discs);
  if(JSON.stringify(flights)!=='[1600,1600]')throw Error('Nonuniform flights '+flights);
  const order=await page.evaluate(()=>window.order);
  say('verified order',order);
  const pairs=order.join(',').split('flight,').slice(1);
  if(pairs.length!==2||!pairs.every(p=>p.startsWith('land,sweep,drop,play')&&!p.includes('early')))throw Error('Unexpected playback order '+JSON.stringify(order));
  const measure=()=>page.evaluate(()=>['.rack','.player','#position'].map(sel=>{
    const r=document.querySelector(sel).getBoundingClientRect();return [r.width,r.height];
  }));
  const before=await measure();
  await page.locator('#sides').evaluate(el=>el.scrollIntoView({block:'center'}));
  await page.waitForTimeout(500);
  if(!await page.evaluate(()=>window.scrollY>0))throw Error('Could not scroll to the track list');
  if(JSON.stringify(before)!==JSON.stringify(await measure()))throw Error('Furniture resized during scroll');
  say('verified order and sizes',before);
  await page.close()
}
(async()=>{
  const fs=require('node:fs/promises');
  const assert=require('node:assert/strict');
  for(const name of ['music.js','room.css','guest.js']){
    const file=await fs.readFile('public/vinyl/'+name);
    let ok=false;
    for(let i=0;i<24;i++){
      const r=await fetch(url+name);
      if(r.ok && Buffer.from(await r.arrayBuffer()).equals(file)){ok=true;break}
      await new Promise(resolve=>setTimeout(resolve,5000));
    }
    assert.ok(ok,name);
    log('release file OK',name)
  }
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {await Promise.all([exercise(browser,{...devices['iPhone 13']},'Chrome+iPhone'),exercise(browser,{hasTouch:true,viewport:{width:1440,height:900}},'Desktop')])} finally{await browser.close()}
  const safari=await webkit.launch({headless:true});
  try {await exercise(safari,{...devices['iPhone 13']},'WebKit+iPhone')}finally{await safari.close()}
})().catch(err=>{console.error(err);process.exitCode=1});