export const SECTIONS = ['trainings', 'quiz', 'tournaments', 'season', 'data', 'calendar'] as const
/** The name in the page's address of a section that opens. */
export type SectionName = typeof SECTIONS[number]

const isUnder = (path: string, prefixes: readonly string[]): boolean => prefixes.some(prefix => path === prefix || path.startsWith(`${prefix}.`) || path.startsWith(`${prefix}[`))

/** Whether a field under one of `prefixes` is invalid, from a form's errors. */
export const isInvalid = (errors: readonly unknown[], prefixes: readonly string[]): boolean =>
  errors.flatMap(error => Object.keys(error ?? {})).some(path => isUnder(path, prefixes))

/** A number in a summary, which shows the fields before they are checked: one may be blank. */
export const numberText = (value: number): string => Number.isNaN(value) ? '…' : String(value)
