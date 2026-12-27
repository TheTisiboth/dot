import { Checkbox, CheckboxLine, Radio } from '../checkbox'
import { Switch } from '../switch'
import { useFieldContext } from './context'
import { ChoicesFrame } from './fieldFrame'

/** One of the `labels`' keys, a radio each: none is picked at first, and one must be. */
export function RadioField({ legend, labels }: { legend: string; labels: Record<string, string> }) {
  const field = useFieldContext<string | null | undefined>()
  return (
    <ChoicesFrame legend={legend}>
      {Object.entries(labels).map(([value, text]) => (
        <label key={value} className="flex items-center gap-2">
          <Radio name={field.name} value={value} required checked={field.state.value === value} onChange={() => { field.handleChange(value) }} onBlur={field.handleBlur} />
          {text}
        </label>
      ))}
    </ChoicesFrame>
  )
}

/** A checkbox per choice, shown by its label if there are `labels`, the field holding the checked ones in `choices` order. */
export function ChoicesField({ label, choices, labels = {} }: { label: string; choices: readonly string[]; labels?: Record<string, string> }) {
  const field = useFieldContext<string[]>()
  const toggle = (choice: string, checked: boolean) => { field.handleChange(choices.filter(other => other === choice ? checked : field.state.value.includes(other))) }
  return (
    <ChoicesFrame legend={label}>
      {choices.map(choice => (
        <label key={choice} className="flex items-center gap-2">
          <Checkbox checked={field.state.value.includes(choice)} onChange={event => { toggle(choice, event.target.checked) }} />
          {labels[choice] ?? choice}
        </label>
      ))}
    </ChoicesFrame>
  )
}

/** What a checkbox or a switch needs to turn this field on and off. */
const useToggle = () => {
  const field = useFieldContext<boolean>()
  return { name: field.name, checked: field.state.value, onChange: ({ target }: { target: { checked: boolean } }) => { field.handleChange(target.checked) }, onBlur: field.handleBlur }
}

export function CheckboxField({ label, hint }: { label: string; hint?: string }) {
  return <CheckboxLine label={label} hint={hint} {...useToggle()} />
}

/** The main switch of a feature, named by `label` alone: its section says the rest. */
export function SwitchField({ label }: { label: string }) {
  return <Switch aria-label={label} {...useToggle()} />
}
