import type { DevIssue, DevIssueStatus, DevPriority } from '@/types/dev'

const KEY_RE = /\b([A-Z][A-Z0-9]{1,9}-\d+)\b/g

export function extractIssueKeys(text: string): string[] {
  const found = new Set<string>()
  const source = text || ''
  for (const match of source.matchAll(KEY_RE)) {
    if (match[1]) found.add(match[1].toUpperCase())
  }
  return [...found]
}

export function isOpenStatus(status: DevIssueStatus): boolean {
  return status !== 'done' && status !== 'canceled'
}

export function priorityRank(priority: DevPriority): number {
  return { urgent: 0, high: 1, medium: 2, low: 3, none: 4 }[priority]
}

export function issueProgress(issues: DevIssue[]): {
  total: number
  done: number
  open: number
  blocked: number
  percent: number
} {
  const active = issues.filter((issue) => issue.status !== 'canceled')
  const done = active.filter((issue) => issue.status === 'done').length
  const open = active.length - done
  return {
    total: active.length,
    done,
    open,
    blocked: 0,
    percent: active.length ? Math.round((done / active.length) * 100) : 0,
  }
}

export function summarizeIssues(issues: DevIssue[], title = 'Resumen'): string {
  const progress = issueProgress(issues)
  const byStatus = new Map<string, number>()
  for (const issue of issues) {
    byStatus.set(issue.status, (byStatus.get(issue.status) ?? 0) + 1)
  }
  const lines = [
    `${title}: ${progress.done}/${progress.total} hechas (${progress.percent}%).`,
    `Abiertas: ${progress.open}.`,
  ]
  const pending = issues
    .filter((issue) => isOpenStatus(issue.status))
    .slice(0, 12)
    .map((issue) => `- ${issue.identifier} ${issue.title} [${issue.status}]`)
  if (pending.length) {
    lines.push('Pendientes:')
    lines.push(...pending)
  }
  return lines.join('\n')
}
