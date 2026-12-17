import { type Answer, type ApplicationStatus, type Player, type Tournament, type TournamentDetails } from '#tournament/domain/tournament'

/** The tournaments and who can play them, kept without expiry (DOT-012). */
export interface TournamentStore {
  /** Soonest first. */
  all: () => Promise<Tournament[]>;
  find: (id: number) => Promise<Tournament | undefined>;
  /** Who can be in charge of an application: whoever logged in to the panel, by name. */
  members: () => Promise<Array<{ id: number; telegramId: string; name: string }>>;
  /** Resolves to the new tournament's id. */
  add: (details: TournamentDetails) => Promise<number>;
  /** False, changing nothing, when the tournament is no longer at `baseVersion`. */
  update: (id: number, baseVersion: number, details: TournamentDetails) => Promise<boolean>;
  setStatus: (id: number, status: ApplicationStatus) => Promise<void>;
  /** Keeps the message that told the team of it. */
  setPostId: (id: number, postId: number) => Promise<void>;
  /** The team was reminded of this deadline, or need not be. */
  setRemindedFor: (id: number, applyBy: string) => Promise<void>;
  /** With its players. */
  remove: (id: number) => Promise<void>;
  /** Replaces the member's answer, if they gave one. */
  answer: (id: number, member: { telegramId: string; name: string }, answer: Answer) => Promise<void>;
  addPickup: (id: number, pickup: Answer & { name: string; addedBy: string }) => Promise<void>;
  /** Resolves to the pickup removed; undefined when there is none with this id, a member's answer included. */
  removePickup: (playerId: number) => Promise<(Player & { tournamentId: number }) | undefined>;
}
