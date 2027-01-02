const { webkit, devices } = require('playwright-core');
const assert = require('node:assert/strict');
const origin = 'https://sides.kirshchenya.com';
(async () => {
  const browser = await webkit.launch();
  try {
    const page = await browser.newPage(devices['iPhone 14']);
    page.setDefaultTimeout(16000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('response', (resp) => {
      if (resp.url().startsWith(origin) && resp.status() >= 400) errors.push(resp.status() + ' ' + resp.url());
    });
    await page.goto(origin + '/projects');
    const projects = page.locator('.sd-reader a.sd-row');
    assert.equal(await projects.count(), 5);
    assert.equal(await projects.last().getAttribute('href'), '/projects/physics');
    await projects.last().tap();
    await page.waitForURL(origin + '/projects/physics');
    await page.reload();
    await page.waitForSelector('.sd-physics svg');
    assert.equal(await page.locator('.sd-physics figcaption').textContent(), 'Under construction');
    assert.ok(await page.locator('.sd-trace').evaluate((el) => el.getAnimations().length > 0));
    await page.tap('.sd-index');
    await page.fill('.sd-search', 'Physics research');
    await page.tap('.sd-results [href="/projects/physics"]');
    await page.waitForSelector('.sd-physics');
    console.log('RESULT Fifth project, search, illustration and shared URL pass in WebKit');
    await page.tap('.sd-select [data-side="B"]');
    await page.waitForURL(origin + '/life');
    await page.waitForTimeout(1200);
    assert.equal(
      await page.locator('#vk-sides').evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(250, 241, 227)',
    );
    assert.equal(await page.locator('.sd-tracks a').count(), 3);
    const dog = page.locator('.sd-dog');
    await page.locator('.sd-fly-stage').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('[data-fly="rest"]').getAttribute('opacity') === '1');
    await page.waitForTimeout(8500);
    assert.equal(await page.locator('[data-fly="rest"]').getAttribute('opacity'), '1');
    const r = await dog.boundingBox();
    assert.ok(r.width > 44 && r.height > 44);
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await page.waitForURL(origin + '/fly');
    await page.tap('.sd-back');
    await page.waitForURL(origin + '/life');
    assert.equal(await page.locator('[data-fly="rest"]').getAttribute('opacity'), '1');
    await page.tap('.sd-tracks a[href="/books"]');
    await page.waitForSelector('.bk-manage');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.tap('.sd-back');
    await page.waitForURL(origin + '/life');
    assert.equal(await page.locator('[data-fly="rest"]').getAttribute('opacity'), '1');
    await dog.tap();
    await page.waitForURL(origin + '/fly');
    assert.deepEqual(errors, []);
    console.log('RESULT Life theme, long nap, return from Fly album, bookshelf and reduced motion pass in WebKit');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
