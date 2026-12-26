import { revalidateLogic } from '@tanstack/react-form'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { type ReactNode } from 'react'
import { type z } from 'zod'
import { PICTURE_TYPES, TACTIC_MODES, UPLOAD_MAX_MB, VIDEO_TYPES, tacticSchema } from '#contract'
import { useAppForm } from '@/components/ui/form'
import { ActionIcon } from '@/components/ui/actionIcon'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { FileButton } from '@/components/ui/fileButton'
import { Group } from '@/components/ui/group'
import { Refusal } from '@/components/ui/refusal'
import { SIDE_LABELS, TACTIC_MODE_LABELS } from './labels'
import { type ApiOutputs, useOrpc } from '@/lib/orpc'
import { fileUrl, isVideo, uploadFile } from './upload'

type Draft = Omit<z.input<typeof tacticSchema>, 'side'> & { side?: z.input<typeof tacticSchema>['side'] }

/** An edit posts nothing. */
type Saved = ApiOutputs['updateTactic'] & Partial<ApiOutputs['addTactic']>

const UPLOADING = 'Uploading…'

/** One of a list in the form: its fields, then what moves or removes it. */
function Row({ onMoveUp, onRemove, children }: { onMoveUp?: () => void; onRemove: () => void; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2 border-b border-border pb-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">{children}</div>
      <div className="flex flex-col gap-2">
        <Button variant="danger" size="icon" onClick={onRemove}><ActionIcon action="remove" /></Button>
        {onMoveUp && <Button variant="outline" size="icon" onClick={onMoveUp}><ActionIcon action="moveUp" /></Button>}
      </div>
    </li>
  )
}

function Preview({ file }: { file: string }) {
  const look = 'h-24 w-32 rounded-control border-2 border-ink bg-field object-contain'
  return isVideo(file) ? <video src={`${fileUrl(file)}#t=0.1`} preload="metadata" muted playsInline className={look} /> : <img src={fileUrl(file)} alt="" className={look} />
}

