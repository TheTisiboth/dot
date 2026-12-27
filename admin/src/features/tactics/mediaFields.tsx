import { useMutation } from '@tanstack/react-query'
import { PICTURE_TYPES, UPLOAD_MAX_MB, VIDEO_TYPES, tacticSchema } from '#contract'
import { Button } from '@/components/ui/actions/button'
import { FileButton } from '@/components/ui/actions/fileButton'
import { checkedBy, withForm } from '@/components/ui/forms/form'
import { FieldGroup } from '@/components/ui/forms/fieldGroup'
import { Refusal } from '@/components/ui/feedback/refusal'
import { EditableList } from '@/components/ui/forms/editableList'
import { NEW_TACTIC } from './tactic'
import { fileUrl, isVideo, uploadFile, videoUrl } from './upload'

interface Upload { files: File[]; keep: (file: string) => void }

/** One at a time, each kept as it arrives: a refused one does not lose those before it. */
export const useUpload = () => useMutation({
  mutationFn: async ({ files, keep }: Upload) => { for (const file of files) keep(await uploadFile(file)) }
})

function Preview({ file }: { file: string }) {
  const look = 'h-24 w-32 rounded-control border-2 border-ink bg-field object-contain'
  return isVideo(file) ? <video src={videoUrl(file)} preload="metadata" muted playsInline className={look} /> : <img src={fileUrl(file)} alt="" className={look} />
}

/** Its cover, and the pictures and videos of its page; `uploading` is shared with the button that sends the form. */
export const MediaFields = withForm({
  defaultValues: NEW_TACTIC,
  ...checkedBy(tacticSchema),
  props: { uploading: false, uploadError: null as Error | null, onUpload: (_: Upload): void => undefined },
  render: function MediaFields({ form, uploading, uploadError, onUpload }) {
    const labelled = (label: string) => uploading ? 'Uploading…' : label
    return (
      <FieldGroup title="Pictures and videos">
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
              <FileButton accept={PICTURE_TYPES} disabled={uploading} onPick={files => { onUpload({ files, keep: field.handleChange }) }}>{labelled('Pick a cover')}</FileButton>
              <field.Errors />
            </div>
          )}
        </form.AppField>
        <form.AppField name="media" mode="array">
          {field => (
            <div className="flex flex-col gap-3 text-sm">
              Pictures and videos on its page, in this order (optional)
              <EditableList items={field.state.value} keyOf={({ file }) => file} onMove={field.moveValue} onRemove={field.removeValue}>
                {({ file }, index) => (
                  <>
                    <Preview file={file} />
                    <form.AppField name={`media[${index}].caption`}>{caption => <caption.TextField label="Caption (optional)" />}</form.AppField>
                  </>
                )}
              </EditableList>
              <FileButton multiple accept={[...PICTURE_TYPES, ...VIDEO_TYPES]} disabled={uploading} onPick={files => { onUpload({ files, keep: file => { field.pushValue({ file, caption: '' }) } }) }}>{labelled('Add pictures or videos')}</FileButton>
              <field.Errors />
            </div>
          )}
        </form.AppField>
        <Refusal error={uploadError} />
      </FieldGroup>
    )
  }
})
