import { formatPercent } from '@/lib/format'

export const QUIZ_LEVEL_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }

export const QUIZ_MODE_LABELS = { indoor: 'Indoor', outdoor: 'Outdoor' }

export const FLAG_REASON_LABELS = { wrongAnswer: 'Wrong answer', unclear: 'Unclear', typo: 'Typo', other: 'Something else' }

export const formatVotes = ({ voters, correct }: { voters: number; correct: number }): string => `${correct} of ${voters} right (${formatPercent(correct / voters)})`
