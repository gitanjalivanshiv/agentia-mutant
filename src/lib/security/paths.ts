import fs from 'node:fs'
import path from 'node:path'

/** A path that would leave its allowed folder. */
export class PathEscapeError extends Error {
  override readonly name = 'PathEscapeError'
}

/** Real path of `p`, or of its nearest existing parent with the rest appended (for files not created yet). */
function realish(p: string): string {
  const rest: string[] = []
  let cur = p
  for (;;) {
    try {
      return path.join(fs.realpathSync(cur), ...rest.reverse())
    } catch {
      const parent = path.dirname(cur)
      if (parent === cur) return p
      rest.push(path.basename(cur))
      cur = parent
    }
  }
}

const inside = (root: string, p: string) =>
  p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep)

/**
 * Joins `parts` under `root` and guarantees the result stays inside it, symlinks included.
 * Rejects absolute parts, `..` segments, empty parts and NUL bytes outright instead of normalising them away.
 */
export function safeJoin(root: string, ...parts: string[]): string {
  for (const part of parts) {
    if (typeof part !== 'string' || part.length === 0) throw new PathEscapeError('empty path segment')
    if (part.includes('\0')) throw new PathEscapeError('path contains a NUL byte')
    if (path.isAbsolute(part) || path.win32.isAbsolute(part))
      throw new PathEscapeError(`absolute path not allowed: ${part}`)
    if (part.split(/[\\/]+/).some((seg) => seg === '..'))
      throw new PathEscapeError(`".." not allowed: ${part}`)
  }
  const base = path.resolve(root)
  const joined = path.resolve(base, ...parts)
  if (!inside(base, joined)) throw new PathEscapeError(`path leaves ${base}`)
  const realBase = realish(base)
  const realJoined = realish(joined)
  if (!inside(realBase, realJoined)) throw new PathEscapeError(`path leaves ${base} through a symlink`)
  return joined
}

/** True when `p` or any of its existing parents up to (not including) `stopAt` is a symlink. */
export function hasSymlinkBetween(stopAt: string, p: string): boolean {
  const stop = path.resolve(stopAt)
  let cur = path.resolve(p)
  while (cur !== stop && inside(stop, cur)) {
    try {
      if (fs.lstatSync(cur).isSymbolicLink()) return true
    } catch {
      // does not exist yet
    }
    cur = path.dirname(cur)
  }
  return false
}
