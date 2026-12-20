import { type TrainingLocation } from '#config/env'

/** An admin's change to one training: cancelled, or a new start (same day) and/or place. */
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
}
