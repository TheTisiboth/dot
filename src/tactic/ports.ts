import { type Tactic, type TacticDetails } from '#tactic/domain/tactic'

/** The tactic library, kept without expiry. */
export interface TacticStore {
  /** By title. */
  all: () => Promise<Tactic[]>;
  find: (id: number) => Promise<Tactic | undefined>;
  /** Resolves to the new tactic's id. */
  add: (details: TacticDetails) => Promise<number>;
  /** False, changing nothing, when the tactic is no longer at `baseVersion`. */
  update: (id: number, baseVersion: number, details: TacticDetails) => Promise<boolean>;
  /** Keeps the message that told the team of it. */
  setPost: (id: number, postId: number) => Promise<void>;
  setPinned: (id: number) => Promise<void>;
  remove: (id: number) => Promise<void>;
}

/** The topic where the team is told of the tactics. */
export interface TacticChat {
  /** Posts HTML, with the card of its link; resolves to the message's id. */
  post: (html: string) => Promise<number>;
  edit: (postId: number, html: string) => Promise<void>;
  pin: (postId: number) => Promise<void>;
  unpin: (postId: number) => Promise<void>;
}

/** The uploaded pictures and videos. */
export interface TacticFiles {
  /** Where they are, to serve them. */
  dir: string;
  /** Keeps an upload under a name of its own, which it resolves to; nothing is kept of one refused or cut off. */
  save: (body: ReadableStream<Uint8Array>, contentType: string) => Promise<{ file: string } | { refused: 'type' | 'size' }>;
  /** Whether all of them are there. */
  have: (files: readonly string[]) => Promise<boolean>;
  /** Deletes those not in `used`, uploaded before `before`. Resolves to how many. */
  removeUnused: (used: readonly string[], before: Date) => Promise<number>;
}
