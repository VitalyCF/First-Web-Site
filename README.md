# kirshchenya.com

The personal portfolio runs on Astro, EmDash and Cloudflare Workers. Open `/admin` to edit Home, Experience, Work Journal, Projects and Outside Work. Publish an entry to make it visible. The Experience display order is ascending, with the first role expanded. The three editorial sections show recent publications first and support the original fragment links.

## Deploying

Cloudflare Workers Builds runs the tests on main and deploys with `npm run deploy`. Use Node 24.22.1 and `npm ci`. The deployment binds D1 for editorial content, KV for sessions, R2 for CMS uploads and the existing PHOTOS bucket. Before the owner registers the first passkey, the site serves its original pages and the setup flow requires the private initial setup credentials. Include the portfolio content when applying the seed. The initial setup guard stops applying once setup is complete. Do not reapply the seed over edited entries.

## Photos

The bucket is `kirshchenya-portfolio-media`. Only site-ready WebP files are uploaded, using the names listed in `media.json`. The original camera files and the published photo bytes are kept out of Git. Images have content-addressed names and immutable cache headers. Reverting a Git commit restores links to the prior image versions as long as the objects are retained.

For a new image, run `node scripts/prepare-photo.js /absolute/path/to/photo.webp`. Upload the resulting WebP from `media-upload/` to the bucket root, reference the printed URL in the relevant page, and commit the updated manifest and HTML. For a thumbnail, supply a separate file with a distinct descriptive name. Upload all new objects before merging their links. Wrangler for local development can use locally seeded R2 objects via the same bucket binding.

## Local checks

Run `npm test`, `npm run check:bundle` and `npm run dev` as needed. After deployment, `npm run check:live` verifies the main menu on all five pages, the Vinyl feature on Home, its absence from Outside Work, the link back home, the `/vinyl` redirect, all vinyl assets and all original image digests.

## Vinyl

The portfolio serves Vinyl from `public/vinyl/` at `/vinyl/`. Keep its main menu in sync with `src/components/Layout.astro` and the static pages in `src/content/`. The collection uses the portfolio theme and mobile menu from `/styles.css` and `/script.js`. Its own assets use relative paths. The room runs independently of the editorial database. Record links use `/vinyl/#record/<key>`.

Edit `public/vinyl/collection.js` to update the catalogue. Keep existing keys stable. The collection has 121 releases, 115 with a reference vinyl track order and six with a single ordered list. When adding a record, update both Home counts and the catalogue tests. Use `format` to label a single or EP and the optional track `number` to retain sleeve numbering for a split digital track such as B6a/B6b on La La Land. A list of length one in `sides` means the side break is unknown. Use `edition` to cite the reference pressing. Preserve the `byTrack` flag wherever the vinyl order differs from the Spotify album. For an unlinked release use an empty `spotify` value and omit per-song streams. Guests can search Spotify and pair local files.

Only optimized sleeve assets belong in the site. Keep camera files, personal inventory links, audio, login credentials and local playback sessions out of source control. The portfolio guest player uses Spotify Embed. Premium sign-in is disabled on this host pending a confirmed callback for this domain. Run `npm test` and `npm run check:bundle` after changes.

## Side A / Side B preview

The same Cloudflare Worker serves a separate public, noindex preview on `sides.kirshchenya.com`. It selects the new portfolio only on that hostname. Use `/` for work, `/life` for personal stories and interests, and `/vinyl/` for the collection. Old anchors and direct article paths work on the preview. Keep editing published material on the original site. The preview exposes neither EmDash nor private journal endpoints. All projects live on Side A at `/projects`. The old `/side-projects` links still resolve. On Side B, Fly opens `/fly` and the third track opens `/books`.

The preview reserves a place for Physics research at `/projects/physics`. When the project is ready, publish it with the slug `physics` in Projects. The next preview import uses the published article in place of the temporary illustration.

Fly's activity order and hold times are in `sides/fly-routine.js`. Motion pauses while Life is hidden, and the same activity resumes after resizing. With reduced motion enabled, Fly stays asleep on the sofa and can still be selected to open his album.

The bookshelf has an independent editor. Use **Manage** on `/books` with the private bookshelf key. Titles, authors, years and notes become public on save, with no build required. The preview Worker stores the shelf and expiring owner session digests under `sides/` in the PHOTOS R2 bucket, outside the public media allowlist. Before the first save, the initial three titles come from the published journal. Edits use conditional writes to prevent silent overwrites between tabs. The owner cookie lasts up to 30 days.

Keep the key in a password manager. To rotate it, generate 32 random bytes, encode them as base64url without padding and store the result privately. Replace only the lowercase hexadecimal SHA-256 digest of that text (without a newline) in `sides/books-owner.js`. Publishing that change also invalidates existing bookshelf sessions. Never commit the key itself.

The deploy command checks for a conflicting hostname before registering a custom domain and imports the four public portfolio pages at build time. Changes in EmDash appear in the preview on the next deployment. An unavailable or incompatible public source produces a warning and uses the repository pages. Local builds use these pages by default. Run `SIDES_LIVE=1 node sides/build.mjs` to require a successful import. Published photos still come from the registered R2 objects. The record art, Fly illustrations, fonts and generated audio belong to the preview. The record room uses the existing catalogue and player.

Run `npm test` and `npm run check:bundle` before publishing. For local testing after building, run `npx wrangler dev --local --local-upstream sides.kirshchenya.com` and open its local URL. Only locally seeded photos are available there. The deploy pipeline checks the original site and then runs `npm run check:sides` over HTTPS.
