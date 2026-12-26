import { ORPCError } from '@orpc/client'

interface Issue { message: string; path?: (string | number)[] }

// The library boundary: oRPC leaves an error's data untyped, the server puts the schema's issues there
const issuesOf = (error: Error): Issue[] | undefined => error instanceof ORPCError ? (error.data as { issues?: Issue[] } | undefined)?.issues : undefined

/** What the server refused, in its words: each invalid field, or why nothing changed. */
export const errorText = (error: Error): string => issuesOf(error)?.map(({ message }) => message).join(', ') ?? error.message

/** The same for a form of many fields: each message after its field's path. */
export const fieldErrorsText = (error: Error): string =>
  issuesOf(error)?.map(({ message, path }) => `${path?.join('.') ?? ''}: ${message}`).join('; ') ?? error.message

/** Whether the API refused with this `code`. */
export const isRefusedWith = (error: unknown, code: 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND'): boolean => error instanceof ORPCError && error.code === code
