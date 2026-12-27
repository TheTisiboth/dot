import { Link } from '@tanstack/react-router'
import { Archive, ArchiveRestore, Pencil } from 'lucide-react'
import { useState } from 'react'
import { DIFFICULTIES, MODES } from '#contract'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { ButtonLink } from '@/components/ui/actions/buttonLink'
import { DataTable } from '@/components/ui/display/dataTable'
import { columnsOf } from '@/components/ui/display/table/tableFeatures'
import { formatDay } from '@/lib/format'
import { type ApiOutputs } from '@/lib/orpc'
import { ArchiveQuestion } from './archiveQuestion'
import { QUIZ_LEVEL_LABELS, QUIZ_MODE_LABELS } from './labels'

type Question = ApiOutputs['quizQuestions']['questions'][number]

const column = columnsOf<Question>()

/** What the table tells of each question; `onArchive` opens the archiving of one, or its unarchiving. */
const columnsWith = (onArchive: (id: string) => void) => column.columns([
  column.accessor('question', {
    header: 'Question',
    sortFn: 'text',
    cell: ({ row: { original: { id, question } } }) => <Link to="/quiz/$id" params={{ id }} className="line-clamp-2 sm:min-w-56 link">{question}</Link>
  }),
  column.accessor('id', { header: 'Id', sortFn: 'alphanumeric', cell: ({ row }) => <code className="text-xs text-muted-foreground">{row.original.id}</code> }),
  column.accessor(({ difficulty }) => DIFFICULTIES.indexOf(difficulty), { id: 'difficulty', header: 'Level', sortFn: 'basic', cell: ({ row }) => QUIZ_LEVEL_LABELS[row.original.difficulty] }),
  column.accessor(({ modes }) => modes.length === MODES.length ? 'Both' : modes.map(mode => QUIZ_MODE_LABELS[mode]).join(', '), { id: 'modes', header: 'Indoor / outdoor', sortFn: 'text' }),
  column.accessor(({ signal }) => signal ? 'Hand signal' : 'Rules', { id: 'signal', header: 'Type', sortFn: 'text' }),
  column.accessor('asked', { header: 'Times asked', sortFn: 'basic' }),
  column.accessor(({ lastAskedAt }) => lastAskedAt ?? undefined, {
    id: 'lastAskedAt', header: 'Last asked', sortFn: 'datetime', sortUndefined: 'last',
    cell: ({ row: { original: { lastAskedAt } } }) => lastAskedAt ? formatDay(lastAskedAt) : null
  }),
  column.accessor('flags', { header: 'Flags', sortFn: 'basic', cell: ({ row: { original: { flags } } }) => flags === 0 ? null : flags }),
  column.display({
    id: 'actions',
    header: 'Actions',
    cell: ({ row: { original: { id, archived } } }) => (
      <span className="flex gap-2">
        <ButtonLink to="/quiz/edit/$id" params={{ id }} variant="outline" size="icon"><ActionIcon icon={Pencil} label="Edit" /></ButtonLink>
        <Button variant="outline" size="icon" onClick={() => { onArchive(id) }}>{archived ? <ActionIcon icon={ArchiveRestore} label="Unarchive" /> : <ActionIcon icon={Archive} label="Archive" />}</Button>
      </span>
    )
  })
])

/** The questions of the quiz, each to edit or archive in place. */
export function QuestionsTable({ questions }: { questions: Question[] }) {
  const [archiving, setArchiving] = useState<string>()
  return (
    <DataTable
      columns={columnsWith(setArchiving)}
      data={questions}
      rowId={({ id }) => id}
      noun="questions"
      detail={({ id, version, archived }) => archiving === id && <ArchiveQuestion id={id} version={version} archived={archived} onDone={() => { setArchiving(undefined) }} />}
    />
  )
}
