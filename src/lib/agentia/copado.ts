import {z} from 'zod'

import {positional} from '../security/index.js'
import {type AgentiaClient, AgentiaError, flagValue as fv, isTransient} from './client.js'

/**
 * Typed wrappers for the Agentia commands Mutant uses. Every schema is a loose object:
 * we validate what we read and keep everything else, so CLI additions never break us.
 * Shapes were observed against agentia-cli 1.0.0-beta.2 (docs/agentia-commands.md).
 */

const Credential = z.looseObject({
  type: z.enum(['cicd', 'crt', 'ai']),
  set: z.boolean(),
  ready: z.boolean().nullish(),
  source: z.string().nullish(),
  issues: z.array(z.string()).nullish(),
  missing: z.array(z.string()).nullish(),
  domain: z.string().nullish(),
})
export type AuthCredential = z.infer<typeof Credential>

const AuthGet = z.looseObject({credentials: z.array(Credential)})

/** Some list commands return a bare array, others a paged object; accept both, return the array. */
const List = <T extends z.ZodTypeAny>(item: T) =>
  z
    .union([z.array(item), z.looseObject({data: z.array(item)})])
    .transform((v) => (Array.isArray(v) ? v : v.data) as z.infer<T>[])

const Page = <T extends z.ZodTypeAny>(item: T) =>
  z.looseObject({data: z.array(item), hasMore: z.boolean().optional(), nextCursor: z.string().nullish()})

const EnvCredential = z.looseObject({id: z.string(), name: z.string().nullish()})
const Environment = z.looseObject({
  id: z.string(),
  name: z.string(),
  type: z.string().nullish(),
  platform: z.string().nullish(),
  orgId: z.string().nullish(),
  credentials: z.array(EnvCredential).nullish(),
})
export type Environment = z.infer<typeof Environment>

const Pipeline = z.looseObject({
  id: z.string(),
  name: z.string(),
  active: z.boolean().nullish(),
  platform: z.string().nullish(),
  mainBranch: z.string().nullish(),
  gitRepositoryId: z.string().nullish(),
})
export type Pipeline = z.infer<typeof Pipeline>

const PipelineConnection = z.looseObject({
  id: z.string(),
  sourceEnvironmentId: z.string().nullish(),
  destinationEnvironmentId: z.string().nullish(),
  branch: z.string().nullish(),
  destinationBranch: z.string().nullish(),
})
export type PipelineConnection = z.infer<typeof PipelineConnection>

const WorkItem = z.looseObject({
  id: z.string(),
  name: z.string(),
  title: z.string().nullish(),
  status: z.string().nullish(),
  sourceEnvironmentName: z.string().nullish(),
  projectPipelineMainBranch: z.string().nullish(),
})
export type WorkItem = z.infer<typeof WorkItem>

const JobStep = z.looseObject({name: z.string().nullish(), status: z.string().nullish()})
const Job = z.looseObject({
  id: z.string(),
  name: z.string().nullish(),
  status: z.string().nullish(),
  steps: z.array(JobStep).nullish(),
})
export type Job = z.infer<typeof Job>

const Publish = z.looseObject({
  branch: z.string().nullish(),
  push: z.looseObject({message: z.string().nullish(), jobId: z.string().nullish()}).nullish(),
})

const WorkSet = z.looseObject({
  message: z.string().nullish(),
  warnings: z.array(z.string()).nullish(),
  git: z.looseObject({branch: z.string().nullish()}).nullish(),
})

const PromotionSummary = z.looseObject({
  id: z.string(),
  name: z.string(),
  status: z.string().nullish(),
  sourceEnvironmentName: z.string().nullish(),
  destinationEnvironmentName: z.string().nullish(),
  isBackPromotion: z.boolean().nullish(),
  createdDate: z.string().nullish(),
})
export type PromotionSummary = z.infer<typeof PromotionSummary>

