import { html } from '@codemirror/lang-html'
import { javascript } from '@codemirror/lang-javascript'
import { json } from '@codemirror/lang-json'
import { xml } from '@codemirror/lang-xml'
import { search } from '@codemirror/search'
import { EditorState } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { placeholder as placeholderText } from '@codemirror/view'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useRef } from 'react'

const LANGUAGES = { json, javascript, html, xml, text: () => [] }

interface CodeEditorProps {
  value: string
  language: keyof typeof LANGUAGES
  label: string
  placeholder?: string
  readOnly?: boolean
  onChange?: (value: string) => void
}

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '12px', backgroundColor: 'var(--background)' },
  '.cm-scroller': { fontFamily: 'var(--font-mono)' },
  '.cm-gutters': { backgroundColor: 'var(--background)' },
  '.cm-panels': { backgroundColor: 'var(--card)', color: 'var(--foreground)' },
  '.cm-panel.cm-search': { padding: '6px 28px 6px 8px', fontFamily: 'var(--font-sans)' },
  '.cm-panel.cm-search label': { fontSize: '12px', verticalAlign: 'middle' },
  '.cm-panel.cm-search .cm-textfield, .cm-panel.cm-search .cm-button': {
    fontSize: '12px',
    padding: '3px 10px',
    borderRadius: '6px',
    border: '1px solid var(--border)',
    background: 'var(--background)',
    color: 'var(--foreground)',
    verticalAlign: 'middle'
  },
  '.cm-panel.cm-search .cm-textfield': { width: '14rem' }
})

/** CodeMirror renders only the visible lines, which keeps large bodies responsive. */
export function CodeEditor(props: CodeEditorProps) {
  const { value, language, label, placeholder, readOnly = false } = props
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChange = useRef(props.onChange)
  const latest = useRef(value)
  onChange.current = props.onChange
  latest.current = value

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      doc: latest.current,
      extensions: [
        basicSetup,
        // First in precedence over oneDark's background.
        theme,
        oneDark,
        LANGUAGES[language](),
        search({ top: true }),
        placeholder ? placeholderText(placeholder) : [],
        readOnly ? [EditorState.readOnly.of(true), EditorView.lineWrapping] : [],
        EditorView.contentAttributes.of({ 'aria-label': label }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange.current?.(update.state.doc.toString())
        })
      ]
    })
    view.current = editor
    return () => editor.destroy()
  }, [language, label, placeholder, readOnly])

  useEffect(() => {
    const editor = view.current
    if (!editor || editor.state.doc.toString() === value) return
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } })
  }, [value])

  return <div ref={host} className="h-full min-h-0 overflow-hidden select-text" />
}
