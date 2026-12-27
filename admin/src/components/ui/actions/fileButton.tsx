import { ImagePlus } from 'lucide-react'
import { buttonVariants } from './button'

/** Opens the device's file picker. */
export function FileButton({ children, accept, multiple = false, disabled = false, onPick }: {
  children: string;
  /** The types it offers. */
  accept: readonly string[];
  multiple?: boolean;
  disabled?: boolean;
  onPick: (files: File[]) => void;
}) {
  return (
    <label className={buttonVariants({ variant: 'outline', size: 'sm', className: 'cursor-pointer self-start has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:pointer-events-none has-disabled:opacity-50' })}>
      <input
        type="file"
        accept={accept.join(',')}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={event => {
          const files = [...event.target.files ?? []]
          // The same file picked again is a change too
          event.target.value = ''
          if (files.length > 0) onPick(files)
        }}
      />
      <ImagePlus aria-hidden className="size-4" />
      {children}
    </label>
  )
}
