import { type TrainingLocation } from '#config/env'

/** An admin's change to one training: cancelled, or a new start (same day), place and/or title. */
export interface TrainingOverride {
  /** The training's regular start: an override names one training, so it expires with it. */
  trainingAt: Date;
  cancelled: boolean;
  startsAt?: Date;
  location?: TrainingLocation;
  /** Who made it, by name, for the panel's record: never told to the team. */
  changedBy?: string;
  /** Why it is cancelled, told to the team: a cancel only. */
  cancelReason?: string;
  /** What it is instead of a training, like a test match, told to the team. */
  title?: string;
}
