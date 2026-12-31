import { resolve } from 'node:path'
import { build } from 'vite'

/** Worker threads need real JavaScript, so build the script worker before the tests run. */
export default async function buildScriptWorker(): Promise<void> {
  await build({
    configFile: false,
    logLevel: 'error',
    build: {
      ssr: resolve('src/main/scripting/worker.ts'),
      outDir: resolve('test-results/worker'),
      rollupOptions: { output: { entryFileNames: 'script-worker.mjs' } }
    }
  })
}
