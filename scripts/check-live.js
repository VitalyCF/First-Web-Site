import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { classicHost, host } from "../sides/routes.js";
import { classicFiles } from "../sides/classic.js";
import media from "../media.json" with { type: "json" };

const origin = "https://" + host;
const classic = "https://" + classicHost;
const pages = [
  ["/", "Kirshchenya"],
  ["/projects", "AI Wordcards"],
  ["/work-notes", "Work Journal"],
  ["/outside-work", "Outside Work"],
  ["/vinyl/", "<title>Vinyl"]
];

async function verify(path, checkResponse, base = origin) {
  // DNS and certificate provisioning may take a few minutes on first deploy.
  const retries = base === classic && path === "/" ? 26 : 4;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
      assert.equal(new URL(response.url).origin, base, path);
      assert.equal(response.status, 200, path);
      if (base === classic) assert.equal(response.headers.get("X-Portfolio-Archive"), "classic", path);
      await checkResponse(response);
      return;
    } catch (error) {
      if (attempt === retries) throw new Error("Live verification failed for " + base + path, { cause: error });
      await delay(Math.min(2000 * attempt, 12000));
    }
  }
}

for (const [path, heading] of pages) {
  await verify(path, async response => {
    assert.match(response.headers.get("X-Robots-Tag") ?? "", /noindex/);
    const html = await response.text();
    assert.ok(html.includes(heading), path);
    const nav = html.match(/<nav\b[^>]*id="nav"[^>]*>[\s\S]*?<\/nav>/)?.[0] ?? "";
    assert.match(nav, /<a\b[^>]*href="\/vinyl\/"[^>]*>Vinyl<\/a>/, path);
    if (path === "/") assert.match(html, /<strong>Vinyl<\/strong>/);
    if (path === "/outside-work") assert.doesNotMatch(html, /class="record-link"/);
    if (path === "/vinyl/") {
      assert.match(html, /<a class="brand" href="\/"/);
      assert.ok(html.includes('src="collection.js"'));
    }
  }, classic);
}
for (const path of classicFiles.keys()) {
  await verify(path, async response => {
    assert.match(response.headers.get("content-type"), path.endsWith(".js") ? /javascript/ : /css/);
    const text = await response.text();
    assert.ok(text.length > 200 && !text.includes('id="vk-sides"'), path);
  }, classic);
}

// Relative asset URLs require a trailing slash even when a visitor omits it.
await verify("/vinyl", async response => {
  assert.equal(new URL(response.url).pathname, "/vinyl/");
  assert.ok((await response.text()).includes("<title>Vinyl"));
});

const vinyl = new URL("../public/vinyl/", import.meta.url);
const files = (await readdir(vinyl, { recursive: true }))
  .filter(name => /\.(webp|svg|jpe?g|png|js|css|ttf)$/i.test(name));
for (let i = 0; i < files.length; i += 6) {
  await Promise.all(files.slice(i, i + 6).map(async name => {
    const expected = await readFile(new URL(name, vinyl));
    await verify("/vinyl/" + name, async response => {
      const actual = Buffer.from(await response.arrayBuffer());
      assert.ok(actual.equals(expected), "Stale or invalid vinyl asset " + name);
    });
  }));
}
console.log("Verified " + files.length + " vinyl assets including all covers.");

for (const [key, item] of Object.entries(media)) {
  await verify("/media/" + key, async response => {
    assert.equal(response.headers.get("Content-Type"), "image/webp", key);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, item.bytes, key);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), item.sha256, key);
  });
}

console.log("Verified " + pages.length + " archived pages and " + Object.keys(media).length + " published images.");
