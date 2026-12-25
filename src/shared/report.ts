import { EMOJIS } from './emojis'
import { log } from './logger'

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
export const describeReport = <Part extends string>(report: Record<Part, PartResult>, names: Record<NoInfer<Part>, string>): string =>
  (Object.keys(report) as Part[])
    .map(part => `${names[part]}: ${describePart(report[part])}`)
    .join('\n')

/** Tells the admins which parts of a job failed, if any. Never throws: the job goes on. */
export const failureAlert = (toAdmins: (text: string) => Promise<unknown>) => async (report: { [part: string]: PartResult }, names: Record<string, string>): Promise<void> => {
  const failed = Object.fromEntries(Object.entries(report).filter(([, part]) => part.status === 'failed'))
  if (!hasFailure(failed)) return

  try {
    await toAdmins(`${EMOJIS.WARNING} Some scheduled posts failed:\n\n${describeReport(failed, names)}`)
  } catch (error) {
    log.error('Alerting the admin chat', error)
  }
}

export type FailureAlert = ReturnType<typeof failureAlert>
