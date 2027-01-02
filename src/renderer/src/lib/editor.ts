import { openSearchPanel } from '@codemirror/search'
import { EditorView } from '@codemirror/view'

/** Opens the find panel on the response viewer. False if no viewer is on screen. */
export function openResponseSearch(): boolean {
  const element = document.querySelector<HTMLElement>('[data-response-editor] .cm-editor')
  const view = element && EditorView.findFromDOM(element)
  if (!view) return false
  openSearchPanel(view)
  return true
}
