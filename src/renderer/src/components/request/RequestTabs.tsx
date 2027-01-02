import { CodeEditor } from '@/components/CodeEditor'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useRequestStore } from '@/stores/request.store'
import { AuthTab } from './AuthTab'
import { BodyTab } from './BodyTab'
import { KeyValueEditor } from './KeyValueEditor'
import { OptionsTab } from './OptionsTab'

const PRE_REQUEST_HINT = "// pm.request.headers.set('X-Request-Time', Date.now())"
const TEST_HINT = "// pm.test('status is 200', () => pm.expect(pm.response.code).to.equal(200))"

export function RequestTabs() {
  const tabId = useRequestStore((s) => s.id)
  const draft = useRequestStore((s) => s.draft)
  const update = useRequestStore((s) => s.update)
  const setParams = useRequestStore((s) => s.setParams)

  const count = (rows: { enabled: boolean; key: string }[]): number =>
    rows.filter((r) => r.enabled && r.key).length

  const tabs = [
    ['params', 'Params', count(draft.params)],
    ['headers', 'Headers', count(draft.headers)],
    ['auth', 'Authorization', draft.auth.type !== 'none'],
    ['body', 'Body', draft.body.type !== 'none'],
    ['pre', 'Pre-request Script', draft.preRequestScript.trim() !== ''],
    ['tests', 'Tests', draft.testScript.trim() !== ''],
    ['options', 'Options', false]
  ] as const

  return (
    <Tabs defaultValue="params" className="min-h-0 flex-1 gap-0">
      <TabsList variant="line" className="w-full justify-start overflow-x-auto overflow-y-hidden border-b px-2">
        {tabs.map(([id, label, marker]) => (
          <TabsTrigger key={id} value={id} className="flex-none text-xs">
            {label}
            {typeof marker === 'number' && marker > 0 && (
              <span className="text-muted-foreground">({marker})</span>
            )}
            {marker === true && <span className="size-1.5 rounded-full bg-primary" aria-hidden />}
          </TabsTrigger>
        ))}
      </TabsList>

      {/* Remounted per open request, so undo history and reveals never cross between them. */}
      <div key={tabId} className="min-h-0 flex-1 overflow-auto p-3">
        <TabsContent value="params">
          <KeyValueEditor noun="parameter" rows={draft.params} onChange={setParams} />
        </TabsContent>
        <TabsContent value="headers">
          <KeyValueEditor noun="header" rows={draft.headers} onChange={(headers) => update({ headers })} />
        </TabsContent>
        <TabsContent value="auth">
          <AuthTab />
        </TabsContent>
        <TabsContent value="body" className="h-full">
          <BodyTab />
        </TabsContent>
        <TabsContent value="pre" className="h-full">
          <div className="h-full min-h-24 rounded-md border">
            <CodeEditor
              label="Pre-request script"
              language="javascript"
              placeholder={PRE_REQUEST_HINT}
              value={draft.preRequestScript}
              onChange={(preRequestScript) => update({ preRequestScript })}
            />
          </div>
        </TabsContent>
        <TabsContent value="tests" className="h-full">
          <div className="h-full min-h-24 rounded-md border">
            <CodeEditor
              label="Test script"
              language="javascript"
              placeholder={TEST_HINT}
              value={draft.testScript}
              onChange={(testScript) => update({ testScript })}
            />
          </div>
        </TabsContent>
        <TabsContent value="options">
          <OptionsTab />
        </TabsContent>
      </div>
    </Tabs>
  )
}
