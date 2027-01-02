import type { HttpResponse, SendResult } from '@shared/response'
import { useMemo } from 'react'
import { CodeEditor } from '@/components/CodeEditor'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { bodyKind, contentType, type BodyKind } from '@/lib/contentType'
import { parseCookies } from '@/lib/cookies'
import { formatBytes, formatDuration, statusHint, statusTone } from '@/lib/format'
import { prettyJson } from '@/lib/prettyJson'
import { cn } from '@/lib/utils'
import { useUiStore, type ResponseTab } from '@/stores/ui.store'
import { CookiesView } from './CookiesView'
import { ErrorView } from './ErrorView'
import { HeadersView } from './HeadersView'
import { PreviewView } from './PreviewView'
import { ResponseActions } from './ResponseActions'
import { TestResults } from './TestResults'

const TONE = {
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  destructive: 'bg-destructive/15 text-destructive',
  neutral: 'bg-muted text-muted-foreground'
}

const HIGHLIGHT: Record<BodyKind, 'json' | 'html' | 'xml' | 'text'> = {
  json: 'json',
  html: 'html',
  xml: 'xml',
  svg: 'xml',
  image: 'text',
  text: 'text'
}

function TextBody({ response, value, language }: {
  response: HttpResponse
  value: string
  language: 'json' | 'html' | 'xml' | 'text'
}) {
  if (response.isBinary) {
    return (
      <p className="p-4 text-muted-foreground">
        Binary content ({formatBytes(response.size)}) is not shown. Download it to open it.
      </p>
    )
  }
  if (!response.body) return <p className="p-4 text-muted-foreground">The response has no body.</p>
  return (
    <div data-response-editor className="h-full">
      <CodeEditor readOnly label="Response body" language={language} value={value} />
    </div>
  )
}

export function ResponseView({ result }: { result: SendResult }) {
  const { tests, logs, scriptError } = result
  const response = result.ok ? result.response : null

  const view = useMemo(() => {
    if (!response) return null
    const kind = bodyKind(contentType(response.headers))
    // Some APIs label JSON as plain text, so look at the first character as well.
    const formatted =
      kind === 'json' || /^\s*[[{]/.test(response.body) ? prettyJson(response.body) : null
    return { kind, formatted, cookies: parseCookies(response.headers) }
  }, [response])

  const tabs: [ResponseTab, string][] = []
  if (view && response) {
    tabs.push(
      ['pretty', 'Pretty'],
      ['raw', 'Raw'],
      ['preview', 'Preview'],
      ['headers', `Headers (${response.headers.length})`],
      ['cookies', `Cookies (${view.cookies.length})`]
    )
  }
  if (tests.length > 0) tabs.push(['tests', 'Test results'])
  if (logs.length > 0) tabs.push(['console', 'Console'])

  const chosen = useUiStore((s) => s.responseTab)
  const setTab = useUiStore((s) => s.setResponseTab)
  const tab = tabs.some(([id]) => id === chosen) ? chosen : tabs[0]?.[0]

  const passed = tests.filter((t) => t.passed).length
  const hint = response && statusHint(response.status)
  const isText = !!response && !response.isBinary && response.body !== ''

  return (
    <div className="flex h-full flex-col">
      {response && view ? (
        <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-3 border-b py-1 pr-1 pl-3 text-xs">
          <span data-testid="status" className={cn('rounded px-2 py-0.5 font-mono font-semibold', TONE[statusTone(response.status)])}>
            {response.status} {response.statusText}
          </span>
          <span className="text-muted-foreground">{formatDuration(response.timeMs)}</span>
          <span className="text-muted-foreground">{formatBytes(response.size)}</span>
          {response.redirects > 0 && (
            <span className="truncate text-muted-foreground">
              Redirected {response.redirects}× to {response.finalUrl}
            </span>
          )}
          {response.truncated && (
            <span className="text-warning">Cut off at 10 MB; download saves only that part</span>
          )}
          <ResponseActions
            text={isText ? (tab === 'pretty' && view.formatted) || response.body : null}
            searchable={isText && (tab === 'pretty' || tab === 'raw')}
          />
        </div>
      ) : (
        !result.ok && <ErrorView error={result.error} />
      )}
      {hint && <p className="shrink-0 border-b px-3 py-1.5 text-xs text-destructive">{hint}</p>}
      {!!result.unresolved?.length && (
        <p className="shrink-0 border-b px-3 py-1.5 text-xs text-warning">
          Sent as written because these are undefined: {result.unresolved.join(', ')}
        </p>
      )}
      {scriptError && (
        <p role="alert" className="shrink-0 border-b px-3 py-1.5 text-xs text-destructive">
          Test script error: {scriptError}
        </p>
      )}

      {tab && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as ResponseTab)} className="min-h-0 flex-1 gap-0">
          <TabsList variant="line" className="w-full justify-start overflow-x-auto overflow-y-hidden border-b px-2">
            {tabs.map(([id, label]) => (
              <TabsTrigger key={id} value={id} className="flex-none text-xs">
                {label}
                {id === 'tests' && (
                  <span className={passed === tests.length ? 'text-success' : 'text-destructive'}>
                    {passed}/{tests.length}
                  </span>
                )}
              </TabsTrigger>
            ))}
          </TabsList>

          {response && view && (
            <>
              <TabsContent value="pretty" className="min-h-0">
                <TextBody response={response} value={view.formatted ?? response.body} language={HIGHLIGHT[view.kind === 'text' && view.formatted ? 'json' : view.kind]} />
              </TabsContent>
              <TabsContent value="raw" className="min-h-0">
                <TextBody response={response} value={response.body} language="text" />
              </TabsContent>
              <TabsContent value="preview" className="min-h-0">
                <PreviewView response={response} kind={view.kind} />
              </TabsContent>
              <TabsContent value="headers" className="min-h-0">
                <HeadersView headers={response.headers} />
              </TabsContent>
              <TabsContent value="cookies" className="min-h-0">
                <CookiesView cookies={view.cookies} />
              </TabsContent>
            </>
          )}
          <TabsContent value="tests" className="min-h-0">
            <TestResults tests={tests} />
          </TabsContent>
          <TabsContent value="console" className="min-h-0 overflow-auto p-3">
            <pre className="font-mono text-xs whitespace-pre-wrap select-text">{logs.join('\n')}</pre>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
