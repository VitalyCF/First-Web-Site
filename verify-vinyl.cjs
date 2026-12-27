const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');
(async () => {
  const site='https://kirshchenya.com/vinyl/';
  for (const name of ['music.js','room.css','collection.js','alpine/arm.webp','alpine/deck.webp','alpine/room.webp']) {
    const response=await fetch(site+name);
    assert.equal(response.status,200,name);
    const expected=await fs.readFile('public/vinyl/'+name);
    assert.ok(Buffer.from(await response.arrayBuffer()).equals(expected),name);
    console.log('Checked published bytes:',name);
  }
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    for(const [width,height] of [[390,844],[1440,900]]){
      const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:width===390});
      const errors = [];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{
        if (r.url().startsWith(site) && r.status()>=400) errors.push(new URL(r.url()).pathname);
        if (r.url().includes('open.spotify.com/embed/iframe-api/')) console.log('Spotify Embed API HTTP', r.status());
      });
      const response=await page.goto(site.slice(0,-1),{waitUntil:'domcontentloaded'});
      assert.equal(response.status(),200);
      assert.equal(page.url(),site);
      await page.waitForSelector('.sleeve img');
      const rail=page.locator('#jump');
      assert.equal(await rail.getAttribute('max'),'121');
      const box=await rail.boundingBox();
      await page.touchscreen.tap(box.x+box.width-.85,box.y+box.height/2);
      await page.waitForFunction(()=>+document.querySelector('#jump').value===121);
      await page.locator('#openIndex').tap();
      await page.locator('#term').fill('Olivia Dean');
      assert.ok(await page.locator('.tile').count()>=1);
      await page.locator('#collection .close').tap();
      await page.goto('about:blank');
      await page.goto(site+'#record/vinyl-2756',{waitUntil:'domcontentloaded'});
      await page.waitForSelector('#vinyl');
      assert.equal(await page.locator('#recordtitle').textContent(),'Messy');
      assert.ok(await page.locator('.record').isVisible());
      assert.ok(await page.locator('#tracklist li').count()>1);
      assert.ok(await page.locator('#arm').evaluate(el=>el.complete&&el.naturalWidth>0));
      await page.locator('#back').tap();
      await page.waitForFunction(()=>document.querySelector('#platter').hidden);
      assert.deepEqual(errors,[]);
      console.log('Live redirect, catalogue, slider, search, shared link, tracklist and eject passed',width,height);
      await page.close();
    }
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
