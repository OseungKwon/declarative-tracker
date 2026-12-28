# Changesets

Every change that should end up in the changelog gets a changeset file here.

```bash
pnpm changeset
```

Pick the bump (patch / minor / major) and write one line about the change. Commit the generated file with your change.

To prepare a release, run `pnpm changeset version` on a branch from `main` and open a version pull request. After it merges, create a `v<version>` tag on the merged commit and push the tag. The Release workflow checks that the tag matches `package.json` and points to a commit on `main`, runs the checks, and publishes to npm through Trusted Publishing.

CI checks every pull request: a change under `src/` must come with a changeset, and a version change in `package.json` must be exactly one step (patch, minor, or major) from `main`. Run `pnpm check:release` locally to see what CI will say.
