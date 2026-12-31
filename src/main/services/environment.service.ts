import type { DatabaseSync } from 'node:sqlite'
import type { Environment, Environments, Variable } from '../../shared/variables'
import { transaction } from '../database/connection'
import { UserError } from '../errors'
import type { SecretCodec } from './secrets'

export interface VariableChange {
  name: string
  /** Null removes the variable. */
  value: string | null
}

/** Names that suggest a credential, so values set by scripts are encrypted by default. */
const LOOKS_SECRET = /token|secret|password|passwd|api[_-]?key|credential|session/i

interface Row {
  id: string
  name: string
  value: string
  secret: number
  enabled: number
}

export function createEnvironmentService(db: DatabaseSync, codec: SecretCodec) {
  const rows = (environmentId: string): Row[] =>
    db
      .prepare(
        `SELECT id, name, value, is_secret AS secret, enabled FROM environment_variables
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
        enabled: row.enabled === 1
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
        `INSERT INTO environment_variables (id, environment_id, name, value, is_secret, enabled)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      for (const v of prepared) {
        insert.run(v.id, environmentId, v.name, v.value, Number(v.secret), Number(v.enabled))
      }
    })
  }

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

    /** Applies what a script set. Existing variables keep their secret flag. */
    async apply(environmentId: string, changes: VariableChange[]): Promise<void> {
      let list = await variables(environmentId)
      for (const { name, value } of changes) {
        const existing = list.find((v) => v.name === name)
        if (value === null) list = list.filter((v) => v.name !== name)
        else if (existing) Object.assign(existing, { value, enabled: true })
        else {
          list.push({
            id: crypto.randomUUID(),
            name,
            value,
            secret: LOOKS_SECRET.test(name),
            enabled: true
          })
        }
      }
      await save(environmentId, list)
    }
  }
}

export type EnvironmentService = ReturnType<typeof createEnvironmentService>
