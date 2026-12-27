import { useMutation } from '@tanstack/react-query'
import { Alert } from '@/components/ui/feedback/alert'
import { Button } from '@/components/ui/actions/button'
import { Confirm } from '@/components/ui/feedback/confirm'
import { Panel } from '@/components/ui/layout/panel'
import { formatDateTime } from '@/lib/format'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { type Training } from './training'

type Posts = ApiOutputs['announceTraining']

const ANNOUNCE = 'Announce now'
const POSTS = { announcement: 'Announcement', keyRequest: 'Key request', trainerRequest: 'Trainer request' }
const POST_NAMES = Object.keys(POSTS) as (keyof Posts)[]

const postText = (post: Posts[keyof Posts]) => post.status === 'skipped' ? `not sent (${post.reason})` : post.status

/** What came of each post, and what to do about those that failed. */
function Outcome({ posts, onDone }: { posts: Posts; onDone: () => void }) {
  return (
    <Panel label={ANNOUNCE}>
      <ul className="w-full">{POST_NAMES.map(name => <li key={name}>{`${POSTS[name]}: ${postText(posts[name])}`}</li>)}</ul>
      {POST_NAMES.some(name => posts[name].status === 'failed') && (
        <Alert className="w-full">
          {posts.announcement.status === 'failed' ? 'The team was not told: try Announce now again.' : 'The bot will not send the failed one again: write it in the chat yourself.'}
        </Alert>
      )}
      <Button variant="outline" size="sm" onClick={onDone}>Close</Button>
    </Panel>
  )
}

export function AnnounceTraining({ training: { scheduledAt, startsAt }, onDone }: { training: Training; onDone: () => void }) {
  const orpc = useOrpc()
  const announce = useMutation(orpc.announceTraining.mutationOptions())
  if (announce.data) return <Outcome posts={announce.data} onDone={onDone} />
  return (
    <Confirm
      label={ANNOUNCE}
      question={`Announce this training now? ${formatDateTime(startsAt)}. The bot posts right away, to the team and the trainers, what it usually posts the day before.`}
      pending={announce.isPending}
      error={announce.error}
      onConfirm={() => { announce.mutate({ scheduledAt }) }}
      onBack={onDone}
    />
  )
}
