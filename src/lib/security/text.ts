/** Escaping and cleaning for text that leaves Mutant: terminal and logs, HTML. */

const ESC = String.fromCharCode(0x1b)
const BEL = String.fromCharCode(0x07)
const ANSI = new RegExp(
  `${ESC}\\[[0-?]*[ -/]*[@-~]|${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)|${ESC}[@-Z\\\\-_]`,
  'g',
)
/** C0 and C1 controls, DEL, line/paragraph separators and bidi overrides/isolates. */
/* eslint-disable no-control-regex -- matching control characters is the point */
const CONTROL = new RegExp(
  '[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029\\u202a-\\u202e\\u2066-\\u2069]',
  'g',
)
/* eslint-enable no-control-regex */

/** True when the text holds any control character (tabs and newlines included). */
export const hasControlChars = (s: string) => new RegExp(CONTROL.source).test(s)

/** One line, no ANSI escapes or control characters (including bidi overrides), at most `max` characters. */
export function sanitizeForLog(value: unknown, max = 500): string {
  const s = String(value ?? '')
    .replace(ANSI, '')
    .replace(/\r\n|\r|\n|\t/g, ' ')
    .replace(CONTROL, '')
  return s.length > max ? `${s.slice(0, max - 1)}…` : s
}

/** Fully masks short secrets; for longer ones keeps only a short, non-secret prefix (e.g. `xoxb-`). */
export function maskSecret(secret: string): string {
  if (secret.length < 8) return '***'
  const prefix = /^(xox[abposr]-|xapp-|sk-|ghp_|gho_|ghs_|ghu_|github_pat_)/.exec(secret)?.[1] ?? ''
  return `${prefix}***`
}

/** Patterns whose whole match is a secret. */
const WHOLE: RegExp[] = [
  /xox[abposr]-[A-Za-z0-9-]{6,}/g,
  /xapp-[A-Za-z0-9-]{6,}/g,
  /\b(?:ghp|gho|ghs|ghu)_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\b00D[A-Za-z0-9]{12,15}![A-Za-z0-9._]{10,}/g, // Salesforce session IDs
]
/** Patterns where group 1 is a label to keep and the rest is the secret. */
const LABELLED: RegExp[] = [
  /(\bBearer\s+)[A-Za-z0-9._~+/=-]{4,}/gi,
  /([?&](?:sid|token|access_token|otp|code|key|apikey|api_key|password)=)[^&\s"']+/gi,
  /("?(?:token|access_token|accessToken|password|secret|apiKey|api_key|pak|clientSecret)"?\s*[:=]\s*"?)[^"\s,}&]+/gi,
]

/** Masks tokens, keys, session IDs and secret-looking parameters in free text (for example stderr). */
export function redactSecrets(text: unknown): string {
  let s = String(text ?? '')
  for (const re of WHOLE) s = s.replace(re, (m) => maskSecret(m))
  for (const re of LABELLED) s = s.replace(re, (_m, label: string) => `${label}***`)
  return s
}

export const escapeHtml = (s: string) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

/** Slack mrkdwn: `&`, `<` and `>` are the only control characters (they make links, mentions and `<!channel>`). */

/** Multi-line text for the terminal: keeps line breaks, strips ANSI escapes and other control characters. */
export function cleanForTerminal(value: unknown): string {
  return String(value ?? '')
    .split(/\r\n|\r|\n/)
    .map((line) => sanitizeForLog(line, 4000))
    .join('\n')
}
