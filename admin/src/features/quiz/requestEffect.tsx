import { type ApiOutputs } from '@/lib/orpc'

type Request = ApiOutputs['quizRequests'][number]
type Change = NonNullable<Request['effect']>['changes'][number]

const QUIET = 'text-muted-foreground'

function Changes({ changes }: { changes: Change[] }) {
  return (
    <dl className="flex flex-col gap-2 rounded-control bg-muted p-3 whitespace-pre-line">
      {changes.map(({ field, removed, added }) => (
        <div key={field}>
          <dt className={QUIET}>{field}</dt>
          {removed.map(text => <dd key={text} className="text-danger"><del>{text}</del></dd>)}
          {added.map(text => <dd key={text} className="text-success"><ins className="no-underline">{text}</ins></dd>)}
        </div>
      ))}
    </dl>
  )
}

/** Under a waiting request's row, what approving it would change; nothing for an archive, which its row says whole. */
export const requestEffect = ({ kind, effect }: Request) => {
  if (effect?.stale) return <p className={QUIET}>This question was edited after the request was made, so it can't be approved. Reject it and ask for a new one.</p>
  if (effect?.changes.length) return <Changes changes={effect.changes} />
  return kind === 'update' && effect && <p className={QUIET}>No difference with the question as it is now.</p>
}
