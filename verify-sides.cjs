const { webkit, devices } = require('playwright-core');
const assert = require('node:assert/strict');
const origin = 'https://sides.kirshchenya.com';
(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage(devices['iPhone 14']);
    page.setDefaultTimeout(15000);
    const errors = [];
    const cancelledByEmbed = new Set();
    const spotifyReports = [];
    // Only observe the event types sent to the public host by Spotify's embed.
    await page.addInitScript(() => {
      if (location.hostname !== 'sides.kirshchenya.com') return;
      window.embedEvents = [];
      window.addEventListener('message', (e) => {
        if (e.origin !== 'https://open.spotify.com') return;
        let item = e.data;
        if (typeof item === 'string') {
          try {
            item = JSON.parse(item);
          } catch {
            return;
          }
        }
        if (typeof item?.type === 'string') window.embedEvents.push(item.type);
      });
    });
    page.on('pageerror', (e) => {
      console.log('DIAGNOSTIC', new URL(page.url()).pathname, e.message.slice(0, 200));
      if (
        page.url().startsWith(origin + '/vinyl/') &&
        /spotify\.com\/.*due to access control checks/.test(e.message)
      )
        spotifyReports.push(e.message);
      else errors.push(e.message);
    });
    page.on('requestfailed', (req) => {
      const host = new URL(req.url()).hostname;
      if (host.endsWith('.spotify.com')) {
        const from = new URL(req.frame().url()).hostname;
        const reason = req.failure()?.errorText;
        console.log('DIAGNOSTIC network', host, from, reason?.slice(0, 200));
        if (from === 'open.spotify.com' && reason?.includes('cancelled')) cancelledByEmbed.add(host);
      }
    });
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (
        url.hostname === 'apresolve.spotify.com' ||
        (url.hostname === 'open.spotify.com' && response.request().resourceType() === 'document')
      ) {
        console.log(
          'DIAGNOSTIC response',
          url.hostname,
          response.status(),
          response.headers()['access-control-allow-origin'],
        );
      }
    });
    page.on('response', (resp) => {
      if (resp.url().startsWith(origin) && resp.status() >= 400) errors.push(resp.status() + ' ' + resp.url());
    });
    await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.sd-tracks a');
    const lib = await page.evaluate(() => JSON.parse(document.getElementById('library').textContent));
    console.log(
      'RESULT counts',
      lib.data.cv.length,
      lib.data.work.length,
      lib.data.projects.length,
      lib.data.life.length,
      Object.keys(lib.photos).length,
      lib.records.length,
    );
    assert.equal(await page.locator('.sd-tracks a').count(), 4);
    await page.tap('.sd-tracks [data-go="projects"]');
    assert.equal(await page.locator('.sd-reader a.sd-row').count(), lib.data.projects.length);
    await page.tap('.sd-back');
    await page.waitForURL(origin + '/');
    await page.waitForFunction(() => document.querySelector('.sd-black img').naturalWidth > 0);
    await page.tap('.sd-record');
    await page.waitForURL(origin + '/life');
    await page.waitForTimeout(1100);
    assert.deepEqual(
      await page.locator('.sd-tracks a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))),
      ['/outside-work', '/vinyl/', '/books'],
    );
    await page.waitForFunction(() => document.querySelector('.sd-colour img').naturalWidth > 0);
    await page.locator('.sd-fly-stage').scrollIntoViewIfNeeded();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-fly="rest"]').getBoundingClientRect().width > 0 &&
        getComputedStyle(document.querySelector('[data-fly="rest"]')).opacity === '1',
      null,
      { timeout: 25000 },
    );
    await page.waitForTimeout(1100);
    const rect = await page.locator('.sd-dog').boundingBox();
    await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.waitForURL(origin + '/fly');
    await page.tap('.sd-next');
    assert.ok((await page.locator('.sd-pages').innerText()).includes('2/4'));
    await page.tap('.sd-back');
    await page.waitForURL(origin + '/life');
    await page.tap('.sd-tracks [data-go="books"]');
    await page.waitForSelector('.bk-book');
    const count = await page.locator('.bk-book').count();
    console.log('RESULT available books', count);
    assert.equal((await page.locator('.bk-manage').textContent()).trim(), 'Manage');
    await page.locator('.bk-book').first().tap();
    await page.waitForSelector('dialog[open]');
    assert.ok(page.url().startsWith(origin + '/books/'));
    assert.equal(await page.getByText('Edit book', { exact: true }).count(), 0);
    await page.tap('.bk-close');
    await page.waitForURL(origin + '/books');
    await page.tap('[aria-label="List view"]');
    assert.equal(await page.locator('.bk-item').count(), count);
    await page.tap('.sd-back');
    await page.waitForURL(origin + '/life');
    console.log(
      'RESULT iPhone WebKit passed both new record designs, project list, Fly tap, album, bookshelf and public read-only view',
    );
    await page.tap('.sd-tracks [data-go="life"]');
    await page.tap('.sd-reader [data-go="fly"]');
    await page.waitForFunction(() => document.querySelector('.sd-still')?.naturalWidth > 0);
    console.log('RESULT iPhone loaded Fly photo');
    await page.tap('.sd-light');
    await page.waitForURL(origin + '/fly');
    await page.tap('.sd-next');
    await page.tap('.sd-select [data-side="B"]');
    await page.tap('.sd-tracks a[href="/vinyl/"]');
    await page.waitForFunction(() => document.querySelector('#total')?.textContent === '121');
    await page
      .waitForFunction(() => window.embedEvents.some((t) => /ready|playback_update/i.test(t)), null, {
        timeout: 18000,
      })
      .catch(() => {});
    await page.waitForTimeout(1000);
    const types = await page.evaluate(() => [...new Set(window.embedEvents)]);
    console.log('RESULT Spotify embed event types', types);
    assert.ok(
      types.some((t) => /ready|playback_update/i.test(t)),
      'The Spotify player did not indicate readiness',
    );
    console.log(
      'RESULT vinyl room ready',
      await page.locator('#total').innerText(),
      page.frames().map((f) => new URL(f.url()).hostname),
    );
    await page.tap('a.return');
    await page.waitForURL(origin + '/life');
    await page.tap('.sd-index');
    await page.fill('.sd-search', 'Olivia Dean');
    await page.waitForSelector('a[href="/vinyl/#record/vinyl-2756"]');
    for (const msg of spotifyReports) {
      // Only a cancelled request from the external player may be classified
      // separately. An absent ready signal above or a host error fails the job.
      assert.ok(
        [...cancelledByEmbed].some((name) => msg.includes(name + '/')),
        msg,
      );
    }
    console.log('RESULT external iframe reports matching cancelled requests', spotifyReports.length);
    assert.deepEqual(errors, []);
    console.log('RESULT iPhone WebKit passed the album, both sides, search, vinyl, Fly and return links');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
