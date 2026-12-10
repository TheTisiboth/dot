import { type LatestQuiz } from '#quiz/ports'

const SHOWN_IDS = 10

/** The question ids asked a different number of times, else undefined. Order is ignored: each store sorts its own way. */
export const askedIdsDifference = (primary: string[], shadow: string[]): string | undefined => {
  const counts = new Map<string, number>()
  for (const id of primary) counts.set(id, (counts.get(id) ?? 0) + 1)
  for (const id of shadow) counts.set(id, (counts.get(id) ?? 0) - 1)
  const off = [...counts].filter(([, count]) => count !== 0)
  if (off.length === 0) return undefined

  const shown = off.slice(0, SHOWN_IDS).map(([id, count]) => `${id} ${count > 0 ? '+' : ''}${count}`).join(', ')
  return `${primary.length} vs ${shadow.length} posts; ${off.length} questions off: ${shown}${off.length > SHOWN_IDS ? ', …' : ''}`
}

const describe = (quiz: LatestQuiz | undefined): string =>
  quiz ? `poll ${quiz.messageId} (${quiz.questionId}, ${quiz.answered ? 'answered' : 'unanswered'})` : 'no quiz'

/** Undefined when both name the same poll, question and answered state; the post time is each store's own. */
export const latestQuizDifference = (primary: LatestQuiz | undefined, shadow: LatestQuiz | undefined): string | undefined =>
  describe(primary) === describe(shadow) ? undefined : `${describe(primary)} vs ${describe(shadow)}`
