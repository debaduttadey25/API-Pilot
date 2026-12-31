import { useEffect } from 'react'
import { usePanelRef } from 'react-resizable-panels'
import { ActivityBar } from '@/components/sidebar/ActivityBar'
import { SidebarPanel } from '@/components/sidebar/SidebarPanel'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { SIDEBAR_WIDTH } from '@/lib/layout'
import { WorkspacePage } from '@/pages/WorkspacePage'
import { useUiStore } from '@/stores/ui.store'
import { TitleBar } from './TitleBar'

export function AppShell() {
  const sidebarVisible = useUiStore((state) => state.sidebarVisible)
  const layoutResetCount = useUiStore((state) => state.layoutResetCount)
  const setSidebarWidth = useUiStore((state) => state.setSidebarWidth)
  const sidebarRef = usePanelRef()

  useEffect(() => {
    if (layoutResetCount > 0) sidebarRef.current?.resize(`${SIDEBAR_WIDTH.default}px`)
  }, [layoutResetCount, sidebarRef])

  return (
    <div className="flex h-screen flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <ActivityBar />
        <ResizablePanelGroup orientation="horizontal" className="min-w-0 flex-1">
          {sidebarVisible && (
            <>
              <ResizablePanel
                id="sidebar"
                panelRef={sidebarRef}
                // Read once on mount: the panel owns its size while it is being dragged.
                defaultSize={`${useUiStore.getState().sidebarWidth}px`}
                minSize={`${SIDEBAR_WIDTH.min}px`}
                maxSize={`${SIDEBAR_WIDTH.max}px`}
                groupResizeBehavior="preserve-pixel-size"
                onResize={(size) => setSidebarWidth(Math.round(size.inPixels))}
              >
                <SidebarPanel />
              </ResizablePanel>
              <ResizableHandle aria-label="Resize sidebar" />
            </>
          )}
          <ResizablePanel id="workspace" minSize="420px">
            <main className="h-full">
              <WorkspacePage />
            </main>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  )
}
