# Armis scan triage: agentia-mutant

Armis scan `6b1c17ee` of `main` (11 Dec 2026): 5 findings (2 High, 2 Medium, 1 Info); 8 more filtered as
non-exploitable. Every finding is fixed. Local scanners found two more dependency issues that Armis did not report,
also fixed.

| # | Source | Severity | Finding | Fix |
|---|---|---|---|---|
| 1 | Armis (semgrep `github-actions-mutable-action-tag`) | High | `actions/checkout@v4` uses a movable tag | Pinned to the v4.4.0 commit SHA. Armis's suggested SHAs were placeholders and were not used; the SHAs were checked against the tags with the GitHub API. |
| 2 | Armis (same rule) | High | `actions/setup-node@v4` uses a movable tag | Pinned to the v4.4.0 commit SHA. |
| 3 | Armis | Medium | `fast-xml-parser` 5.11.2: CVE-2026-126066 (quadratic rescanning, DoS), CVE-2026-141469 | Upgraded to `^5.12.1`. |
| 4 | Armis | Medium | `minimatch` 10.2.6 under `@oclif/core` 4: CVE-2026-118764, CVE-2026-140006 (glob DoS) | `overrides: {"@oclif/core": {"minimatch": "11.0.12"}}`. Armis suggests `@oclif/core` 5, but the plugin runs inside the Agentia CLI host, which loads plugins with `@oclif/core` 4; a major upgrade risks breaking plugin loading. minimatch 11 keeps the API `@oclif/core` uses; build, the 245 tests and the offline quickstart pass. Same choice as in agentia-showtime. |
| 5 | Armis (Checkov `CKV2_GHA_1`) | Info | No top-level `permissions` in the workflow | `permissions: contents: read`; checkout also uses `persist-credentials: false`. |
| 6 | npm audit | High | `zod` < 4.6.6 | Upgraded to `^4.6.7`. |
| 7 | npm audit | Critical | `cross-spawn` 7.0.6 (via `execa`): Windows command and argument injection | Lockfile updated to 7.1.2 (`npm audit fix`, no breaking changes). |
| 8 | npm audit | Medium | `shx` 0.3.4 → `shelljs` → `glob`/`minimatch` (dev only) | `shx` `^0.4.0`. |
| 9 | npm audit | Medium | `eslint`, `typescript-eslint`, `oclif` dev tooling (via minimatch) | Upgraded within their majors. |

Also added: Dependabot for actions and npm (7-day cooldown), `SECURITY.md`, and `.gitignore` entries for scan
output, CSV files, env variants and key files.

## Scanners after the fixes

| Tool | Result |
|---|---|
| npm audit | 0 vulnerabilities |
| OSV-Scanner 2.7.1 | 0 advisories |
| Semgrep 1.189 (javascript, typescript, nodejs, owasp-top-ten, secrets, github-actions) | 0 |
| zizmor 1.33.1 | 0 |
| gitleaks 8.30.1, all 39 commits | 0 leaks. The two org-ID-shaped strings in history are placeholders (`00D000000000000` in saved CLI help, a fake ID in a scrubbing test). |
| license-checker | No GPL. Non-permissive only in dev tooling that is not shipped: `lightningcss` (MPL-2.0), `spdx-exceptions` (CC-BY-3.0). |

Checks: clean `npm ci`, lint, typecheck, build, 245 tests and `examples/quickstart/run.sh` all pass.
