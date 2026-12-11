# Security policy

## Reporting a vulnerability

Please report security problems **privately**, not in a public issue: on GitHub, open the repository's **Security**
tab and choose **Report a vulnerability**. Include what you found, how to reproduce it, and the commit. We aim to
acknowledge reports within 5 working days and to say what we will do within 30 days.

Never send real credentials, org IDs or customer data in a report. If the problem is in Copado, Salesforce or the
Agentia CLI rather than in Mutant, report it to that vendor.

## Supported versions

Only the latest commit on `main` gets security fixes.

## Security measures in place

- Mutant changes Salesforce configuration only through Copado, in the lab environment named in its config, during
  a run the user starts.
- Copado is reached only through the public `agentia` CLI. External programs (`agentia`, `git`) run with argument
  arrays, never through a shell.
- Values from Copado, the AI and the user are passed to `agentia` as `--flag=value`; branch names, record IDs
  and run IDs are allowlisted before they reach `git`, `agentia` or a file path, and every file path is confined
  to its folder (symlinks included).
- Tests proposed by Copado AI are filtered for process, file, library and Python-evaluation keywords, and a
  human reviews them before `mutant heal --apply` uploads anything.
- Recorded fixtures are scrubbed of org IDs, user names and record data before they are committed.
- GitHub Actions are pinned to full commit SHAs, the workflow token is read-only, checkout does not keep it, and
  Dependabot keeps actions and npm packages current with a 7-day cooldown.
- `npm audit`, OSV-Scanner, Semgrep, zizmor and gitleaks (full history) report no findings; see
  [`docs/security/armis-triage.md`](docs/security/armis-triage.md).
