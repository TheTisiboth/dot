import { type QuizArchive, type QuizStore } from '#quiz/ports'
import { type ChatTarget } from '#shared/chat'
import { log } from '#shared/logger'

/**
 * Fills the database with the rules chat's past quiz posts, so the rotation carries on where it
 * was. Only while the database holds none for that chat: the whole chat is read for it.
 */
export const importQuizHistory = async (chat: ChatTarget, archive: QuizArchive, store: Pick<QuizStore, 'isEmpty' | 'importPosts'>): Promise<void> => {
  if (!await store.isEmpty(chat)) return
  const imported = await store.importPosts(chat, await archive.getPostedQuizzes(chat))
  log.bot(`Quiz history imported from the rules chat: ${imported} posts`)
}
