const {webkit,devices}=require('playwright-core');
const assert=require('node:assert/strict');
const origin='https://sides.kirshchenya.com';
(async()=>{
 const browser=await webkit.launch();
 try {
  const page=await browser.newPage(devices['iPhone 14']);
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',resp=>{if(resp.url().startsWith(origin)&&resp.status()>=400)errors.push(resp.status()+' '+resp.url())});
  await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.sd-tracks a');
  const lib=await page.evaluate(()=>JSON.parse(document.getElementById('library').textContent));
  console.log('RESULT counts',lib.data.cv.length,lib.data.work.length,lib.data.projects.length,lib.data.life.length,Object.keys(lib.photos).length,lib.records.length);
  assert.equal(await page.locator('.sd-tracks a').count(),4);
  await page.tap('.sd-record');
  await page.waitForURL(origin+'/life');
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('.sd-tracks a').count(),5);
  await page.tap('.sd-tracks [data-go="life"]');
  await page.tap('.sd-reader [data-go="fly"]');
  await page.waitForFunction(()=>document.querySelector('.sd-still')?.naturalWidth>0);
  console.log('RESULT iPhone loaded Fly photo');
  await page.tap('.sd-light');
  await page.waitForURL(origin+'/fly');
  await page.tap('.sd-next');
  await page.tap('.sd-select [data-side="B"]');
  await page.tap('.sd-tracks a[href="/vinyl/"]');
  await page.waitForFunction(()=>document.querySelector('#total')?.textContent==='121');
  await page.tap('a.return');
  await page.waitForURL(origin+'/life');
  await page.tap('.sd-index');
  await page.fill('.sd-search','Olivia Dean');
  await page.waitForSelector('a[href="/vinyl/#record/vinyl-2756"]');
  assert.deepEqual(errors,[]);
  console.log('RESULT iPhone WebKit passed the album, both sides, search, vinyl, Fly and return links');
 } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
