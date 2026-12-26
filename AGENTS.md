# Personal site development

The authoritative published source is `main` in `VitalyCF/First-Web-Site`. Use the same repository in Codex Cloud and on the local Mac. Cloudflare Workers Builds deploys main after its checks. The live editorial content is hosted in EmDash on Cloudflare D1, with media in R2; it is not a second Git repository.

## Working in either environment

- Before starting a task, inspect `git status`, fetch origin, and compare the current checkout to `origin/main`. Fast-forward a clean main checkout with `git pull --ff-only`. For a task branch, incorporate current main safely; preserve existing local edits and never force/reset/stash them automatically. Stop and resolve conflicts explicitly rather than overriding another workspace.
- Keep unfinished changes local or in a review branch. When asked to publish changes, test the exact changes, commit only the intentional files, and push/merge the reviewed commit to main so both environments can retrieve it and Cloudflare can deploy it. Never publish merely to synchronize an unfinished edit. Do not force-push or rewrite main.
- Use Node 24.22.1 (`.node-version`), `npm ci`, `npm test`, and `npm run check:bundle`. Use local-only Cloudflare bindings for development and tests. Verify the deployed public routes with `npm run check:live` when possible after publishing.
- For new/editable posts, use the existing live CMS at https://kirshchenya.com/admin when authorized to publish. Do not overwrite or reseed its edited data, expose credentials, copy private database contents into Git, or use live write bindings for local development. A local development database is an isolated preview, not the live editorial source.
- Read README.md for existing media and vinyl workflows. Preserve record keys, optimized cover assets, rights restrictions, and Spotify's supported playback integration. Do not copy private original photographs, audio, configuration secrets, or user sessions into Git.

When finishing a task, state the commit/branch, tests, and whether it has been published. The next local or cloud task should begin from the latest published commit.
