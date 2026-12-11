# Security Policy

## Supported version

The current `main` branch is the supported version of FolioWeave.

## Reporting a vulnerability

Please do not open a public issue for a security vulnerability. Use GitHub's private security advisory flow for this repository so the issue can be reviewed before disclosure.

When reporting, include:

- affected route/component;
- reproduction steps;
- expected vs actual behavior;
- browser/runtime details;
- impact and any known workaround.

## Security baseline

The project intentionally keeps a restrictive CSP, disables framing, scopes camera access to self, avoids runtime CDN script dependencies, sanitizes JSON-LD script payloads, and runs dependency audits as part of release checks. GitHub Actions used by the repository are GitHub-owned and pinned to immutable commit SHAs; Dependabot remains responsible for reviewed action updates, and waits seven days after a release before proposing it. CodeQL code scanning runs through the repository's default setup. The `security` workflow runs a gitleaks secret scan, dependency review and a zizmor audit of the workflows on pull requests, on pushes to `develop`, `main` and `personal`, and weekly.
