/** Allowlists for values that become command arguments or path segments. */

export class InvalidIdentifierError extends Error {
  override readonly name = 'InvalidIdentifierError'
}

/** Run IDs (`r-20261006-142501`, `reset-…`): one safe path segment, never `.`/`..` or a leading `-`. */
export const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/

export function assertRunId(id: string): string {
  if (!RUN_ID_RE.test(id))
    throw new InvalidIdentifierError(`"${id.slice(0, 60)}" is not a Mutant run ID (like r-20261006-142501).`)
  return id
}

/**
 * Git branch names that are safe to pass to git: the common subset of `git check-ref-format`, and never a
 * leading `-` (which git would read as an option such as `--upload-pack=<command>`).
 */
export function isSafeRefName(name: unknown): name is string {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 200 &&
    /^[A-Za-z0-9_][A-Za-z0-9._/-]*$/.test(name) &&
    !name.includes('..') &&
    !name.includes('//') &&
    !name.endsWith('/') &&
    !name.endsWith('.') &&
    !name.endsWith('.lock') &&
    !name.split('/').some((p) => p.startsWith('.'))
  )
}

export function assertRefName(name: unknown, what = 'branch'): string {
  if (!isSafeRefName(name))
    throw new InvalidIdentifierError(
      `Refusing to use the ${what} name ${JSON.stringify(String(name).slice(0, 60))}.`,
    )
  return name
}

/**
 * A value passed to `agentia` as a positional argument (record IDs, story names, job IDs): never empty,
 * never starting with `-` (it would be read as a flag), no whitespace or control characters.
 */
export function positional(value: unknown, what = 'value'): string {
  const s = String(value ?? '')
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.:@/-]{0,254}$/.test(s))
    throw new InvalidIdentifierError(`Invalid ${what} for agentia: ${JSON.stringify(s.slice(0, 60))}`)
  return s
}
