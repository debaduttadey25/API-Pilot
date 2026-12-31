import { TitleBar } from '@/components/layout/TitleBar'
import { StartupPage } from '@/pages/StartupPage'

export default function App() {
  return (
    <div className="flex h-screen flex-col">
      <TitleBar />
      <main className="min-h-0 flex-1 overflow-auto">
        <StartupPage />
      </main>
    </div>
  )
}
