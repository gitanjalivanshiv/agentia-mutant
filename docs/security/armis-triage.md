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

## Manual code review (11 Dec 2026)

Armis's code rules found nothing in this repo (8 matches filtered as non-exploitable), so the code was also
reviewed by hand for the weakness types found in agentia-showtime. All findings below are fixed, with tests in
`test/security.test.ts` (23 tests). Shared helpers are in `src/lib/security/`.

| # | Severity | CWE | Location | Finding | Fix |
|---|---|---|---|---|---|
| M1 | High | 88 | `src/lib/git.ts` `syncBranchWithRemote` | The lab's source branch name comes from Copado's pipeline connection record and went straight into `git fetch -q origin <branch>`. A branch named `--upload-pack=<command>` would make git run that command. | Branch and remote names must pass a `git check-ref-format`-style allowlist (no leading `-`, `..`, `.lock`, etc.) before any git call; git calls get a timeout and output limit. |
| M2 | Medium | 88 | `src/lib/agentia/copado.ts` | Values from Copado records, the AI prompt, CRT file names, story titles and commit messages were passed as `--flag value`, and record IDs as positionals; a value starting with `-` would be read as another flag (e.g. a message `--dry-run`). | Every such value is passed as `--flag=value`; positional IDs must match an allowlist. The fake client and fixtures use the split form, so recorded fixtures still match. |
| M3 | Medium | 22 | `src/lib/heal/heal.ts` `fetchSuite` | File paths in the Robotic Testing download listing were joined to the download folder unchecked; a path like `../../.ssh/id_rsa` would be read and then sent to Copado AI inside the heal prompt. | Paths confined with `safeJoin` (also through symlinks); files capped at 2 MB. Proposal and suite files read during `heal --apply` are confined the same way. |
| M4 | Medium | 22/73 | `src/lib/runner/runner.ts` | Mutated file names come from the plan, and `run --plan <file>` can load a plan from anywhere; a crafted plan could write outside the lab clone. | Writes go through `safeJoin(labRepo, labPackageDirectory, file)`; plan files capped at 10 MB. |
| M5 | Medium | 94 | `src/lib/heal/robot.ts` | The filter for AI-proposed Robot tests missed `Import Library`, `Library` lines in Settings, `Call Method`, inline Python `${{ … }}`, and `Evaluate` with `open(`, `exec(`, `eval(`, `getattr(`, dunder names and more. A human reviews proposals before `--apply`, but the filter is the first line of defence. | Filter extended to all of those plus file-writing keywords; ordinary UI tests still pass. Proposal header lines are forced onto one line so a description cannot turn into robot code. |
| M6 | Low | 22 | `src/lib/runner/run-store.ts` | Run IDs from the command line (`report`, `heal`, `compare`, `run --resume`, `reset --resume`) were joined into `.mutant/runs/` unchecked. | Run IDs must be one safe path segment; all run paths go through `safeJoin`. |
| M7 | Low | 426 | `src/lib/agentia/index.ts` | `MUTANT_AGENTIA_BIN` silently replaced the `agentia` program, which runs with the user's Copado session. | Honoured only with `MUTANT_ALLOW_CUSTOM_BIN=1` (or `NODE_ENV=test`), as an absolute path to an existing file, with a warning. |
| M8 | Low | 117/150 | `client.ts`, `lock.ts`, `report/model.ts` | CLI error messages, the shared lock text, and test names, failure messages and metadata text in results were printed or rendered without removing terminal escape sequences. | Cleaned at the source: error messages and lock text are single-line and escape-free; `loadResults` strips control characters from every stored string, which covers the terminal, Markdown and HTML reports. |
| M9 | Low | 59 | `src/lib/lock.ts` | The lock was read through a symlink planted in its place, and its contents printed. | Read with `O_NOFOLLOW`, at most 1 KB; a symlink is reported, never read. |
| M10 | Low | 59 | `src/lib/skill.ts` | `init` installs the skill into `.agents/` and `.claude/`, and removes stale files there, through any symlink. | Refuses when the target or a folder on the way is a symlink. |
| M11 | Low | 770 | `runner.ts`, `heal.ts`, `plan-file.ts`, `model.ts` | No size limit on xUnit reports, suites, plans and results read from disk. | Caps: xUnit 50 MB, suites and proposals 2 MB, plans 10 MB, results 50 MB. |
| M12 | Info | 79 | `src/lib/report/html.ts` | The HTML report already escaped everything; `'` was not escaped. | `'` escaped, and a Content-Security-Policy that allows no scripts or external resources. |

Checked and fine: HTML escaping of every report field; processes are spawned with argument arrays only (now
enforced by a test); XML is parsed with fast-xml-parser, which does not resolve external entities; the CRT
artifact zip is saved but never unpacked; the lab-name safety check and the shared lock are unchanged.

**Behaviour change:** `MUTANT_AGENTIA_BIN` now also needs `MUTANT_ALLOW_CUSTOM_BIN=1`. Nothing in the repo or
docs uses it. A branch, story, run or ID that fails validation stops the command with a message instead of being
used.

Checks after the review: clean `npm ci`, lint, typecheck, build, 268 tests, `examples/quickstart/run.sh`,
Semgrep (0) and npm audit (0).

## Second Armis scan (`6b1c230a`, 11 Dec 2026): stale snapshot

This scan repeated the five original findings exactly (`actions/checkout@v4`, `fast-xml-parser` 5.11.2,
`minimatch` 10.2.6, no `permissions`). None of them is in the code on GitHub at `69b5477`:

- `.github/workflows/ci.yml` pins both actions to SHAs and sets `permissions: contents: read` (since `261394b`);
  `actions/checkout@v4` exists only in commits before that.
- `package.json` and `package-lock.json` have `fast-xml-parser` 5.12.1 and `minimatch` 11.0.12; no 10.x
  `minimatch` and no 5.11.x `fast-xml-parser` is anywhere in the lockfile.
- The finding IDs carry the same snapshot numbers as the first scan (`…_47617378_…`, `…_47293171_…`), and the
  code snippets show the old workflow. The repo has no tags or releases, and no branch holds the old files.

So the scanner read the repository as it was before the fixes. Ask Copado to re-scan commit `69b5477` (or later).

To keep these findings closed, CI now fails on any moderate-or-worse `npm audit` advisory and on any action that
is not pinned to a full commit SHA.
