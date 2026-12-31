import type { RequestDraft } from '@shared/request'
import { useRequestStore } from '@/stores/request.store'
import { Field } from './Field'
import { OptionSelect } from './OptionSelect'

export function AuthTab() {
  const auth = useRequestStore((s) => s.draft.auth)
  const update = useRequestStore((s) => s.update)
  const patch = (change: Partial<RequestDraft['auth']>): void =>
    update({ auth: { ...auth, ...change } })

  return (
    <div className="max-w-xl space-y-3">
      <OptionSelect
        label="Authorization type"
        value={auth.type}
        onChange={(type) => patch({ type })}
        options={[
          ['none', 'No Auth'],
          ['bearer', 'Bearer Token'],
          ['basic', 'Basic Auth'],
          ['apikey', 'API Key']
        ]}
      />
      {auth.type === 'bearer' && (
        <Field label="Token" secret value={auth.bearerToken} onChange={(e) => patch({ bearerToken: e.target.value })} />
      )}
      {auth.type === 'basic' && (
        <>
          <Field label="Username" value={auth.username} onChange={(e) => patch({ username: e.target.value })} />
          <Field label="Password" secret value={auth.password} onChange={(e) => patch({ password: e.target.value })} />
        </>
      )}
      {auth.type === 'apikey' && (
        <>
          <Field label="Key name" placeholder="X-API-Key" value={auth.apiKeyName} onChange={(e) => patch({ apiKeyName: e.target.value })} />
          <Field label="Key value" secret value={auth.apiKeyValue} onChange={(e) => patch({ apiKeyValue: e.target.value })} />
          <OptionSelect
            label="Add API key to"
            value={auth.apiKeyIn}
            onChange={(apiKeyIn) => patch({ apiKeyIn })}
            options={[
              ['header', 'Send as header'],
              ['query', 'Send as query parameter']
            ]}
          />
        </>
      )}
    </div>
  )
}
