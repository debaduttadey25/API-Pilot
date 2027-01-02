import type { HttpResponse } from '@shared/response'
import type { BodyKind } from '@/lib/contentType'

function imageSource(response: HttpResponse, kind: BodyKind): string | undefined {
  if (kind === 'svg' && !response.truncated) {
    // Loaded as an image, so scripts inside the SVG never run.
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(response.body)}`
  }
  return response.imagePreview
}

export function PreviewView({ response, kind }: { response: HttpResponse; kind: BodyKind }) {
  const image = imageSource(response, kind)
  if (image) {
    return (
      <div className="flex h-full items-center justify-center overflow-auto p-3">
        <img src={image} alt="Response preview" className="max-h-full max-w-full object-contain" />
      </div>
    )
  }
  if (kind === 'html' && response.body) {
    return (
      <div className="flex h-full flex-col">
        <p className="shrink-0 border-b px-3 py-1 text-xs text-muted-foreground">
          Static preview: scripts, remote images and remote styles are blocked.
        </p>
        {/* An empty sandbox gives the page no scripts, forms, popups or access to the app. */}
        <iframe title="HTML preview" sandbox="" srcDoc={response.body} className="min-h-0 flex-1 bg-white" />
      </div>
    )
  }
  return <p className="p-4 text-muted-foreground">Preview is available for HTML and images.</p>
}