/** `promotion get` differs from `promotion list`: the name lives in identification.promotionName. */
const PromotionDetail = z
  .looseObject({
    id: z.string(),
    name: z.string().nullish(),
    identification: z.looseObject({promotionName: z.string().nullish()}).nullish(),
    status: z.string().nullish(),
    sourceEnvironmentName: z.string().nullish(),
    destinationEnvironmentName: z.string().nullish(),
    isBackPromotion: z.boolean().nullish(),
    userStories: z
      .array(z.looseObject({id: z.string().nullish(), name: z.string(), title: z.string().nullish()}))
      .nullish(),
    includedMetadata: z
      .array(
        z.looseObject({
          type: z.string().nullish(),
          metadataApiName: z.string().nullish(),
          name: z.string().nullish(),
        }),
      )
      .nullish(),
  })
  .transform((p) => ({...p, name: p.name ?? p.identification?.promotionName ?? p.id}))
export type PromotionDetail = z.infer<typeof PromotionDetail>

const PromotionRun = z.looseObject({
  promotionAfter: z.looseObject({status: z.string().nullish()}).nullish(),
  jobMonitors: z
    .array(z.looseObject({jobExecutionId: z.string().nullish(), jobExecutionStatus: z.string().nullish()}))
    .nullish(),
})
export type PromotionRunResult = z.infer<typeof PromotionRun>

const CrtBuild = z.looseObject({
  id: z.number().nullish(),
  status: z.string().nullish(),
  duration: z.number().nullish(),
})
const CrtTestRun = z.looseObject({
  finalBuild: CrtBuild.nullish(),
  artifacts: z.looseObject({archive: z.string().nullish(), xunit: z.string().nullish()}).nullish(),
})
export type CrtTestRun = z.infer<typeof CrtTestRun>

const Project = z.looseObject({
  id: z.string(),
  name: z.string(),
  pipelineId: z.string().nullish(),
  pipeline: z.looseObject({id: z.string().nullish()}).nullish(),
})
export type Project = z.infer<typeof Project>

const AiAnswer = z.looseObject({
  content: z.string().nullish(),
  completed: z.boolean().nullish(),
  dialogueId: z.string().nullish(),
  warnings: z.array(z.string()).nullish(),
})
export type AiAnswer = z.infer<typeof AiAnswer>

const CrtFiles = z.array(z.looseObject({path: z.string(), size: z.number().nullish()}))
const CrtDownload = z.looseObject({
  files: z.array(z.looseObject({path: z.string(), value: z.string().nullish()})),
})
const CrtUpload = z.looseObject({operations: z.unknown().optional(), response: z.unknown().optional()})

const Repository = z.looseObject({name: z.string().nullish(), uri: z.string().nullish()})

const EnvAuthStatus = z.looseObject({validated: z.boolean().nullish()})

const CrtProject = z.looseObject({id: z.number(), name: z.string()})
const CrtJob = z.looseObject({id: z.number(), name: z.string(), robotId: z.number().nullish()})

const AiQuota = z.looseObject({limit: z.number(), usage: z.number()})
const AiWorkspace = z.looseObject({id: z.string(), name: z.string()})
const AiWorkspaces = z.looseObject({workspaces: z.array(AiWorkspace)})

/** `metadata content get` returns an array of results; we only need decoded content via --output-file. */
const ContentGet = z.array(z.unknown())

export interface OrgRef {
  pipelineId: string
  orgId: string
  credentialId: string
}

const READ_VERBS = new Set(['get', 'list', 'status', 'files', 'download'])

/** `cicd environment list`, `testing job get …`, `cicd metadata content get …`: safe to retry. */
export function isReadOnly(args: string[]): boolean {
  return args.slice(0, 5).some((a) => READ_VERBS.has(a))
}

