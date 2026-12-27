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
  await page.evaluate(()=>{
    for(const ev of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','click','touchend']) document.addEventListener(ev,e=>console.log("STATE",ev,e.pointerId,e.detail,e.isPrimary,e.target.tagName,e.target.className,e.clientX,e.clientY),true)
  });
  await page.waitForTimeout(850);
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
  if(name==='Mouse')await page.locator('.record').click();
  else if(name==='CDP'){
    const p=finger(rect.x+rect.width/2);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:p});
    await page.waitForTimeout(80);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }else await page.locator('.record').tap();
  await page.waitForTimeout(700);
  say('after tap',page.url())
  if(!page.url().includes('#record/'))return await page.close()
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
  try {for(const name of ['Desktop','CDP','Mouse'])await exercise(browser,{hasTouch:true,viewport:{width:1440,height:900}},name)} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});