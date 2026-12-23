import { jsonTokenAccept, jsonTokenFileHint, type ReviewedJsonFile, type TokenFileMode } from '../domain/workspace-import.ts'
import { readWorkspaceImportFiles } from './workspace-bundle.ts'
import type { SemanticBindings } from '../domain/colours.ts'
import type { Foundations } from '../domain/foundations.ts'
import { FileUpload } from './file-upload.tsx'
import { SelectInput } from './form-fields.tsx'

export function JsonFileUpload({ files, onChange, onReadingChange, existingFoundations, existingBindings }: {
  files: ReviewedJsonFile[]
  onChange: (update: (current: ReviewedJsonFile[]) => ReviewedJsonFile[]) => void
  onReadingChange: (reading: boolean) => void
  existingFoundations?: Foundations
  existingBindings?: SemanticBindings | undefined
}) {
  return <>
    <FileUpload accept={jsonTokenAccept} helper={jsonTokenFileHint} onReadingChange={onReadingChange}
      onFiles={async (selection, signal) => {
        const { reviewed, errors } = await readWorkspaceImportFiles(selection, signal, existingFoundations, existingBindings)
        if (signal.aborted) return
        if (reviewed.length) onChange(current => [...current, ...reviewed])
        if (errors.length) throw new Error(errors.join('\n'))
      }} />
    {files.length > 0 && <ul className="onboarding-list json-import-files" aria-label="Selected import files">
      {files.map(({ file, mode, artwork, result }, index) => <li key={index}>
        <strong>{file.name}</strong>
        {!artwork && Object.keys(result.foundations.colours).length > 0 && <SelectInput label="Colour mode" aria-label={`Colour mode for ${file.name}`} value={mode}
          onChange={event => {
            const nextMode = event.currentTarget.value as TokenFileMode
            onChange(current => current.map((entry, position) => position === index ? { ...entry, mode: nextMode } : entry))
          }}>
          <option value="shared">Both modes</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </SelectInput>}
        <button className="onboarding-button" type="button" aria-label={`Remove ${file.name}`}
          onClick={() => onChange(current => current.filter((_, position) => position !== index))}>Remove</button>
      </li>)}
    </ul>}
  </>
}
