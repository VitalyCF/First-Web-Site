const {webkit,devices}=require('playwright-core');
const url='http://127.0.0.1:4175/vinyl/';
async function test(browser,mode){
 const page=await browser.newPage(devices['iPhone 13']);
 const log=(...a)=>console.log('RESULT '+mode+' '+a.join(' '));
 page.on('console',m=>{if(m.text().startsWith('MEDIA '))log(m.text())});
 page.on('pageerror',e=>log('error',e.message.slice(0,100)));
 await page.addInitScript(()=>{
   if(top===window)return;
   for(const name of ['playing','pause','waiting'])document.addEventListener(name,e=>console.log('MEDIA '+name+' '+e.target.currentTime),true);
 });
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><button style="width:300px;height:80px">Put on record</button><div id="slot"></div>'}));
 try{
 await page.goto(url);
 await page.evaluate(mode=>{
   const uri=mode.includes('track')?'spotify:track:60Chx5sZxkUrADNOKaRU7h':'spotify:album:5YlBA1tCY0M8DDs75RB2LY';
   window.played=false;
   window.onSpotifyIframeApiReady=api=>api.createController(document.querySelector('#slot'),{uri,width:'100%',height:80},c=>{
     c.addListener('ready',()=>window.ok=true);
     c.addListener('playback_update',e=>{
       const {isPaused,position,duration}=e.data;
       if(!isPaused&&position>0)window.played=true;
       window.state=[isPaused,position,duration]
     });
     document.querySelector('button').addEventListener(mode.split('-')[0],()=>{
       let begin=performance.now();
       const go=()=>{console.log('MEDIA play at '+Math.round(performance.now()-begin)+'ms');c.play()};
       setTimeout(go,Number(mode.split('-')[1]))
     });
   });
   const s=document.createElement('script');s.src='https://open.spotify.com/embed/iframe-api/v1';document.head.appendChild(s)
 },mode);
 await page.waitForFunction(()=>window.ok,null,{timeout:16000});
 await page.locator('button').tap();
 await page.waitForTimeout(3500);
 log('playback',JSON.stringify(await page.evaluate(()=>[window.played,window.state])));
 }catch(e){log('failure',e.message.slice(0,130))}finally{await page.close()}
}
(async()=>{
 const browser=await webkit.launch();
 try{for(const group of [['pointerup-850','touchend-850','click-850'],['pointerup-970','touchend-970','click-970']])await Promise.all(group.map(mode=>test(browser,mode)))}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
