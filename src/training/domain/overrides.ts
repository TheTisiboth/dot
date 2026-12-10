import { type TrainingLocation } from '#config/env'

/** An admin's change to one training: cancelled, or a new start (same day) and/or place. */
export interface TrainingOverride {
  /** The training's regular start: an override names one training, so it expires with it. */
  trainingAt: Date;
  cancelled: boolean;
  startsAt?: Date;
  location?: TrainingLocation;
}
