const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    for (const [width,height] of [[390,844],[320,568],[844,390],[1440,900],[768,1024]]) {
      const page = await browser.newPage({viewport:{width,height}, hasTouch:true, isMobile:width<900});
      const errors = [];
      page.on('pageerror', err => errors.push(err.message));
      page.on('response', r => {if(r.status()>=400)errors.push(r.url())});
      await page.route('**/*', route => {
        if (route.request().url().startsWith('http://127.0.0.1:4175/')) return route.continue();
        return route.abort();
      });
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
      console.log(width, height, JSON.stringify(geom));
      const [room,sleeve,rail,deck,footer] = geom;
      assert.ok(sleeve[2]>85 && deck[2]>150);
      assert.ok(rail[1] >= sleeve[1]+sleeve[3]-2);
      assert.ok(rail[1]+rail[3]/2 < footer[1]);
      if(height>width) assert.ok(rail[1]+rail[3]/2 < deck[1]+4);
      if (width===390||width===1440) {
        const shot=await page.screenshot({type:'jpeg',quality:68});
        console.log('VIEW'+width+' '+shot.toString('base64')+' ENDVIEW');
      }
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:rail[0]+rail[2]*p,y:rail[1]+rail[3]/2,id:1}]});
      await touch('touchStart',0);
      for (let i=1;i<=16;i++) await touch('touchMove',i/16);
      await touch('touchEnd');
      await page.waitForFunction(()=>+document.querySelector('#jump').value===121);
      await page.locator('.record').tap();
      await page.waitForFunction(()=>!document.querySelector('#platter').hidden && !document.querySelector('#listen').classList.contains('placing'));
      assert.ok(page.url().includes('#record/'));
      assert.ok(await page.locator('.rack').isVisible());
      await page.locator('#back').tap();
      await page.waitForFunction(()=>document.querySelector('#platter').hidden);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});