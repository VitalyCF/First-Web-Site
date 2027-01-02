const {webkit, devices}=require('playwright-core');
const assert=require('node:assert/strict');
const url='https://kirshchenya.com/cv';
(async()=>{
  const browser=await webkit.launch();
  try {
    const p=await browser.newPage(devices['iPhone 14']);
    const errors=[];
    p.on('pageerror', e=>errors.push(e.message));
    p.setDefaultTimeout(12000);
    for(let i=0;i<30;i++) {
      const r=await p.goto(url);
      if(r.ok() && await p.locator('details.sd-job').count()===5) break;
      await p.waitForTimeout(5000);
    }
    const jobs=p.locator('details.sd-job');
    assert.equal(await jobs.count(),5);
    assert.equal(await p.locator('details.sd-job[open]').count(),0);
    const roles=await p.locator('#library').evaluate(el=>JSON.parse(el.textContent).data.cv);
    for(const [i,role] of roles.entries()){
      const summary=jobs.nth(i).locator('summary');
      const detail=jobs.nth(i).locator('.sd-prose');
      for(const field of ['date','title','company']) assert.ok((await summary.textContent()).includes(role[field]));
      assert.equal(await detail.isVisible(),false);
      await summary.tap();
      await detail.waitFor();
      assert.ok((await detail.innerText()).trim().length>0);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await summary.tap();
      await detail.waitFor({state:'hidden'});
    }
    console.log('RESULT Mobile WebKit verified all five initially collapsed roles, tap to open and close, text and responsive width');
    await jobs.first().locator('summary').tap();
    await jobs.nth(1).locator('summary').tap();
    assert.equal(await p.locator('details.sd-job[open]').count(),2);
    await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')));
    assert.equal(await p.locator('details.sd-job[open]').count(),5);
    await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
    assert.deepEqual(await jobs.evaluateAll(js=>js.map(j=>j.open)),[true,true,false,false,false]);
    await p.tap('.sd-index');
    await p.fill('.sd-search','Cisco');
    await p.tap('.sd-results [href="/cv/account-manager"]');
    await p.waitForURL(url+'/account-manager');
    assert.match(await p.locator('.sd-job-meta').innerText(),/Cisco/);
    await p.goto('https://kirshchenya.com/#story');
    await p.locator('.sd-job summary').first().waitFor();
    assert.equal(await p.locator('details.sd-job[open]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('RESULT Print restoration, search, shared links and old #story link verified');
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
