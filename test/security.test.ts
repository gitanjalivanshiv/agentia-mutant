import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {
  Copado,
  describeCommand,
  splitFlagValues,
  type AgentiaClient,
  unwrap,
} from '../src/lib/agentia/index.js'
import type {MutantConfig} from '../src/lib/config.js'
import {syncBranchWithRemote} from '../src/lib/git.js'
import {fetchSuite} from '../src/lib/heal/heal.js'
import {extractProposal, ProposalError, proposalFile} from '../src/lib/heal/robot.js'
import {acquireLock, readLock} from '../src/lib/lock.js'
import {renderHtml} from '../src/lib/report/html.js'
import {buildReportModel, loadResults} from '../src/lib/report/model.js'
import {RunStore} from '../src/lib/runner/run-store.js'
import {
  agentiaBinOverride,
  isSafeRefName,
  PathEscapeError,
  positional,
  resetOverrideWarnings,
  safeJoin,
} from '../src/lib/security/index.js'
import {installSkill} from '../src/lib/skill.js'

let tmp: string
beforeEach(() => void (tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mutant-sec-'))))
afterEach(() => fs.rmSync(tmp, {recursive: true, force: true}))

/** Captures the exact argv Copado would pass to agentia. */
class Capture implements AgentiaClient {
  calls: string[][] = []
  constructor(private readonly result: unknown = {}) {}
  async run<T>(args: string[]): Promise<T> {
    this.calls.push(args)
    return this.result as T
  }
}

describe('agentia arguments (CWE-88)', () => {
  it('passes Copado, AI and user text as --flag=value, so a leading "-" is never a flag', async () => {
    const c = new Capture({content: 'x'})
    const copado = new Copado(c)
    await copado.aiAsk({prompt: '--workspace=evil', workspace: 'w'})
    await copado.workCreate({title: '-x', projectId: 'a1', sourceCredentialId: 'b2'})
    await copado.crtReplace(1, 2, '/tmp/s.robot', 'suite.robot', '--dry-run')
    const flat = c.calls.map((a) => a.join(' '))
    expect(flat[0]).toContain('--prompt=--workspace=evil')
    expect(flat[1]).toContain('--title=-x')
    expect(flat[2]).toContain('--message=--dry-run')
    expect(c.calls[2]).not.toContain('--dry-run')
  })

  it('refuses positional IDs that look like flags or carry spaces', async () => {
    const copado = new Copado(new Capture())
    await expect(copado.workItem('--help')).rejects.toThrow(/Invalid user story/)
    await expect(copado.promotion('a b')).rejects.toThrow(/Invalid promotion ID/)
    expect(positional('US-0000123', 'story')).toBe('US-0000123')
    expect(() => positional('-rf')).toThrow()
  })

  it('fixtures and messages see the split form', () => {
    expect(splitFlagValues(['ai', '--prompt=a=b', '-p', '1'])).toEqual(['ai', '--prompt', 'a=b', '-p', '1'])
    expect(describeCommand(['x', '--value=secret'])).toBe('agentia x --value ***')
  })

  it('cleans terminal escapes from CLI error messages', () => {
    expect(() => unwrap({error: {message: 'bad\u001b[2J\nFAKE: ok'}}, 1, ['x'])).toThrow(/^bad FAKE: ok$/)
  })
})

describe('git branch names from Copado (CWE-88)', () => {
  it('accepts normal branch names and rejects option-like or malformed ones', () => {
    for (const ok of ['main', 'feature/US-1', 'release-1.2', 'dev_lab'])
      expect(isSafeRefName(ok), ok).toBe(true)
    for (const bad of ['--upload-pack=touch /tmp/pwn', '-x', 'a..b', '.hidden', 'a/', 'a.lock', 'a b', ''])
      expect(isSafeRefName(bad), bad).toBe(false)
  })

  it('refuses a malicious branch before running git', async () => {
    await expect(syncBranchWithRemote(tmp, '--upload-pack=touch pwned', () => true)).rejects.toThrow(
      /branch name/,
    )
    expect(fs.existsSync(path.join(tmp, 'pwned'))).toBe(false)
  })
})

describe('paths (CWE-22)', () => {
  it('run IDs cannot leave .mutant/runs', () => {
    expect(() => new RunStore(tmp, '../../etc')).toThrow()
    expect(RunStore.exists(tmp, '../x')).toBe(false)
    const s = new RunStore(tmp, 'r-20261006-142501')
    expect(() => s.path('..', 'x')).toThrow(PathEscapeError)
  })

  it('a CRT file path in a download listing cannot read files outside the download folder', async () => {
    fs.writeFileSync(path.join(tmp, 'secret.robot'), '*** Test Cases ***\nsecret')
    const out = path.join(tmp, 'a', 'b')
    const client: AgentiaClient = {
      async run<T>(args: string[]): Promise<T> {
        if (args.includes('files')) return [{path: '../../secret.robot'}] as T
        return {files: [{path: '../../secret.robot'}]} as T
      },
    }
    const config = {crt: {projectId: 1, jobId: 2}} as MutantConfig
    await expect(fetchSuite(new Copado(client), config, out)).rejects.toThrow(PathEscapeError)
  })

  it('safeJoin refuses symlink escapes', () => {
    fs.mkdirSync(path.join(tmp, 'root'))
    fs.symlinkSync(os.tmpdir(), path.join(tmp, 'root', 'link'))
    expect(() => safeJoin(path.join(tmp, 'root'), 'link', 'x')).toThrow(/symlink/)
  })

  it('install-skill refuses a symlinked skills folder', () => {
    const elsewhere = path.join(tmp, 'elsewhere')
    const project = path.join(tmp, 'project')
    fs.mkdirSync(elsewhere)
    fs.writeFileSync(path.join(elsewhere, 'keep.txt'), 'precious')
    fs.mkdirSync(path.join(project, '.agents', 'skills'), {recursive: true})
    fs.symlinkSync(elsewhere, path.join(project, '.agents', 'skills', 'mutant'))
    expect(() => installSkill(project)).toThrow(/symlink/)
    expect(fs.readFileSync(path.join(elsewhere, 'keep.txt'), 'utf8')).toBe('precious')
  })
})

describe('AI-proposed tests (CWE-94)', () => {
  const wrap = (body: string) => '```robot\n*** Test Cases ***\nT\n    ' + body + '\n```'
  it.each([
    'Import Library    OperatingSystem',
    'Evaluate    open("/etc/passwd").read()',
    "Log    ${{ __import__('os').system('id') }}",
    'Call Method    ${obj}    system    id',
    'Create File    /tmp/x    y',
    'Copy File    a    b',
  ])('rejects %s', (line) => {
    expect(() => extractProposal(wrap(line))).toThrow(ProposalError)
  })

  it('rejects a Library line in Settings', () => {
    expect(() =>
      extractProposal(
        '```robot\n*** Settings ***\nLibrary    Process\n*** Test Cases ***\nT\n    Log    x\n```',
      ),
    ).toThrow(ProposalError)
  })

  it('still accepts an ordinary UI test', () => {
    const p = extractProposal(
      wrap('Login\n    ClickText    New\n    TypeText    Name    VIP ${{ 1 + 1 }}\n    VerifyText    Saved'),
    )
    expect(p.testNames).toEqual(['T'])
  })

  it('keeps every header line a comment, whatever the description holds', () => {
    const p = extractProposal(wrap('Log    x'))
    const file = proposalFile(p, ['Breakage: a\n    Evaluate    open("x")'])
    expect(file.split('\n')[0]).toMatch(/^# Breakage: a +Evaluate/)
    expect(file.split('\n')[1]).toBe('')
  })
})

describe('shared lock (CWE-59/117)', () => {
  it('shows the lock text cleaned and never follows a symlink planted as the lock', () => {
    const lock = path.join(tmp, '.org-busy')
    fs.writeFileSync(lock, 'tm: x\u001b[31m\nFAKE started')
    expect(readLock(lock).content).toBe('tm: x FAKE started')
    fs.rmSync(lock)
    fs.writeFileSync(path.join(tmp, 'secret'), 'top secret')
    fs.symlinkSync(path.join(tmp, 'secret'), lock)
    expect(readLock(lock).content).not.toContain('top secret')
    expect(() => acquireLock(lock, 'run')).toThrow(/busy/)
  })
})

describe('reports (CWE-79/150)', () => {
  it('strip terminal escapes from stored results and carry a no-script CSP', () => {
    const dir = path.join(tmp, 'run')
    fs.mkdirSync(dir)
    const results = {
      version: 1,
      runId: 'r-1',
      phase: 'done',
      createdAt: '2026-10-06T10:00:00Z',
      lab: {environment: 'lab\u001b]0;pwned\u0007', source: 'dev'},
      mutants: [],
    }
    fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results))
    const loaded = loadResults(dir)
    expect(loaded.lab.environment).toBe('lab')
    const html = renderHtml(buildReportModel(loaded))
    expect(html).toContain("default-src 'none'")
    expect(html).not.toMatch(/<script/i)
  })
})

describe('agentia override (CWE-426)', () => {
  beforeEach(() => resetOverrideWarnings())
  it('ignores MUTANT_AGENTIA_BIN unless explicitly allowed, and needs an absolute existing file', () => {
    const bin = path.join(tmp, 'agentia')
    fs.writeFileSync(bin, '')
    expect(agentiaBinOverride({MUTANT_AGENTIA_BIN: bin})).toBeUndefined()
    expect(agentiaBinOverride({MUTANT_AGENTIA_BIN: bin, MUTANT_ALLOW_CUSTOM_BIN: '1'})).toBe(bin)
    expect(() => agentiaBinOverride({MUTANT_AGENTIA_BIN: 'agentia', NODE_ENV: 'test'})).toThrow(/absolute/)
  })
})

describe('process spawning (CWE-78)', () => {
  const files = (d: string): string[] =>
    fs
      .readdirSync(d, {withFileTypes: true})
      .flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]))
      .filter((f) => f.endsWith('.ts'))
  it('never uses a shell', () => {
    for (const f of files(path.join(import.meta.dirname, '..', 'src'))) {
      const code = fs.readFileSync(f, 'utf8')
      expect(code, f).not.toMatch(/shell:\s*true|\bexecaCommand|\bexecSync\(|child_process/)
    }
  })
})
