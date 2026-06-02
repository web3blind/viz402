# Release and npm publishing

This project can publish npm packages from a GitHub release.

## Current automation

The repository contains `.github/workflows/publish-npm.yml`.

It runs when:

- a GitHub release is published;
- or the workflow is started manually from GitHub Actions with `workflow_dispatch`.

The workflow:

1. checks out the repository;
2. installs dependencies with `npm ci`;
3. synchronizes package READMEs;
4. runs tests;
5. runs TypeScript typecheck;
6. builds packages;
7. publishes all workspaces to npm:
   - `@viz402/core`
   - `@viz402/server`
   - `@viz402/client`
   - `@viz402/express`

## Required GitHub secret

Automatic publishing needs an npm automation/granular token stored in GitHub Actions secrets:

```text
NPM_TOKEN
```

Recommended token settings:

- package/scope permission: read-write for `@viz402/*` or the `viz402` scope;
- 2FA bypass enabled for automation tokens, if npm account settings require 2FA;
- no unrelated organization/admin permissions.

Never commit the token and never paste it into public logs.

## Version rule

npm does not allow publishing the same package version twice.

Before creating a release that should update npm, bump package versions, for example from `0.1.0` to `0.1.1`, and commit the change.

## Suggested release flow

```bash
npm version 0.1.1 --workspaces --include-workspace-root false --no-git-tag-version
npm version 0.1.1 --no-workspaces --no-git-tag-version
node - <<'NODE'
const fs = require('fs');
for (const p of ['packages/client/package.json', 'packages/server/package.json', 'packages/express/package.json']) {
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies']) {
    if (!j[section]) continue;
    for (const name of Object.keys(j[section])) {
      if (name.startsWith('@viz402/')) j[section][name] = '0.1.1';
    }
  }
  fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
}
NODE
npm install
npm run sync:package-readmes
npm test
npm run typecheck
npm run build
git status --short
git add package.json package-lock.json packages/*/package.json packages/*/README.md docs/release.md
git commit -m "chore: release 0.1.1"
git push
```

Then create and publish a GitHub release for the same version tag, for example `v0.1.1`.

After the workflow finishes, verify npm:

```bash
npm dist-tag ls @viz402/core
npm dist-tag ls @viz402/server
npm dist-tag ls @viz402/client
npm dist-tag ls @viz402/express
```

## If publishing fails

Common reasons:

- `NPM_TOKEN` is missing or expired;
- package version already exists on npm;
- package scope permissions are too narrow;
- npm 2FA policy requires an automation/bypass token;
- tests/typecheck/build failed before publishing.

Fix the cause, bump versions if any package was already published, and rerun with a new release or manual workflow dispatch.
