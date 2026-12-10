# Continuous Integration

The initial CI workflow runs on Node.js 22 and executes `npm install` followed by `npm run build` (TypeScript project build plus Vite production bundle).

The first run stopped during Node setup because npm caching required a lockfile that did not yet exist. The cache dependency was removed so the next run can install the exact direct dependency versions pinned in `package.json`.

A committed `package-lock.json` is still a release-readiness requirement. Generate it with npm after the initial dependency set is confirmed, commit it, and then enable npm caching with `npm ci`.
