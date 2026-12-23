import { assetUrl } from '#shared/assets'
import { escapeHtml } from '#shared/html'
import { log } from '#shared/logger'

/** What a chat shows under a link to a panel page. Anyone with the link reads it, without logging in (DOT-014). */
interface LinkCard {
  title: string;
  description: string;
  /** A shipped photo, relative to the app root. */
  image?: string;
}

interface LinkCardDeps {
  tournament: (id: number) => Promise<LinkCard | undefined>;
  tactic: (id: number) => Promise<LinkCard | undefined>;
  question: (id: string) => Promise<LinkCard | undefined>;
  panelUrl: URL;
}

const tag = (property: string, content: string) => `<meta property="${property}" content="${escapeHtml(content)}" />`

/** The head tags Telegram builds a link's card from, for the panel page at `path`; empty for a page without a card. Never throws: the page matters more. */
export const linkCards = ({ tournament, tactic, question, panelUrl }: LinkCardDeps) => {
  const cardAt = async (path: string): Promise<LinkCard | undefined> => {
    const tournamentId = /^\/tournaments\/(\d{1,9})$/.exec(path)?.[1]
    if (tournamentId) return await tournament(Number(tournamentId))
    const tacticId = /^\/tactics\/(\d{1,9})$/.exec(path)?.[1]
    if (tacticId) return await tactic(Number(tacticId))
    const questionId = /^\/quiz\/([^/]+)$/.exec(path)?.[1]
    return questionId ? await question(questionId) : undefined
  }

  return async (path: string): Promise<string> => {
    try {
      const card = await cardAt(path)
      if (!card) return ''
      const { title, description, image } = card
      return [
        tag('og:title', title),
        tag('og:description', description),
        ...image ? [tag('og:image', new URL(assetUrl(image), panelUrl).href)] : []
      ].join('')
    } catch (error) {
      log.error('Link card - the page goes out without it', error)
      return ''
    }
  }
}
