import type { DatabaseSync } from 'node:sqlite'
import { variableSchema, type Environment, type Environments, type Variable } from '../../shared/variables'
import { transaction } from '../database/connection'
import { UserError } from '../errors'
import type { SecretCodec } from './secrets'

export interface VariableChange {
  name: string
  /** Null removes the variable. */
  value: string | null
}

/** Names that suggest a credential, so values set by scripts are encrypted by default. */
const MAX_VARIABLES = 500
export const LOOKS_SECRET = /token|secret|password|passwd|api[_-]?key|credential|session/i

interface Row {
  id: string
  name: string
  value: string
  secret: number
  enabled: number
  literal: number
}

export function createEnvironmentService(db: DatabaseSync, codec: SecretCodec) {
  const rows = (environmentId: string): Row[] =>
    db
      .prepare(
        `SELECT id, name, value, is_secret AS secret, enabled,
           is_literal AS literal FROM environment_variables
         WHERE environment_id = ? ORDER BY rowid`
      )
      .all(environmentId) as unknown as Row[]

  async function variables(environmentId: string): Promise<Variable[]> {
    return Promise.all(
      rows(environmentId).map(async (row) => ({
        id: row.id,
        name: row.name,
        value: row.secret && row.value ? await codec.decrypt(row.value) : row.value,
        secret: row.secret === 1,
        enabled: row.enabled === 1,
        ...(row.literal === 1 && { literal: true })
      }))
    )
  }

  function globalsId(workspaceId: string): string {
    const found = db
      .prepare('SELECT id FROM environments WHERE workspace_id = ? AND is_global = 1')
      .get(workspaceId) as { id: string } | undefined
    if (found) return found.id
    const id = crypto.randomUUID()
    // An empty name cannot clash: user-created environments must have one.
    db.prepare(
      "INSERT INTO environments (id, workspace_id, name, is_global) VALUES (?, ?, '', 1)"
    ).run(id, workspaceId)
    return id
  }

  async function save(environmentId: string, list: Variable[]): Promise<void> {
    const prepared: Variable[] = []
    for (const variable of list) {
      if (!variable.name && !variable.value) continue
      const value =
        variable.secret && variable.value ? await codec.encrypt(variable.value) : variable.value
      prepared.push({ ...variable, value })
    }

    transaction(db, () => {
      if (!db.prepare('SELECT 1 FROM environments WHERE id = ?').get(environmentId)) {
        throw new UserError('That environment no longer exists.')
      }
      db.prepare('DELETE FROM environment_variables WHERE environment_id = ?').run(environmentId)
      const insert = db.prepare(
        `INSERT INTO environment_variables
           (id, environment_id, name, value, is_secret, enabled, is_literal)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      for (const v of prepared) {
        insert.run(v.id, environmentId, v.name, v.value, Number(v.secret), Number(v.enabled), Number(!!v.literal))
      }
    })
  }

  async function applyChanges(environmentId: string, changes: VariableChange[]): Promise<number> {
    const current = await variables(environmentId)
    const byName = new Map(current.map((v) => [v.name, v]))
    let rejected = 0

    for (const { name, value } of changes) {
      if (value === null) {
        byName.delete(name)
        continue
      }
      const existing = byName.get(name)
      const acceptable =
        variableSchema.shape.name.safeParse(name).data === name &&
        name !== '' &&
        value.length <= 100_000 &&
        (existing !== undefined || byName.size < MAX_VARIABLES)
      if (!acceptable) {
        rejected++
        continue
      }
      byName.set(name, {
        ...(existing ?? { id: crypto.randomUUID(), name, secret: LOOKS_SECRET.test(name) }),
        value,
        enabled: true,
        literal: value.includes('{{')
      })
    }
    await save(environmentId, [...byName.values()])
    return rejected
  }

  /** Reading and saving are separate steps, so scripts take turns. */
  let queue: Promise<unknown> = Promise.resolve()

  return {
    save,

    async load(workspaceId: string): Promise<Environments> {
      const environment = async (id: string, name: string): Promise<Environment> => ({
        id,
        name,
        variables: await variables(id)
      })
      const globals = globalsId(workspaceId)
      const named = db
        .prepare(
          `SELECT id, name FROM environments WHERE workspace_id = ? AND is_global = 0
           ORDER BY name COLLATE NOCASE`
        )
        .all(workspaceId) as unknown as { id: string; name: string }[]

      return {
        globals: await environment(globals, 'Globals'),
        environments: await Promise.all(named.map((e) => environment(e.id, e.name)))
      }
    },

    /** Applies what a script set, and reports how many changes were not acceptable. */
    apply(environmentId: string, changes: VariableChange[]): Promise<number> {
      const next = queue.then(() => applyChanges(environmentId, changes))
      queue = next.catch(() => {})
      return next
    }
  }
}

export type EnvironmentService = ReturnType<typeof createEnvironmentService>
