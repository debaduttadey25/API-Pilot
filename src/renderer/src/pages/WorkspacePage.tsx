import { Columns2, Rows2 } from 'lucide-react'
import { useEffect } from 'react'
import { useGroupRef } from 'react-resizable-panels'
import { IconButton } from '@/components/IconButton'
import { OpenTabs } from '@/components/request/OpenTabs'
import { RequestTabs } from '@/components/request/RequestTabs'
import { UrlBar } from '@/components/request/UrlBar'
import { ResolvedUrl } from '@/components/request/ResolvedUrl'
import { RequestTitle } from '@/components/request/RequestTitle'
import { ResponsePanel } from '@/components/response/ResponsePanel'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { useUiStore } from '@/stores/ui.store'

/** Request on one side, response on the other. */
export function WorkspacePage() {
  const { splitOrientation, requestPanePercent, layoutResetCount } = useUiStore()
  const toggleSplit = useUiStore((state) => state.toggleSplit)
  const setRequestPanePercent = useUiStore((state) => state.setRequestPanePercent)
  const groupRef = useGroupRef()
  const stacked = splitOrientation === 'vertical'

  useEffect(() => {
    if (layoutResetCount === 0) return
    const { requestPanePercent: percent } = useUiStore.getState()
    groupRef.current?.setLayout({ request: percent, response: 100 - percent })
  }, [layoutResetCount, groupRef])

  return (
    <ResizablePanelGroup
      groupRef={groupRef}
      orientation={splitOrientation}
      defaultLayout={{ request: requestPanePercent, response: 100 - requestPanePercent }}
      onLayoutChanged={(layout) => {
        if (layout['request'] !== undefined) setRequestPanePercent(layout['request'])
      }}
    >
      <ResizablePanel id="request" minSize="20%">
        <section aria-label="Request" className="flex h-full flex-col">
          <OpenTabs />
          <header className="flex h-9 shrink-0 items-center justify-between border-b pr-1 pl-3">
            <RequestTitle />
            <IconButton
              label={stacked ? 'Split side by side' : 'Split top and bottom'}
              className="size-7"
              onClick={toggleSplit}
            >
              {stacked ? <Columns2 /> : <Rows2 />}
            </IconButton>
          </header>
          <UrlBar />
          <ResolvedUrl />
          <RequestTabs />
        </section>
      </ResizablePanel>

      <ResizableHandle withHandle />

      <ResizablePanel id="response" minSize="20%">
        <section aria-label="Response" className="flex h-full flex-col">
          <header className="flex h-9 shrink-0 items-center border-b px-3">
            <h2 className="text-xs font-semibold text-muted-foreground">Response</h2>
          </header>
          <div className="min-h-0 flex-1 overflow-auto">
            <ResponsePanel />
          </div>
        </section>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
