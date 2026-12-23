import { EMOJIS } from '#shared/emojis'
import { escapeHtml, link } from '#shared/html'

type Side = 'offence' | 'defence'
type TacticMode = 'indoor' | 'outdoor'

export interface TacticDetails {
  title: string;
  side: Side;
  modes: TacticMode[];
  /** One line, for its card. */
  summary: string;
  description: string;
  /** An uploaded picture, by its file name. */
  cover: string | null;
  goals: string[];
  /** Who does what in it, such as the Mark or the Deep. */
  roles: Array<{ name: string; job: string }>;
  /** Other names it is known by. */
  aliases: string[];
  /** Uploaded pictures and videos, by file name, in the order shown. */
  media: Array<{ file: string; caption: string }>;
  links: Array<{ label: string; url: string }>;
}

export interface Tactic {
  id: number;
  details: TacticDetails;
  version: number;
  /** The message that told the team of it. */
  postId: number | null;
  pinned: boolean;
}

/** The uploaded files it shows. */
export const filesOf = ({ cover, media }: TacticDetails): string[] => [...cover === null ? [] : [cover], ...media.map(({ file }) => file)]

const SIDES: Record<Side, string> = { offence: 'Offence', defence: 'Defence' }
const MODES: Record<TacticMode, string> = { indoor: 'Indoor 5v5', outdoor: 'Outdoor 7v7' }

/** What a link to its page shows, to anyone: its summary and cover, nothing else of how it is played (DOT-014). */
export const tacticCard = ({ title, side, modes, summary, cover }: TacticDetails) => ({
  title,
  description: [[SIDES[side], ...modes.map(mode => MODES[mode])].join(' · '), summary].join('\n'),
  cover
})

/** Tells the team of a new tactic, as HTML; the link's card says the rest. */
export const addedPost = ({ title }: TacticDetails, url: URL): string => `${EMOJIS.MEGAPHONE} New tactic: ${link(url.href, title)}`

/** Replaces the post of a deleted tactic, whose link leads nowhere. */
export const deletedPost = ({ title }: TacticDetails): string => `${EMOJIS.CROSS_MARK} <b>${escapeHtml(title)}: deleted</b>`
