import { createFormHook, revalidateLogic } from '@tanstack/react-form'
import { CheckboxField, ChoicesField, RadioField, SwitchField } from './fields/choiceFields'
import { fieldContext, formContext } from './fields/context'
import { DateField, TimeField, TimeOfDayField, YearlyDateField } from './fields/dateFields'
import { Errors } from './fields/errors'
import { Form, PanelForm, SavedForm, SubmitButton } from './fields/formParts'
import { MembersField } from './fields/membersField'
import { OptionalSelectField, SelectField, WeekdayField } from './fields/selectFields'
import { LinesField, NumberField, TextField } from './fields/textFields'

/** The panel's forms, with their fields; `withForm` for a part of a big one in a component of its own. */
export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { Errors, TextField, LinesField, NumberField, DateField, TimeField, TimeOfDayField, YearlyDateField, SelectField, OptionalSelectField, WeekdayField, MembersField, RadioField, ChoicesField, CheckboxField, SwitchField },
  formComponents: { Form, SubmitButton, SavedForm, PanelForm }
})

/** Options of a form checked against `schema`: its errors wait for the first submit, then go as each field is fixed. */
export const checkedBy = <Schema,>(schema: Schema) => ({ validationLogic: revalidateLogic(), validators: { onDynamic: schema } })
