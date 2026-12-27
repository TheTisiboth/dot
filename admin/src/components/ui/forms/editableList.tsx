import { ArrowUp, X } from 'lucide-react'
import { type ReactNode } from 'react'
import { ActionIcon } from '@/components/ui/actions/actionIcon'
import { Button } from '@/components/ui/actions/button'

function Row({ onMoveUp, onRemove, children }: { onMoveUp?: () => void; onRemove: () => void; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 border-b border-border pb-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">{children}</div>
      <div className="flex flex-col gap-2">
        <Button variant="danger" size="icon" onClick={onRemove}><ActionIcon icon={X} label="Remove" /></Button>
        {onMoveUp && <Button variant="outline" size="icon" onClick={onMoveUp}><ActionIcon icon={ArrowUp} label="Move up" /></Button>}
      </div>
    </li>
  )
}

/** The items of a list in a form: the fields of each, then what removes it, or moves it up when their order counts. `keyOf` tells them apart while they move. */
export function EditableList<Item>({ items, keyOf = (_, index) => index, onMove, onRemove, children }: { items: Item[]; keyOf?: (item: Item, index: number) => string | number; onMove?: (from: number, to: number) => void; onRemove: (index: number) => void; children: (item: Item, index: number) => ReactNode }) {
  return (
    <ul className="flex flex-col gap-3 empty:hidden">
      {items.map((item, index) => (
        <Row key={keyOf(item, index)} onMoveUp={onMove && index > 0 ? () => { onMove(index, index - 1) } : undefined} onRemove={() => { onRemove(index) }}>
          {children(item, index)}
        </Row>
      ))}
    </ul>
  )
}
