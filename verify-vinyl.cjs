const {webkit,chromium,devices}=require('playwright-core');
const assert=require('node:assert/strict');
const url='http://127.0.0.1:4175/vinyl/';
async function exercise(browser, profile, name, cold=false){
 const page=await browser.newPage(profile);
 const log=(...a)=>console.log('RESULT '+name+' '+a.join(' '));
 page.on('console',m=>{if(m.text().startsWith('CUE '))log(m.text())});
 page.on('pageerror',e=>log('error',e.message.slice(0,100)));
 try{
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const extra=name.includes('trim')?'#room *:not(iframe),#room:before,#room:after,.bed:before,.bed:after{filter:none!important;box-shadow:none!important;will-change:auto!important;backdrop-filter:none!important} #room:before,#room:after{will-change:auto!important}':'';
  const base=name.includes('plain')?'.scene-edge,#room:before,#room:after,.bed:before,.bed:after,.cabinet{display:none!important}.record-info{display:none!important}':'';
  if(extra||base)await page.addStyleTag({content:extra+base});
  await page.evaluate(()=>{
    document.querySelector('.record').addEventListener('pointerup',()=>{
      const start=performance.now(),frames=[];
      function update(){const t=performance.now()-start;frames.push(Math.round(t));if(t<1500)requestAnimationFrame(update);else console.log('CUE frames '+frames.length+' '+frames.slice(0,40).join(','))}
      requestAnimationFrame(update);
    });
  });
  await page.waitForSelector('.record');
  await page.evaluate(()=>{
    let at=performance.now(),flight,armMotion,dropped=false;
    const mark=(...args)=>console.log('CUE '+Math.round(performance.now()-at)+' '+args.join(' '));
    window.checks=[];
    const listen=document.querySelector('#listen'),arm=document.querySelector('#arm'),bed=document.querySelector('.bed');
    for(const ev of ['pointerup','touchend','click'])document.addEventListener(ev,e=>{
      if(!e.target.closest('.record'))return;
      if(ev==='pointerup'){at=performance.now();flight=armMotion=null;dropped=false}
      mark('tap',ev,e.isTrusted)
    },true);
    const animate=Element.prototype.animate;
    Element.prototype.animate=function(frames, opts){
      const a=animate.call(this,frames,opts);
      if(this.id==='platter'){flight=a;mark('flight',opts.duration);a.finished.then(()=>mark('land'))}
      if(this.id==='arm'){
        armMotion=a;mark('arm',opts.duration);
        const sweep=frames.at(-3),end=frames.at(-2);
        if(sweep.offset*opts.duration<550||sweep.transform===end.transform||end.transform!==frames.at(-1).transform||end.scale===1)window.error='bad path';
        a.finished.then(()=>{dropped=true;mark('contact')});
      }
      return a
    };
    arm.addEventListener('transitionend',e=>{if(e.propertyName==='scale'&&!bed.classList.contains('cueing')){dropped=true;mark('css contact')}});
    for(const method of ['request','update','promptPlay']){
      const original=GuestStream.prototype[method];
      GuestStream.prototype[method]=function(...args){
        if(method==='request'&&['play','resume','restart'].includes(args[0])){
          const ok=dropped&&flight?.playState==='finished'&&!listen.classList.contains('placing')&&!bed.classList.contains('cueing')&&!arm.getAnimations().length;
          window.checks.push(!!ok);mark('play',args[0],ok,'ready',this.ready,'flight',flight?.playState,'arm',armMotion?.playState);
        }
        if(method==='promptPlay')mark('blocked');
        if(method==='update'&&args[0].position>0&&!args[0].isPaused)mark('time',args[0].position);
        return original.apply(this,args)
      }
    }
  });
  const result=[];
  const measure=()=>page.evaluate(()=>['.rack','.player','#position','#card','#deckarea','#receiver iframe'].map(selector=>{
    const rect=document.querySelector(selector)?.getBoundingClientRect(),room=document.querySelector('#room').getBoundingClientRect();
    return rect?[rect.width,rect.height,rect.x,rect.y-room.y].map(n=>Math.round(n*10)):null;
  }));
  for (let n=1;n<=(name.startsWith('cpu')?2:1);n++){
    if(n===2){await page.locator('[data-skip="1"]').tap();await page.waitForTimeout(cold?700:3500)}
    else if(name.includes('iPhone')&&!cold){
      await page.frameLocator('#receiver iframe').locator('button').first().waitFor({state:'attached',timeout:16000});
      await page.waitForTimeout(3300)
    }
    await page.locator('.record').tap();
    await page.waitForTimeout(3600);
    const state=await page.evaluate(()=>[location.hash,document.querySelector('#motor').dataset.on,document.querySelector('#cueHint').textContent,document.querySelector('#playHint').hidden,document.querySelector('#receiver').matches(':focus')]);
    log('DISC',n,JSON.stringify(state));
    result.push(state[1]==='true'&&state[3]);
  }
  const [checks,error]=await page.evaluate(()=>[window.checks,window.error]);
  log('verified order and sizes',JSON.stringify(checks),error||'ok');
  assert.ok(!error&&checks.length>=1&&checks.every(Boolean));
  return result.every(Boolean)
 }finally{await page.close()}
}
(async()=>{
 const fs=require('node:fs/promises');
 for(const name of ['music.js','room.css','guest.js']){
   const file=await fs.readFile('public/vinyl/'+name);
   let ok=false;
   for(let i=0;i<24;i++){
     const r=await fetch(url+name);
     if(r.ok && Buffer.from(await r.arrayBuffer()).equals(file)){ok=true;break}
     await new Promise(resolve=>setTimeout(resolve,5000));
   }
   assert.ok(ok,name);console.log('RESULT release file OK',name)
 }
 const results=[];
 const safari=await webkit.launch({env:{...process.env, WEBKIT_DISABLE_COMPOSITING_MODE:'1'}});
 try{for(const [name,scale] of [['cpu-iPhone',3],['cpu-cold-iPhone',3]])results.push(await exercise(safari,{...devices['iPhone 13'],deviceScaleFactor:scale},name,name.includes('cold')))}finally{await safari.close()}
 const test=await webkit.launch();
 try{for(const [name,scale] of [['full-iPhone',3],['trim-iPhone',3],['plain-trim-iPhone',3],['retina-iPhone',2],['native-iPhone',1]])results.push(await exercise(test,{...devices['iPhone 13'],deviceScaleFactor:scale},name))}finally{await test.close()}
 console.log('RESULT autoplay',results);
})().catch(e=>{console.error(e);process.exitCode=1});