export class Copado {
  constructor(
    readonly client: AgentiaClient,
    /** Project root: project-scoped (--local) auth is resolved from here. */
    readonly cwd?: string,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  /**
   * Read-only calls are retried (3 attempts, short backoff) on transient failures: the CICD gateway
   * intermittently answers 500 or "Unauthorized" for requests that succeed seconds later. Writes
   * (create, set, publish, run, upload, ask) are never retried automatically: they could duplicate.
   */
  private async run<T>(args: string[], schema?: z.ZodType<T>, timeoutMs?: number, cwd?: string): Promise<T> {
    const call = () => this.client.run(args, {cwd: cwd ?? this.cwd, schema, timeoutMs})
    if (!isReadOnly(args)) return call()
    for (let attempt = 1; ; attempt++) {
      try {
        return await call()
      } catch (error) {
        const retryable =
          isTransient(error) || (error instanceof AgentiaError && /unauthori[sz]ed/i.test(error.message))
        if (!retryable || attempt >= 3) throw error
        await this.sleep(2000 * attempt)
      }
    }
  }

  async auth(): Promise<AuthCredential[]> {
    const r = await this.run(['auth', 'get', '--ai', '--cicd', '--crt'], AuthGet)
    return r.credentials
  }

  async environments(name?: string): Promise<Environment[]> {
    const args = ['cicd', 'environment', 'list', '--page-size', '200']
    if (name) args.push(fv('--name', name))
    return (await this.run(args, Page(Environment))).data
  }

  async environmentAuthStatus(environmentId: string, credentialId?: string): Promise<boolean> {
    const args = ['cicd', 'environment', 'auth', 'status', positional(environmentId, 'environment ID')]
    if (credentialId) args.push(fv('--credentialid', credentialId))
    const r = await this.run(args, EnvAuthStatus)
    return r.validated === true
  }

  async pipelines(): Promise<Pipeline[]> {
    return (await this.run(['cicd', 'pipeline', 'list', '--page-size', '200'], Page(Pipeline))).data
  }

  async pipelineConnections(pipelineId: string): Promise<PipelineConnection[]> {
    return this.run(
      ['cicd', 'pipeline', 'connection', 'list', fv('--pipeline-id', pipelineId)],
      List(PipelineConnection),
    )
  }

  async projects(): Promise<Project[]> {
    return this.run(['cicd', 'project', 'list'], List(Project))
  }

  async workItem(idOrName: string): Promise<WorkItem> {
    return this.run(['cicd', 'work', 'get', positional(idOrName, 'user story')], WorkItem)
  }

  async repository(id: string) {
    return this.run(['cicd', 'repository', 'get', positional(id, 'repository ID')], Repository)
  }

  async crtProjects() {
    return this.run(['testing', 'project', 'list'], z.array(CrtProject))
  }

  async crtJob(projectId: number, jobId: number) {
    return this.run(['testing', 'job', 'get', String(jobId), '-p', String(projectId)], CrtJob)
  }

  async aiQuota() {
    return this.run(['ai', 'quota', 'get'], AiQuota)
  }

  async aiWorkspaces() {
    return (await this.run(['ai', 'workspace', 'list'], AiWorkspaces)).workspaces
  }

  /** Fetches one component's XML from an org through Copado and writes it to `outputFile`. */
  async metadataContentGet(
    org: OrgRef,
    metadataType: string,
    apiName: string,
    outputFile: string,
  ): Promise<void> {
    await this.run(
      [
        'cicd',
        'metadata',
        'content',
        'get',
        fv('--metadata-type', metadataType),
        fv('--api-name', apiName),
        '--source',
        'ENVIRONMENT',
        fv('--pipeline-id', org.pipelineId),
        fv('--source-org-id', org.orgId),
        fv('--source-credential-id', org.credentialId),
        '--output-file',
        outputFile,
      ],
      ContentGet,
    )
  }

  // ---- Runner operations (writes). Lab-clone operations take the clone as cwd explicitly. ----

  async workCreate(input: {title: string; projectId: string; sourceCredentialId: string}): Promise<WorkItem> {
    return this.run(
      [
        'cicd',
        'work',
        'create',
        fv('--title', input.title),
        fv('--project', input.projectId),
        fv('--source-credential', input.sourceCredentialId),
        '--status',
        'Draft',
      ],
      WorkItem,
    )
  }

  /** Takes a story out of Pipeline Manager ("Exclude from pipeline"); nothing is deployed or deleted. */
  async workExclude(storyId: string) {
    return this.run(
      ['cicd', 'work', 'update', positional(storyId, 'user story'), '--excluded-from-cbm'],
      z.unknown(),
    )
  }

  async workSet(story: string, labRepo: string) {
    return this.run(['cicd', 'work', 'set', positional(story, 'user story')], WorkSet, undefined, labRepo)
  }

  async workSetNone(labRepo: string) {
    return this.run(['cicd', 'work', 'set', '--none'], z.unknown(), undefined, labRepo)
  }

  async workPublish(labRepo: string, fullMetadata: string[] = []) {
    const args = ['cicd', 'work', 'publish']
    if (fullMetadata.length) args.push(fv('--full-metadata', fullMetadata.join(',')))
    return this.run(args, Publish, 10 * 60 * 1000, labRepo)
  }

  async job(id: string): Promise<Job> {
    return this.run(['cicd', 'job', 'get', positional(id, 'job ID')], Job)
  }

  async promotions(filter: {
    source: string
    destination: string
    status?: string
  }): Promise<PromotionSummary[]> {
    const args = [
      'cicd',
      'promotion',
      'list',
      fv('--source-environment-name', filter.source),
      fv('--destination-environment-name', filter.destination),
      '--page-size',
      '200',
    ]
    if (filter.status) args.push(fv('--status', filter.status))
    return this.run(args, List(PromotionSummary))
  }

  async promotion(id: string): Promise<PromotionDetail> {
    return this.run(['cicd', 'promotion', 'get', positional(id, 'promotion ID')], PromotionDetail)
  }

  async promotionRunDeploy(id: string, waitTimeoutSeconds: number): Promise<PromotionRunResult> {
    return this.run(
      [
        'cicd',
        'promotion',
        'run',
        positional(id, 'promotion ID'),
        '--operation',
        'merge_and_deploy',
        '--wait-timeout',
        String(Math.max(60, Math.round(waitTimeoutSeconds))),
      ],
      PromotionRun,
      (waitTimeoutSeconds + 120) * 1000,
    )
  }

  /** Runs the CRT suite and waits; artifacts and xUnit go to explicit paths (never implicit). */
  async crtRun(
    projectId: number,
    jobId: number,
    out: {archive: string; xunit: string},
    timeoutMinutes: number,
  ): Promise<CrtTestRun> {
    return this.run(
      [
        'testing',
        'test',
        'run',
        String(jobId),
        '-p',
        String(projectId),
        '--wait-for-result',
        '--timeout',
        String(Math.max(1, Math.round(timeoutMinutes))),
        '--no-exit-code',
        '--save-artifacts',
        out.archive,
        '--xunit',
        out.xunit,
      ],
      CrtTestRun,
      (timeoutMinutes * 60 + 120) * 1000,
    )
  }

  // ---- Healing ----

  /** Single-turn Copado AI prompt, buffered (no streaming) so the reply can be parsed. */
  async aiAsk(input: {
    prompt: string
    agent?: string
    workspace?: string
    timeoutSeconds?: number
  }): Promise<AiAnswer> {
    const timeout = input.timeoutSeconds ?? 240
    const args = [
      'ai',
      'agent',
      'ask',
      fv('--agent', input.agent ?? 'test'),
      '--no-stream',
      '--no-credential-sync',
      '--timeout',
      String(timeout),
      fv('--prompt', input.prompt),
    ]
    if (input.workspace) args.push(fv('--workspace', input.workspace))
    return this.run(args, AiAnswer, (timeout + 60) * 1000)
  }

  async crtJobFiles(projectId: number, jobId: number) {
    return this.run(['testing', 'job', 'files', String(jobId), '-p', String(projectId)], CrtFiles)
  }

  /** Downloads CRT job files into an explicit directory and returns their contents. */
  async crtDownload(projectId: number, jobId: number, files: string[], outputDir: string) {
    const args = [
      'testing',
      'job',
      'download',
      String(jobId),
      '-p',
      String(projectId),
      '--output-dir',
      outputDir,
    ]
    for (const f of files) args.push(fv('--file', f))
    return (await this.run(args, CrtDownload)).files
  }

  /** Replaces one CRT job file with a local file (local:remote), recorded with a commit message. */
  async crtReplace(
    projectId: number,
    jobId: number,
    local: string,
    remote: string,
    message: string,
    dryRun = false,
  ) {
    const args = [
      'testing',
      'job',
      'upload',
      String(jobId),
      '-p',
      String(projectId),
      fv('--replace', `${local}:${remote}`),
      fv('--message', message),
    ]
    if (dryRun) args.push('--dry-run')
    return this.run(args, CrtUpload)
  }
}
