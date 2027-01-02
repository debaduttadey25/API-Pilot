import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { REQUEST_PANE_DEFAULT_PERCENT, SIDEBAR_WIDTH } from '@/lib/layout'
import type { SectionId } from '@/lib/sections'

export type SplitOrientation = 'vertical' | 'horizontal'
export type DialogId = 'search' | 'settings'
export type ResponseTab = 'pretty' | 'raw' | 'preview' | 'headers' | 'cookies' | 'tests' | 'console'

interface UiState {
  activeSection: SectionId
  sidebarVisible: boolean
  sidebarWidth: number
  splitOrientation: SplitOrientation
  requestPanePercent: number
  /** Bumped by resetLayout so mounted panels can resize themselves. */
  layoutResetCount: number
  dialog: DialogId | null
  /** Kept between sends, so the same view stays open. */
  responseTab: ResponseTab
  workspaceId: string | null
  /** IDs of open collections and folders. */
  expanded: string[]
  /** Selected environment per workspace. */
  activeEnvironments: Record<string, string>

  setActiveEnvironment: (workspaceId: string, environmentId: string | null) => void
  setWorkspaceId: (id: string) => void
  toggleExpanded: (id: string) => void
  expand: (ids: string[]) => void
  setResponseTab: (tab: ResponseTab) => void
  showSection: (section: SectionId) => void
  /** Activity bar behaviour: picking the open section again hides the sidebar. */
  selectSection: (section: SectionId) => void
  toggleSidebar: () => void
  toggleSplit: () => void
  setSidebarWidth: (width: number) => void
  setRequestPanePercent: (percent: number) => void
  resetLayout: () => void
  setDialog: (dialog: DialogId | null) => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      activeSection: 'collections',
      sidebarVisible: true,
      sidebarWidth: SIDEBAR_WIDTH.default,
      splitOrientation: 'vertical',
      requestPanePercent: REQUEST_PANE_DEFAULT_PERCENT,
      layoutResetCount: 0,
      dialog: null,
      responseTab: 'pretty',
      workspaceId: null,
      expanded: [],
      activeEnvironments: {},

      setActiveEnvironment: (workspaceId, environmentId) =>
        set(({ activeEnvironments }) => ({
          activeEnvironments: { ...activeEnvironments, [workspaceId]: environmentId ?? '' }
        })),
      setWorkspaceId: (workspaceId) => set({ workspaceId }),
      toggleExpanded: (id) =>
        set(({ expanded }) => ({
          expanded: expanded.includes(id) ? expanded.filter((e) => e !== id) : [...expanded, id]
        })),
      expand: (ids) => set(({ expanded }) => ({ expanded: [...new Set([...expanded, ...ids])] })),

      setResponseTab: (responseTab) => set({ responseTab }),

      showSection: (activeSection) => set({ activeSection, sidebarVisible: true }),
      selectSection: (section) =>
        set((state) => ({
          activeSection: section,
          sidebarVisible: !(state.sidebarVisible && state.activeSection === section)
        })),
      toggleSidebar: () => set((state) => ({ sidebarVisible: !state.sidebarVisible })),
      toggleSplit: () =>
        set((state) => ({
          splitOrientation: state.splitOrientation === 'vertical' ? 'horizontal' : 'vertical'
        })),
      setSidebarWidth: (sidebarWidth) => set({ sidebarWidth }),
      setRequestPanePercent: (requestPanePercent) => set({ requestPanePercent }),
      resetLayout: () =>
        set((state) => ({
          sidebarVisible: true,
          sidebarWidth: SIDEBAR_WIDTH.default,
          splitOrientation: 'vertical',
          requestPanePercent: REQUEST_PANE_DEFAULT_PERCENT,
          layoutResetCount: state.layoutResetCount + 1
        })),
      setDialog: (dialog) => set({ dialog })
    }),
    {
      name: 'api-pilot-ui',
      version: 1,
      partialize: (state) => ({
        activeSection: state.activeSection,
        sidebarVisible: state.sidebarVisible,
        sidebarWidth: state.sidebarWidth,
        splitOrientation: state.splitOrientation,
        requestPanePercent: state.requestPanePercent,
        workspaceId: state.workspaceId,
        expanded: state.expanded,
        activeEnvironments: state.activeEnvironments
      })
    }
  )
)
