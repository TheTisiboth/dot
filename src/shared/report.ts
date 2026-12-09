import { EMOJIS } from './emojis'

/** What happened to one message of a job: sent, deliberately not sent, or lost to an error. */
export type PartResult =
  | { status: 'sent' }
  | { status: 'skipped'; reason: string }
  | { status: 'failed'; error: string }

export const hasFailure = (report: Record<string, PartResult>): boolean => Object.values(report).some(({ status }) => status === 'failed')

const describePart = (result: PartResult): string => {
  switch (result.status) {
    case 'sent': return `${EMOJIS.CHECK_MARK} sent`
    case 'skipped': return `⏭️ skipped (${result.reason})`
    case 'failed': return `${EMOJIS.CROSS_MARK} failed: ${result.error}`
  }
}

/** One line per part, in the order of `report`, plain text: error messages may hold HTML characters. */
export const describeReport = <Part extends string>(report: Record<Part, PartResult>, names: Record<NoInfer<Part>, string>, onlyFailed = false): string =>
  (Object.keys(report) as Part[])
    .filter(part => !onlyFailed || report[part].status === 'failed')
    .map(part => `${names[part]}: ${describePart(report[part])}`)
    .join('\n')
