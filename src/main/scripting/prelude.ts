/**
 * Runs inside QuickJS, not Node. It receives plain JSON and leaves plain JSON behind.
 * Written as source text so nothing from the host process can be captured by accident.
 */
export const PRELUDE = String.raw`
const __out = { tests: [], logs: [], overrides: {}, changes: [] }
const __fmt = (v) => {
  if (typeof v === 'string') return v
  try { return JSON.stringify(v) ?? String(v) } catch { return String(v) }
}
const __log = (...args) => {
  if (__out.logs.length < 200) __out.logs.push(args.map(__fmt).join(' ').slice(0, 4000))
}
const console = { log: __log, info: __log, warn: __log, error: __log, debug: __log }

const __equal = (a, b) => {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length &&
    keys.every((k) => Object.prototype.hasOwnProperty.call(b, k) && __equal(a[k], b[k]))
}
const __type = (v) => v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v

function __expect(actual, negated) {
  const check = (pass, phrase) => {
    if (pass === negated) {
      throw new Error('expected ' + __fmt(actual).slice(0, 200) + (negated ? ' not ' : ' ') + phrase)
    }
    return api
  }
  const api = {
    equal: (v) => check(actual === v, 'to equal ' + __fmt(v)),
    eql: (v) => check(__equal(actual, v), 'to deeply equal ' + __fmt(v)),
    include: (v) => check(
      typeof actual === 'string' || Array.isArray(actual)
        ? actual.includes(v)
        : !!actual && Object.entries(v).every(([k, x]) => __equal(actual[k], x)),
      'to include ' + __fmt(v)),
    above: (n) => check(actual > n, 'to be above ' + n),
    below: (n) => check(actual < n, 'to be below ' + n),
    a: (t) => check(__type(actual) === t, 'to be a ' + t),
    property: (name, ...rest) => check(
      actual != null && Object.prototype.hasOwnProperty.call(actual, name) &&
        (rest.length === 0 || __equal(actual[name], rest[0])),
      'to have property ' + name),
    lengthOf: (n) => check(actual != null && actual.length === n, 'to have length ' + n),
    match: (re) => check(re.test(actual), 'to match ' + re),
    get not() { return __expect(actual, !negated) },
    get to() { return api },
    get be() { return api },
    get have() { return api },
    get ok() { return check(!!actual, 'to be truthy') },
    get true() { return check(actual === true, 'to be true') },
    get false() { return check(actual === false, 'to be false') },
    get null() { return check(actual === null, 'to be null') },
    get undefined() { return check(actual === undefined, 'to be undefined') }
  }
  api.an = api.a
  return api
}

const __headers = (list) => ({
  get: (name) => list.find(([n]) => n.toLowerCase() === String(name).toLowerCase())?.[1],
  has: (name) => list.some(([n]) => n.toLowerCase() === String(name).toLowerCase())
})

const pm = {
  expect: (v) => __expect(v, false),
  test: (name, fn) => {
    try {
      const result = fn()
      if (result && typeof result.then === 'function') throw new Error('async tests are not supported')
      __out.tests.push({ name: String(name), passed: true })
    } catch (e) {
      __out.tests.push({ name: String(name), passed: false, error: String((e && e.message) || e) })
    }
  }
}

if (__input.response) {
  const r = __input.response
  pm.response = {
    code: r.status,
    status: r.statusText,
    responseTime: r.timeMs,
    headers: __headers(r.headers),
    text: () => r.body,
    json: () => JSON.parse(r.body)
  }
}

const __scope = (values) => {
  const map = new Map(Object.entries(values || {}))
  return {
    map,
    api: {
      get: (name) => map.get(String(name)),
      has: (name) => map.has(String(name))
    }
  }
}
const __variables = __scope(__input.variables && __input.variables.effective)
const __environment = __scope(__input.variables && __input.variables.environment)
const __remember = (name, value) => {
  Object.defineProperty(__out.overrides, name, { value, enumerable: true, configurable: true })
}

pm.variables = {
  ...__variables.api,
  set: (name, value) => {
    __variables.map.set(String(name), String(value))
    __remember(String(name), String(value))
  }
}
pm.environment = {
  ...__environment.api,
  set: (name, value) => {
    __environment.map.set(String(name), String(value))
    pm.variables.set(name, value)
    __out.changes.push({ name: String(name), value: String(value) })
  },
  unset: (name) => {
    __environment.map.delete(String(name))
    __variables.map.delete(String(name))
    __out.changes.push({ name: String(name), value: null })
  }
}

const __request = __input.request
pm.request = {
  get method() { return __request.method },
  set method(v) { __request.method = String(v).toUpperCase() },
  get url() { return __request.url },
  set url(v) { __request.url = String(v) },
  get body() { return __request.body },
  set body(v) { __request.body = typeof v === 'string' ? v : JSON.stringify(v) },
  headers: {
    get: (name) => __headers(__request.headers).get(name),
    has: (name) => __headers(__request.headers).has(name),
    remove: (name) => {
      __request.headers = __request.headers.filter(([n]) => n.toLowerCase() !== String(name).toLowerCase())
    },
    set: (name, value) => {
      pm.request.headers.remove(name)
      __request.headers.push([String(name), String(value)])
    }
  }
}
`
