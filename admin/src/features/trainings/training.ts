import { type ApiOutputs } from '@/lib/orpc'

export type Training = ApiOutputs['trainings'][number]

/** What a trainer can do to a training. */
export type TrainingAction = 'announce' | TrainingChange
export type TrainingChange = 'cancel' | 'move' | 'undo'

const CHANGES: Record<Training['state'], TrainingChange[]> = { regular: ['cancel', 'move'], extra: ['cancel', 'move'], moved: ['cancel', 'move', 'undo'], cancelled: ['undo'] }

export const actionsOn = ({ state, announceable }: Training): TrainingAction[] => announceable ? ['announce', ...CHANGES[state]] : CHANGES[state]
