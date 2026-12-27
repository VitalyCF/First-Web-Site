import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import media from "../media.json" with { type: "json" };

const origin = "https://kirshchenya.com";
const pages = [
  ["/", "Kirshchenya"],
  ["/projects", "AI Wordcards"],
  ["/work-notes", "Work Journal"],
  ["/outside-work", "Outside Work"],
  ["/vinyl/", "<title>Vinyl"]
];

async function verify(path, checkResponse) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(origin + path, { signal: AbortSignal.timeout(15000) });
      assert.equal(response.status, 200, path);
      await checkResponse(response);
      return;
    } catch (error) {
      if (attempt === 4) throw new Error("Live verification failed for " + path, { cause: error });
      await delay(5000 * attempt);
    }
  }
}

for (const [path, heading] of pages) {
  await verify(path, async response => {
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
  });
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

console.log("Verified " + pages.length + " live pages and " + Object.keys(media).length + " published images.");
