(async()=>{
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
    const hint=document.querySelector('#cueHint');
    new MutationObserver(()=>report(hint.textContent)).observe(hint,{childList:true});
  });
  await page.waitForSelector('#receiver iframe',{timeout:10000});
  await page.frameLocator('#receiver iframe').locator('button').first().waitFor({state:'attached',timeout:12000});
  await page.waitForTimeout(5000);
  say('before',await page.evaluate(()=>[location.hash,document.querySelector('#jump').value,document.querySelector('#platter').hidden]));
  await page.locator('.record').tap();
  try{await page.waitForFunction(()=>document.querySelector('#motor').dataset.on==='true' || document.querySelector('#listen').classList.contains('needs-tap') || document.querySelector('#cueHint').classList.contains('alert'),null,{timeout:15500})}catch{}
  await page.waitForTimeout(750);
  say('final',await page.evaluate(()=>({hint:document.querySelector('#cueHint').textContent, iframe:document.querySelector('#receiver iframe')?.getAttribute('allow'), button:document.querySelector('#motor span').textContent,frame:document.querySelector('#receiver iframe')?.clientWidth})));
  await page.waitForTimeout(2500);
  say('first play',await page.evaluate(()=>[location.hash,document.querySelector('.player').classList.contains('on'),document.querySelector('#playHint').textContent]));
  if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true')))throw Error('First disc did not start');
  const shot=await page.screenshot({type:'jpeg',quality:68});
  console.log('VIEW'+options.viewport.width+' '+shot.toString('base64')+' ENDVIEW');
  await page.locator('[data-skip="1"]').tap();
  await page.waitForTimeout(4900);
  say('queued',await page.evaluate(()=>[document.querySelector('#receiver iframe')?.clientWidth,document.querySelector('#queued iframe')?.clientWidth]));
  await page.locator('.record').tap();
  await page.waitForTimeout(5200);
  say('second disc',await page.evaluate(()=>[location.hash,document.querySelector('#cueHint').textContent,document.querySelector('#motor').dataset.on,document.querySelector('#playHint').textContent]));
  if(!(await page.locator('#motor').evaluate(b=>b.dataset.on==='true')))throw Error('Second disc did not start');
  await page.close()
}
await (async()=>{
  const browser=await webkit.launch({headless:true});
  try {await exercise(browser,{...devices['iPhone 13']},'WebKit+iPhone')} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
})();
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
    if(host==='open.spotify.com' && r.url().includes('/embed/'))say('Embed HTTP',r.status(),r.request().resourceType());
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
    const hint=document.querySelector('#cueHint');
    new MutationObserver(()=>report(hint.textContent)).observe(hint,{childList:true});
  });
  await page.waitForTimeout(1400);
  const cdp=await page.context().newCDPSession(page);
  const rect=await page.locator('.record').boundingBox();
  const finger=(x)=>[{x,y:rect.y+rect.height*.5,id:1}];
  async function swipe(direction,expected){
    const from = rect.x+rect.width*(direction===1?.7:.3);
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',finger(from));
    for (const p of [.2,.45,.75,1]) await send('touchMove',finger(from-direction*rect.width*.92*p));
    await send('touchEnd',[]);
    await page.waitForFunction(n=>+document.querySelector('#jump').value===n&&!document.querySelector('.rack').classList.contains('moving'),expected,{timeout:3500});
    if(page.url().includes('#record/'))throw Error('swipe activated player');
  }
  await swipe(1,2);
  await swipe(-1,1);
  say('two live swipes OK');
  await page.waitForTimeout(name==='iPhone-UA'?4700:800);
  await page.locator('.record').tap();
  try{await page.waitForFunction(()=>document.querySelector('#motor').dataset.on==='true' || document.querySelector('#listen').classList.contains('needs-tap') || document.querySelector('#cueHint').classList.contains('alert'),null,{timeout:15500})}catch{}
  await page.waitForTimeout(2500);
  say('final',await page.evaluate(()=>({hint:document.querySelector('#cueHint').textContent, iframe:document.querySelector('#receiver iframe')?.getAttribute('allow'), button:document.querySelector('#motor span').textContent,frame:document.querySelector('#receiver iframe')?.clientWidth})));
  const started=await page.evaluate(()=>document.querySelector('#motor').dataset.on==='true'&&location.hash==='#record/vinyl-2756');
  if(!started)throw Error('Spotify did not report progress after a sleeve tap');
  await page.close()
}
(async()=>{
  const assert=require('node:assert/strict');
  const fs=require('node:fs/promises');
  for(const name of ['music.js','room.css','index.html']){
    const r=await fetch(url+(name==='index.html'?'':name));
    assert.equal(r.status,200);
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(await fs.readFile('public/vinyl/'+name)),name);
    log('local bytes match',name)
  }
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {await exercise(browser,{...devices['iPhone 13']},'iPhone-UA');await exercise(browser,{hasTouch:true,viewport:{width:1440,height:900}},'Desktop')} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});