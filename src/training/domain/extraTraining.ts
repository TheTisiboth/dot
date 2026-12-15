import { type TrainingLocation } from '#config/env'

/** A one-off training a trainer added on a day without a weekly one, as it was added; a later cancel or move is an override. */
export interface ExtraTraining {
  trainingAt: Date;
  location: TrainingLocation;
}
