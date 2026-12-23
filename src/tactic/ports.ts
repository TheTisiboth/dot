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
  remove: (id: number) => Promise<void>;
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
