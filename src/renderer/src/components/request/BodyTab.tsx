import type { MultipartField, RequestDraft } from '@shared/request'
import { FileUp } from 'lucide-react'
import { CodeEditor } from '@/components/CodeEditor'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { prettyJson } from '@/lib/prettyJson'
import { newField } from '@/lib/request'
import { requestService } from '@/services/request.service'
import { useRequestStore } from '@/stores/request.store'
import { KeyValueEditor } from './KeyValueEditor'
import { OptionSelect } from './OptionSelect'

function jsonProblem(text: string): string | null {
  if (!text.trim()) return null
  try {
    // {{variables}} may stand in for numbers, so check with a stand-in value.
    JSON.parse(text.replace(/\{\{[^{}]*\}\}/g, '0'))
    return null
  } catch (error) {
    return (error as Error).message
  }
}

function MultipartValue({
  row,
  patch,
  label
}: {
  row: MultipartField
  patch: (change: Partial<MultipartField>) => void
  label: string
}) {
  const choose = async (): Promise<void> => {
    const reply = await requestService.pickFile()
    if (reply.ok && reply.data) patch({ fileToken: reply.data.token, fileName: reply.data.name })
  }
  return (
    <>
      <OptionSelect
        label={`${label} type`}
        value={row.kind}
        onChange={(kind) => patch({ kind })}
        options={[
          ['text', 'Text'],
          ['file', 'File']
        ]}
      />
      {row.kind === 'file' ? (
        <Button variant="outline" size="sm" className="min-w-0 flex-1 justify-start text-xs" onClick={() => void choose()}>
          <FileUp />
          <span className="truncate">{row.fileName ?? 'Choose file'}</span>
        </Button>
      ) : (
        <Input
          value={row.value}
          placeholder="Value"
          aria-label={`${label} value`}
          className="h-7 font-mono text-xs"
          onChange={(e) => patch({ value: e.target.value })}
        />
      )}
    </>
  )
}

export function BodyTab() {
  const body = useRequestStore((s) => s.draft.body)
  const update = useRequestStore((s) => s.update)
  const patch = (change: Partial<RequestDraft['body']>): void =>
    update({ body: { ...body, ...change } })
  const problem = body.type === 'json' ? jsonProblem(body.json) : null

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-3">
        <OptionSelect
          label="Body type"
          value={body.type}
          onChange={(type) => patch({ type })}
          options={[
            ['none', 'None'],
            ['json', 'JSON'],
            ['text', 'Raw Text'],
            ['urlencoded', 'Form URL Encoded'],
            ['multipart', 'Multipart Form Data']
          ]}
        />
        {body.type === 'json' && (
          <>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={!body.json.trim() || prettyJson(body.json) === null}
              onClick={() => patch({ json: prettyJson(body.json)! })}
            >
              Format
            </Button>
            {problem && <p className="truncate text-xs text-destructive">{problem}</p>}
          </>
        )}
      </div>

      {(body.type === 'json' || body.type === 'text') && (
        <div className="min-h-24 flex-1 rounded-md border">
          <CodeEditor
            key={body.type}
            label="Request body"
            language={body.type}
            value={body[body.type]}
            onChange={(value) => patch({ [body.type]: value })}
          />
        </div>
      )}
      {body.type === 'urlencoded' && (
        <KeyValueEditor noun="field" rows={body.urlencoded} onChange={(urlencoded) => patch({ urlencoded })} />
      )}
      {body.type === 'multipart' && (
        <KeyValueEditor
          noun="part"
          rows={body.multipart}
          createRow={newField}
          onChange={(multipart) => patch({ multipart })}
          renderValue={(row, change, label) => <MultipartValue row={row} patch={change} label={label} />}
        />
      )}
    </div>
  )
}
