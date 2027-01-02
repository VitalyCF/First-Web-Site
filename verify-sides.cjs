const { webkit, devices } = require('playwright-core');
const assert = require('node:assert/strict');
const origin = 'https://kirshchenya.com';
const classic = 'https://classic.kirshchenya.com';
const preview = 'https://sides.kirshchenya.com';
(async () => {
  const b = await webkit.launch();
  try {
    const p = await b.newPage(devices['iPhone 14']);
    p.setDefaultTimeout(18000);
    const errors = [];
    const spotify = [];
    p.on('pageerror', e => {
      if (/spclient\.spotify\.com\/gabo-receiver-service\/public\/v3\/events due to access control checks/.test(e.message)) {
        console.log('Third-party Spotify telemetry blocked in WebKit');
        return;
      }
      console.log('PAGE ERROR',e.message);
      errors.push(e.message);
    });
    p.on('response', r => {
      if (r.url().startsWith('https://open.spotify.com/embed/') && r.ok()) spotify.push(r.url().split('?')[0]);
      if ([origin,classic,preview].includes(new URL(r.url()).origin) && r.status() >= 400) {
        console.log('HTTP ERROR',r.status(),r.url());errors.push(r.status() + ' ' + r.url());
      }
    });
    const check = async selector=>{
      await p.locator(selector).first().waitFor();
      await p.evaluate(()=>document.fonts.ready);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),p.url());
    };
    await p.goto(origin+'/');
    await check('.sd-tracks a');
    assert.equal(await p.locator('.sd-tracks a').count(),4);
    await p.tap('.sd-tracks a[href="/projects"]');
    await check('.sd-reader .sd-row');
    assert.equal(await p.locator('.sd-reader .sd-row').count(),4);
    await p.tap('.sd-select [data-side="B"]');
    await p.waitForURL(origin+'/life');
    const order=await p.locator('.sd-tracks a').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
    assert.deepEqual(order,['/about','/journal','/vinyl/','/books','/horizon']);
    await check('.sd-dog');
    console.log('RESULT Work, projects, Fly and five Life tracks on iPhone WebKit passed',order);
    await p.tap('.sd-tracks [href="/about"]');
    await check('.sd-album .sd-row');
    assert.equal(await p.locator('.sd-album .sd-row').count(),12);
    await p.tap('.sd-album [href="/outside-work/anna"]');
    await check('img.sd-still');
    await p.waitForFunction(()=>document.querySelector('img.sd-still')?.naturalWidth>0);
    await p.tap('.sd-back');
    await p.waitForURL(origin+'/about');
    await p.tap('.sd-back');
    await p.waitForURL(origin+'/life');
    await p.tap('.sd-tracks [href="/journal"]');
    await check('.sd-post');
    assert.equal(await p.locator('.sd-post').count(),1);
    await p.waitForFunction(()=>document.querySelector('.sd-post img')?.naturalWidth>0);
    await p.tap('.sd-post');
    await p.waitForURL(origin+'/journal/amsterdam-without-vices');
    await check('.sd-prose');
    assert.match(await p.locator('.sd-reader').innerText(),/Copenhagen/);
    await p.goto(preview+'/outside-work#amsterdam-without-vices');
    await check('.sd-still');
    assert.equal(new URL(p.url()).origin,origin);
    assert.match(await p.locator('.sd-reader').innerText(),/Copenhagen/);
    console.log('RESULT 12 About stories and one Copenhagen Journal entry, original photos, Back, preview and fragment links passed');
    await p.goto(origin+'/projects/physics');
    await check('.sd-lab');
    assert.equal(p.url(),origin+'/horizon');
    await p.tap('.hl-access');
    await check('dialog[open] input[type="password"]');
    await p.tap('dialog .hl-close');
    await p.getByRole('button',{name:'Questions',exact:true}).tap();
    assert.equal(await p.locator('.sd-lab summary').count(),4);
    await p.locator('.sd-lab summary').first().tap();
    await check('details[open] .hl-text');
    await p.getByRole('button',{name:'Findings',exact:true}).tap();
    await check('.hl-panel button');
    await p.tap('.sd-index');
    await p.fill('.sd-search','Physics research');
    await p.tap('.sd-results [href="/horizon"]');
    await check('.sd-lab');
    console.log('RESULT Horizon working draft, questions, findings, sign-in dialog, search and old physics URL passed');
    await p.goto(origin+'/books');
    await check('.bk-book, .bk-item, .bk-search');
    await p.goto(origin+'/vinyl/');
    await check('#total');
    assert.match(await p.locator('#total').innerText(),/121/);
    await p.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).some(f=>f.src.startsWith('https://open.spotify.com/embed/')));
    await p.waitForTimeout(1200);
    assert.ok(spotify.some(url=>url.includes('/embed/iframe-api/')), 'Spotify Embed API');
    assert.ok(spotify.some(url=>url.includes('/embed/album/') || url.includes('/embed/track/')), 'Spotify recording widget');
    console.log('RESULT Spotify Embed API and recording widget responded successfully');
    await p.tap('a.return');
    await p.waitForURL(origin+'/life');
    console.log('RESULT Bookshelf, record player and Life return passed');
    await p.goto(classic+'/');
    await check('.about-copy');
    assert.equal(await p.locator('#vk-sides').count(),0);
    await p.goto(classic+'/outside-work#anna');
    await check('#anna[aria-hidden="false"]');
    await p.waitForFunction(()=>document.querySelector('#anna img')?.naturalWidth>0);
    await p.goto(classic+'/vinyl/');
    await check('#total');
    assert.match(await p.locator('#total').innerText(),/121/);
    console.log('RESULT Classic homepage, photo carousel and original vinyl player passed');
    assert.deepEqual(errors,[]);
  } finally {await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1;});
