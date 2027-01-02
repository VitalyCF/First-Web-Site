# kirshchenya.com

The personal portfolio runs on Astro, EmDash and Cloudflare Workers. Open `/admin` to edit Home, Experience, Work Journal, Projects and Outside Work. Published entries are imported on the next production build. Experience entries are ordered by ascending position. On `/cv` they start collapsed and expand independently. Printing and saving as PDF include every entry. The three editorial sections show recent publications first and support the original fragment links.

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

## Side A / Side B

The primary Worker serves the new site on `kirshchenya.com`. Side A has Experience, Work journal, Projects and Awards. Life at `/life` lists About me, Journal, Vinyl collection, Bookshelf and Beyond the Horizon. About me uses the homepage introduction and twelve photo stories identified in `sides/content.mjs`. New Outside Work entries go to Journal alongside the Copenhagen post. Original fragment links and `/side-projects` work. `/projects/physics` opens `/horizon`. The old `sides.kirshchenya.com` preview redirects public pages to the primary. API credentials are specific to their service and host.

### Research workspace

Edit the working draft, assumptions, tests, tasks and reading list in `sides/lab-data.js`. Keep task IDs stable for submitted notes. The public JSON at `/api/lab` and guide at `/horizon/agents.md` share the site's task definitions. Research takes place on the contributor's machine. The Worker accepts plain-text notes and HTTPS references for review.

Use **Research access** on `/horizon` with the private owner key. Under **Keys**, issue a separate named key per researcher or agent and save it when shown. Share only that key privately. The name is public on published submissions. Researchers can submit from the dialog or the agent API. Use **Review** to publish or hide a note. Revocation prevents further use of that key and preserves the submitted work. Secrets are kept in memory while the dialog is open. The Worker stores key digests and submissions at `horizon/workspace.json` in PHOTOS using conditional writes. The workspace holds up to 64 keys, 1,200 notes or 4 MiB. Plan an export and storage migration before hitting the cap. Rotate the owner key with a fresh 32-byte random base64url value, saving only its lowercase SHA-256 digest in `sides/lab-owner.js`. Never use the owner key as an agent credential.

### Life

Fly's activity order and hold times are in `sides/fly-routine.js`. Motion pauses while Life is hidden, and the same activity resumes after resizing. With reduced motion enabled, Fly stays asleep on the sofa and can still be selected to open his album.

The bookshelf has an independent editor. Use **Manage** on `/books` with the private bookshelf key. Titles, authors, years and notes become public on save, with no build required. The Worker stores the shelf and expiring owner session digests under `sides/` in the PHOTOS R2 bucket, outside the public media allowlist. Before the first save, the initial three titles come from the published journal. Edits use conditional writes to prevent silent overwrites between tabs. The owner cookie lasts up to 30 days.

Keep the key in a password manager. To rotate it, generate 32 random bytes, encode them as base64url without padding and store the result privately. Replace only the lowercase hexadecimal SHA-256 digest of that text (without a newline) in `sides/books-owner.js`. Publishing that change also invalidates existing bookshelf sessions. Never commit the key itself.

### Archive and publishing

Before the first cutover, the build captures the four public HTML pages from the old primary. The archive at `classic.kirshchenya.com` is read-only and excluded from indexing. Subsequent deployments carry its pages, styles, carousel, record player and catalogue forward from that host. Keep the shared fonts, covers and immutable R2 photos available. The original site code is at commit `914f396`.

The production build imports current public content from the four allowlisted `/api/portfolio-source/` views, rendered by EmDash without request cookies, credentials or preview parameters. Publishing stops if an import fails. Edit the primary via `/admin`, then run a production build to refresh the portfolio. Preserve the existing D1 data and passkeys. Do not reseed. Local builds use the repository HTML and local bindings only.

Run `npm test` and `npm run check:bundle` before publishing. For local testing after building, use `npx wrangler dev --local --local-upstream kirshchenya.com`. Use `classic.kirshchenya.com` for the archive. Only locally seeded photos are available there. After deployment `npm run check:live` checks the archive and media, and `npm run check:sides` verifies the main site, public APIs, CMS export and redirects.
