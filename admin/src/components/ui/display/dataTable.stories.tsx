import { type Meta, type StoryObj } from '@storybook/react-vite'
import { Archive } from 'lucide-react'
import { useState } from 'react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'
import { Confirm } from '@/components/ui/feedback/confirm'
import { inRouter } from '../../../../.storybook/inRouter'
import { DataTable } from './dataTable'
import { columnsOf } from './table/tableFeatures'

const meta: Meta = { title: 'Display/DataTable', decorators: [inRouter] }
export default meta

interface Question { question: string; asked: number }

const TOPICS = ['a pick', 'a foul', 'a travel', 'a turnover', 'a stall', 'the brick mark']
const QUESTIONS: Question[] = ['What is', 'Who calls', 'What follows', 'Where does play go on after', 'What is the hand signal for'].flatMap((start, row) => TOPICS.map((topic, at) => ({ question: `${start} ${topic}?`, asked: (row * 5 + at * 7) % 12 })))

const column = columnsOf<Question>()
const columnsWith = (onArchive: (question: string) => void) => column.columns([
  column.accessor('question', { header: 'Question', sortFn: 'text' }),
  column.accessor('asked', { header: 'Times asked', sortFn: 'basic' }),
  column.display({ id: 'actions', header: 'Actions', cell: ({ row }) => <Button variant="outline" size="icon" onClick={() => { onArchive(row.original.question) }}><ActionIcon icon={Archive} label="Archive" /></Button> })
])

/** The quiz questions: sorted by a header, or a select on a phone, 25 a page, each archived under its row. */
function Questions({ start }: { start: Question[] }) {
  const [questions, setQuestions] = useState(start)
  const [archiving, setArchiving] = useState<string>()
  const close = () => { setArchiving(undefined) }
  return (
    <DataTable
      columns={columnsWith(setArchiving)}
      data={questions}
      rowId={({ question }) => question}
      noun="questions"
      detail={({ question }) => question === archiving && (
        <Confirm
          label="Archive"
          question="Archive this question? The quiz will no longer pick it."
          pending={false}
          error={null}
          onConfirm={() => { setQuestions(questions.filter(other => other.question !== question)); close() }}
          onBack={close}
        />
      )}
    />
  )
}

export const Default: StoryObj = { render: () => <Questions start={QUESTIONS} /> }
/** One page: nothing to turn. */
export const Short: StoryObj = { render: () => <Questions start={QUESTIONS.slice(0, 4)} /> }
export const Empty: StoryObj = { render: () => <Questions start={[]} /> }
