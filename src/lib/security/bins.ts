import fs from 'node:fs'
import path from 'node:path'

/**
 * `MUTANT_AGENTIA_BIN` replaces the `agentia` program (a stand-in for tests and recordings). Honoured only
 * under `NODE_ENV=test` or with `MUTANT_ALLOW_CUSTOM_BIN=1`, and only as an absolute path to an existing file,
 * so a stray environment variable cannot make Mutant run another program with the user's Copado session.
 */
export function agentiaBinOverride(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const value = env.MUTANT_AGENTIA_BIN
  if (!value) return undefined
  if (env.NODE_ENV !== 'test' && env.MUTANT_ALLOW_CUSTOM_BIN !== '1') {
    warnOnce(`MUTANT_AGENTIA_BIN is set but ignored: also set MUTANT_ALLOW_CUSTOM_BIN=1 to use it.`)
    return undefined
  }
  let ok: boolean
  try {
    ok = path.isAbsolute(value) && fs.statSync(value).isFile()
  } catch {
    ok = false
  }
  if (!ok) throw new Error('MUTANT_AGENTIA_BIN must be an absolute path to an existing file.')
  warnOnce(`Using a custom agentia program from MUTANT_AGENTIA_BIN.`)
  return value
}

let warned = new Set<string>()
function warnOnce(message: string): void {
  if (warned.has(message)) return
  warned.add(message)
  process.stderr.write(`Warning: ${message}\n`)
}
/** For tests. */
export function resetOverrideWarnings(): void {
  warned = new Set()
}
