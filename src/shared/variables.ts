import { z } from 'zod'

const id = z.string().min(1).max(100)

export const variableSchema = z.object({
  id,
  name: z
    .string()
    .trim()
    .max(120)
    .regex(/^[^{}]*$/, 'Names cannot contain braces.'),
  value: z.string().max(100_000),
  secret: z.boolean(),
  enabled: z.boolean()
})
export type Variable = z.infer<typeof variableSchema>

export const loadEnvironmentsSchema = z.object({ workspaceId: id })
export const saveVariablesSchema = z.object({
  environmentId: id,
  variables: z.array(variableSchema).max(500)
})

export interface Environment {
  id: string
  name: string
  variables: Variable[]
}

export interface Environments {
  /** Apply in every environment of the workspace. */
  globals: Environment
  environments: Environment[]
}

export interface VariableValue {
  value: string
  secret: boolean
  source: 'global' | 'environment'
}

/** What `{{name}}` resolves to: enabled globals, overridden by the active environment. */
export function effectiveVariables(
  { globals, environments }: Environments,
  activeId: string | null
): Map<string, VariableValue> {
  const result = new Map<string, VariableValue>()
  const add = (environment: Environment | undefined, source: VariableValue['source']): void => {
    for (const { name, value, secret, enabled } of environment?.variables ?? []) {
      if (enabled && name) result.set(name, { value, secret, source })
    }
  }
  add(globals, 'global')
  add(environments.find((e) => e.id === activeId), 'environment')
  return result
}

const REFERENCE = /\{\{\s*([^{}]+?)\s*\}\}/g
/** Values may refer to other variables; this stops cycles. */
const MAX_DEPTH = 5

export const referencedNames = (text: string): string[] =>
  [...text.matchAll(REFERENCE)].map((match) => match[1]!)

/** Replaces `{{name}}`. Unknown names are left as written and reported through `onMissing`. */
export function interpolate(
  text: string,
  lookup: (name: string) => string | undefined,
  onMissing?: (name: string) => void,
  depth = 0
): string {
  return text.replace(REFERENCE, (whole, name: string) => {
    const value = lookup(name)
    if (value === undefined) {
      onMissing?.(name)
      return whole
    }
    return depth < MAX_DEPTH ? interpolate(value, lookup, onMissing, depth + 1) : value
  })
}
