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
  enabled: z.boolean(),
  /** Set by a script, so any `{{...}}` in it is data and is not expanded. */
  literal: z.boolean().optional()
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
  literal?: boolean
}

/** What `{{name}}` resolves to: enabled globals, overridden by the active environment. */
export function effectiveVariables(
  { globals, environments }: Environments,
  activeId: string | null
): Map<string, VariableValue> {
  const result = new Map<string, VariableValue>()
  const add = (environment: Environment | undefined, source: VariableValue['source']): void => {
    for (const { name, value, secret, enabled, literal } of environment?.variables ?? []) {
      if (enabled && name) result.set(name, { value, secret, source, ...(literal && { literal }) })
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

/** A string is expanded further; `{ literal }` is inserted exactly as it is. */
export type Found = string | { literal: string } | undefined

export const found = (variable: VariableValue | undefined, shown = variable?.value): Found =>
  variable === undefined ? undefined : variable.literal ? { literal: shown! } : shown

/** Limits how much text expansion may produce, so values that multiply cannot hang the app. */
export const expansionBudget = (): { left: number } => ({ left: 5_000_000 })

/** Replaces `{{name}}`. Unknown names are left as written and reported through `onMissing`. */
export function interpolate(
  text: string,
  lookup: (name: string) => Found,
  onMissing?: (name: string) => void,
  budget = expansionBudget(),
  open: ReadonlySet<string> = new Set()
): string {
  return text.replace(REFERENCE, (whole, name: string) => {
    if (open.has(name) || budget.left <= 0) return whole
    const match = lookup(name)
    if (match === undefined) {
      onMissing?.(name)
      return whole
    }
    const value = typeof match === 'string' ? match : match.literal
    if (value.length >= budget.left) return whole
    budget.left -= value.length + 1
    if (typeof match !== 'string' || open.size >= MAX_DEPTH) return value
    return interpolate(value, lookup, onMissing, budget, new Set([...open, name]))
  })
}