/** Add a tactic, or edit the `stored` one. */
export function TacticForm({ draft, stored }: { draft: Draft; stored?: { id: number; version: number } }) {
  const orpc = useOrpc()
  const navigate = useNavigate()
  const save = useMutation({
    mutationFn: async (details: z.output<typeof tacticSchema>): Promise<Saved> => stored ? await orpc.updateTactic.call({ id: stored.id, baseVersion: stored.version, details }) : await orpc.addTactic.call(details),
    onSuccess: async ({ id, teamTold }) => { if (teamTold !== 'failed') await navigate({ to: '/tactics/$id', params: { id: String(id) } }) }
  })
  // One at a time, each kept as it arrives: a refused one does not lose those before it
  const upload = useMutation({
    mutationFn: async ({ files, keep }: { files: File[]; keep: (file: string) => void }) => { for (const file of files) keep(await uploadFile(file)) }
  })
  const form = useAppForm({
    defaultValues: draft,
    // Errors wait for the first Add or Save, then go as each field is fixed
    validationLogic: revalidateLogic(),
    validators: { onDynamic: tacticSchema },
    onSubmit: async ({ value }) => { await save.mutateAsync(tacticSchema.parse(value)) }
  })

  if (save.data?.teamTold === 'failed') return (
    <div className="flex flex-col items-start gap-2 text-sm">
      <Alert>Saved, but the bot could not post it in the tactic topic. It tries again each day.</Alert>
      <Link to="/tactics/$id" params={{ id: String(save.data.id) }} className="link">Open the tactic</Link>
    </div>
  )

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-4">
        <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
          <div className="flex min-w-0 flex-col gap-4">
            <Group title="The tactic">
              <form.AppField name="title">{field => <field.TextField label="Title" />}</form.AppField>
              <form.AppField name="side">{field => <field.RadioField legend="Offence / defence" labels={SIDE_LABELS} />}</form.AppField>
              <form.AppField name="modes">{field => <field.ChoicesField label="Indoor / outdoor" choices={TACTIC_MODES} labels={TACTIC_MODE_LABELS} />}</form.AppField>
              <form.AppField name="summary">{field => <field.TextField label="Summary" hint="One line, for the list and link previews, which anyone can read" />}</form.AppField>
              <form.AppField name="description">{field => <field.TextField label="How it works" multiline rows={10} hint="Variants go here too, like how it changes against a box offence" />}</form.AppField>
              <form.AppField name="goals">{field => <field.LinesField label="Goals (optional)" hint="One a line" />}</form.AppField>
              <form.AppField name="aliases">{field => <field.LinesField label="Also known as (optional)" hint="One a line. The search finds the tactic by these too" />}</form.AppField>
            </Group>
            <Group title="Pictures and videos">
              <p className="text-sm text-muted-foreground">{`JPG, PNG, WebP, GIF, MP4 or WebM, at most ${UPLOAD_MAX_MB} MB each.`}</p>
              <form.AppField name="cover">
                {field => (
                  <div className="flex flex-col gap-2 text-sm">
                    Cover picture, for the list and link previews, which anyone can see (optional)
                    {field.state.value && (
                      <div className="flex items-start gap-2">
                        <Preview file={field.state.value} />
                        <Button variant="danger" size="sm" onClick={() => { field.handleChange(null) }}>Remove the cover</Button>
                      </div>
                    )}
                    <FileButton accept={PICTURE_TYPES} disabled={upload.isPending} onPick={files => { upload.mutate({ files, keep: field.handleChange }) }}>{upload.isPending ? UPLOADING : 'Pick a cover'}</FileButton>
                    <field.Errors />
                  </div>
                )}
              </form.AppField>
              <form.AppField name="media" mode="array">
                {field => (
                  <div className="flex flex-col gap-3 text-sm">
                    Pictures and videos on its page, in this order (optional)
                    <ul className="flex flex-col gap-3 empty:hidden">
                      {field.state.value.map(({ file }, index) => (
                        <Row key={file} onMoveUp={index > 0 ? () => { field.moveValue(index, index - 1) } : undefined} onRemove={() => { void field.removeValue(index) }}>
                          <Preview file={file} />
                          <form.AppField name={`media[${index}].caption`}>{caption => <caption.TextField label="Caption (optional)" />}</form.AppField>
                        </Row>
                      ))}
                    </ul>
                    <FileButton multiple accept={[...PICTURE_TYPES, ...VIDEO_TYPES]} disabled={upload.isPending} onPick={files => { upload.mutate({ files, keep: file => { field.pushValue({ file, caption: '' }) } }) }}>{upload.isPending ? UPLOADING : 'Add pictures or videos'}</FileButton>
                    <field.Errors />
                  </div>
                )}
              </form.AppField>
              <Refusal error={upload.error} />
            </Group>
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            <Group title="Roles">
              <form.AppField name="roles" mode="array">
                {field => (
                  <>
                    <ul className="flex flex-col gap-3 empty:hidden">
                      {field.state.value.map((_, index) => (
                        <Row key={index} onMoveUp={index > 0 ? () => { field.moveValue(index, index - 1) } : undefined} onRemove={() => { void field.removeValue(index) }}>
                          <form.AppField name={`roles[${index}].name`}>{name => <name.TextField label="Role" placeholder="Mark" />}</form.AppField>
                          <form.AppField name={`roles[${index}].job`}>{job => <job.TextField label="What they do" multiline />}</form.AppField>
                        </Row>
                      ))}
                    </ul>
                    <Button variant="outline" size="sm" className="self-start" onClick={() => { field.pushValue({ name: '', job: '' }) }}>
                      <Plus aria-hidden className="size-4" />
                      Add a role
                    </Button>
                    <field.Errors />
                  </>
                )}
              </form.AppField>
            </Group>
            <Group title="Links">
              <form.AppField name="links" mode="array">
                {field => (
                  <>
                    <ul className="flex flex-col gap-3 empty:hidden">
                      {field.state.value.map((_, index) => (
                        <Row key={index} onRemove={() => { void field.removeValue(index) }}>
                          <form.AppField name={`links[${index}].label`}>{label => <label.TextField label="Name" />}</form.AppField>
                          <form.AppField name={`links[${index}].url`}>{url => <url.TextField label="Link" placeholder="https://" />}</form.AppField>
                        </Row>
                      ))}
                    </ul>
                    <Button variant="outline" size="sm" className="self-start" onClick={() => { field.pushValue({ label: '', url: '' }) }}>
                      <Plus aria-hidden className="size-4" />
                      Add a link
                    </Button>
                    <field.Errors />
                  </>
                )}
              </form.AppField>
            </Group>
          </div>
        </div>
        {!stored && <p className="text-sm text-muted-foreground">Once added, the bot posts it in the tactic topic, unless those posts are off in the settings.</p>}
        <form.SubmitButton waiting={upload.isPending}>{stored ? 'Save' : 'Add the tactic'}</form.SubmitButton>
        <Refusal error={save.error} />
      </form.Form>
    </form.AppForm>
  )
}
