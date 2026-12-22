import { type Answer, type ApplicationStatus, type Availability, type Player, type Tournament, type TournamentDetails } from '#tournament/domain/tournament'

/** A tournament's post with a button for each answer, rewritten at each change. */
export interface LivePost {
  tournamentId: number;
  html: string;
  /** How many gave each answer, for its button; none once the tournament is deleted: no buttons then. */
  totals: Record<Availability, number> | undefined;
}

/** The tournament chat. Sending resolves to the message id. */
export interface TournamentChat {
  /** Posts HTML, as a reply to `replyTo` if that message is still there. */
  post: (html: string, replyTo?: number) => Promise<number>;
  postLive: (post: LivePost) => Promise<number>;
  editLive: (postId: number, post: LivePost) => Promise<void>;
  /** Without a notification. */
  pin: (postId: number) => Promise<void>;
  unpin: (postId: number) => Promise<void>;
}

/** The tournaments and who can play them, kept without expiry (DOT-012). */
export interface TournamentStore {
  /** Soonest first. */
  all: () => Promise<Tournament[]>;
  find: (id: number) => Promise<Tournament | undefined>;
  /** Who can be in charge of an application: whoever logged in to the panel, by name. */
  members: () => Promise<Array<{ id: number; telegramId: string; name: string }>>;
  /** Resolves to the new tournament's id. */
  add: (details: TournamentDetails) => Promise<number>;
  /** False, changing nothing, when the tournament is no longer at `baseVersion`. The players `captainIds` become its captains, in place of the others; left out, the captains stay. */
  update: (id: number, baseVersion: number, details: TournamentDetails, captainIds?: number[]) => Promise<boolean>;
  setStatus: (id: number, status: ApplicationStatus) => Promise<void>;
  /** Keeps the message that told the team of it, and whether it is a live post. */
  setPost: (id: number, postId: number, livePost: boolean) => Promise<void>;
  setPinned: (id: number, pinned: boolean) => Promise<void>;
  /** The team was reminded of this deadline, or need not be. */
  setRemindedFor: (id: number, applyBy: string) => Promise<void>;
  /** With its players. */
  remove: (id: number) => Promise<void>;
  /** What they played as in the latest tournament they said it for. */
  lastMatching: (telegramId: string) => Promise<Answer['matching']>;
  /** Replaces the member's answer, if they gave one. What they play as goes to their answers without it too. No longer in, they are no longer captain. */
  answer: (id: number, member: { telegramId: string; name: string }, answer: Answer) => Promise<void>;
  addPickup: (id: number, pickup: Answer & { name: string; addedBy: string }) => Promise<void>;
  /** Resolves to the pickup removed; undefined when there is none with this id, a member's answer included. */
  removePickup: (playerId: number) => Promise<(Player & { tournamentId: number }) | undefined>;
}
