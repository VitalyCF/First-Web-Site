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
  await page.addStyleTag({content: `
    .record-info{content-visibility:auto;contain-intrinsic-size:auto 860px}
    #room:before,#room:after,.cabinet,.bed:before,.record,#arm,#platter{will-change:transform}
    .browse button{backdrop-filter:none}
  `});
  await page.waitForTimeout(5000);
  await page.bringToFront();
  await page.evaluate(()=>{
    document.querySelector('.record').addEventListener('pointerup',()=>{
      const start=performance.now(),frames=[];
      function update(t){frames.push(Math.round(t-start));if(t-start<2600)requestAnimationFrame(update);else console.log('STATE frames',document.visibilityState,frames.length,frames.slice(0,20).join(','))}
      requestAnimationFrame(update)
    },{once:true});
  });
  say('before',await page.evaluate(()=>[location.hash,document.querySelector('#jump').value,document.querySelector('#platter').hidden]));
  await page.locator('.record').tap();
  try{await page.waitForFunction(()=>document.querySelector('#motor').dataset.on==='true' || document.querySelector('#listen').classList.contains('needs-tap') || document.querySelector('#cueHint').classList.contains('alert'),null,{timeout:15500})}catch{}
  await page.waitForTimeout(750);
  say('final',await page.evaluate(()=>({hint:document.querySelector('#cueHint').textContent, iframe:document.querySelector('#receiver iframe')?.getAttribute('allow'), button:document.querySelector('#motor span').textContent,frame:document.querySelector('#receiver iframe')?.clientWidth})));
  await page.close()
}
(async()=>{
  const browser=await webkit.launch({headless:true});
  try {for(const [name,opts] of [['iPhone',{...devices['iPhone 13']}],['iPhone2',{...devices['iPhone 13'],deviceScaleFactor:1}]])await exercise(browser,opts,name)} finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});