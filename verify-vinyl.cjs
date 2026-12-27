const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    for (const [width,height] of [[390,844],[844,390],[568,320],[320,568],[1440,900],[768,1024]]) {
      const page = await browser.newPage({viewport:{width,height}, hasTouch:true, isMobile:width<900});
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      page.on('response', r => {if(r.status()>=400)errors.push(r.url())});
      await page.route('**/*', route => {
        if (route.request().url().startsWith('http://127.0.0.1:4175/')) return route.continue();
        return route.abort();
      });
      page.setDefaultTimeout(7500);
      page.on('pageerror',err=>console.log('CHECK pageerror',err.message));
      await page.goto('http://127.0.0.1:4175/vinyl/');
      await page.waitForSelector('.sleeve img');
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(['alpine/arm.webp','alpine/deck.webp','alpine/room.webp'].map(url => {
          const image = new Image(); image.src = url; return image.decode();
        }));
      });
      const geom = await page.evaluate(() => {
        const box=s=>{const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();return [x,y,width,height].map(Math.round)};
        return ['#room','.record','#position','.player','#current','#put'].map(box);
      });
      console.log('CHECK layout',width, height, JSON.stringify(geom));
      const [room,sleeve,rail,deck,footer] = geom;
      assert.ok(sleeve[2]>76 && deck[2]>150);
      assert.ok(rail[1] >= sleeve[1]+sleeve[3]-2);
      assert.ok(rail[1]+rail[3]/2 < footer[1]);
      assert.ok(footer[1]+footer[3]<=height+1);
      if(height>width) assert.ok(rail[1]+rail[3]/2 < deck[1]+4);
      if(false){
      }
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rail[0]+rail[2]*p,y:rail[1]+rail[3]/2,id:1}]});
      const swipe = async (direction,length,spines=false) => {
        const {x,y,width:w,height:h}=await page.locator(spines?'.rack':'.record').boundingBox();
        const start=x+w*(spines?(direction===1?.84:.16):(direction===1?.69:.31));
        const top=y+h*(spines?.09:.48);
        const point = p=>[{x:start-direction*length*p,y:top,id:1}];
        const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
        await send('touchStart',point(0));
        for (const p of [.2,.45,.75,1]) await send('touchMove',point(p));
        await send('touchEnd',[]);
      };
      const expectSelected = async num => {
        await page.waitForFunction(n=>+document.querySelector('#jump').value===n&&!document.querySelector('.rack').classList.contains('moving'),num,{timeout:2500});
        assert.ok(!page.url().includes('#record/'));
        assert.equal(await page.locator('#platter').isVisible(),false);
      };
      const length = Math.min(sleeve[2]*1.05, width*.4);
      await swipe(1,length);
      await expectSelected(2);
      await swipe(-1,37);await expectSelected(1);
      await swipe(-1,length*.6,true);await expectSelected(121);
      await swipe(1,length*.6,true);await expectSelected(1);
      await swipe(1,37);await swipe(1,37);await expectSelected(3);
      await swipe(-1,length);await swipe(-1,length);await expectSelected(1);
      console.log('CHECK swipe one, reverse, spines, wrap and quick repeat passed',width);
      if (width===390 || width===1440) {
        const sampleRate=8000, frames=12*sampleRate, wave=Buffer.alloc(44+frames*2);
        wave.write("RIFF",0); wave.writeUInt32LE(wave.length-8,4); wave.write("WAVEfmt ",8);
        wave.writeUInt32LE(16,16); wave.writeUInt16LE(1,20); wave.writeUInt16LE(1,22);
        wave.writeUInt32LE(sampleRate,24); wave.writeUInt32LE(sampleRate*2,28);
        wave.writeUInt16LE(2,32); wave.writeUInt16LE(16,34); wave.write("data",36); wave.writeUInt32LE(frames*2,40);
        for(let i=0;i<frames;i++) wave.writeInt16LE(Math.round(400*Math.sin(440*2*Math.PI*i/sampleRate)),44+i*2);
        await page.waitForTimeout(380);
        await page.locator('#connectShelf').click();
        await page.waitForSelector('#sources',{timeout:2500});
        await page.locator('#audioFiles').setInputFiles({name:'01 UFO.wav',mimeType:'audio/wav',buffer:wave});
        await page.locator('#matchRows select').selectOption('0');
        await page.locator('#useFiles').click();
        await page.waitForTimeout(3000);
        console.log('CHECK file',await page.evaluate(()=>[location.hash, document.querySelector('#audio').currentTime, document.querySelector('#cueHint').textContent, document.querySelector('#sources').open]));
        await page.waitForFunction(()=>document.querySelector('#audio').currentTime>.18);
        await swipe(1,length);
        await page.waitForFunction(()=>+document.querySelector('#jump').value===2);
        assert.equal(await page.locator('#audio').evaluate(a=>a.paused), false);
        assert.ok(page.url().endsWith('#record/vinyl-2756'));
        await page.locator('#motor').click();
        await page.waitForFunction(()=>document.querySelector('#audio').paused);
        await page.locator('#motor').click();
        await page.waitForFunction(()=>!document.querySelector('#audio').paused);
        await page.locator('#back').click();
        await page.waitForFunction(()=>document.querySelector('#platter').hidden);
        console.log('CHECK Play, browse, pause, resume, eject passed at width', width);
      }
      await touch('touchStart',0);
      for (let i=1;i<=16;i++) await touch('touchMove',i/16);
      await touch('touchEnd');
      await page.waitForFunction(()=>+document.querySelector('#jump').value===121);
      await page.waitForTimeout(500);
      const rect=await page.locator('.record').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await page.waitForFunction(()=>!document.querySelector('#platter').hidden && !document.querySelector('#listen').classList.contains('placing'));
      assert.ok(page.url().includes('#record/'));
      assert.ok(await page.locator('.rack').isVisible());
      await page.waitForTimeout(250);
      console.log('CHECK unlinked notice',await page.locator('#playHint').textContent());
      await page.locator('#back').click();
      await page.waitForFunction(()=>document.querySelector('#platter').hidden);
      await page.locator('#openIndex').click();
      await page.locator('#term').fill('Olivia Dean');
      assert.ok(await page.locator('.tile').count()>=1);
      await page.locator('#collection .close').click();
      assert.deepEqual(errors,[]);
      console.log('CHECK rail, eject, search OK',width);
      await page.close();
    }
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});