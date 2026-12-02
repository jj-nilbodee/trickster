// Login with Discord and keep progress in sync across devices.
//
// The pages keep saving to localStorage exactly as before. This file watches localStorage writes to the
// keys listed by `synced()` (ticks, hidden rows, calculators, characters) and sends them to the guild bot's
// API on Vercel, which stores them in Supabase. On each page load it pulls what other devices saved first,
// so the page's scripts read the newest ticks. Per key, the newer write wins.
//
// The first time a device logs in, what it already has is merged with what is saved (ticks from both are
// kept), so nobody loses progress made before logging in.
import { reactive } from 'vue'

export const API = 'https://trickster-guild-bot.vercel.app'
export const CHARS_KEY = 'my-chars-v1'
const TOKEN = 'tt-auth'
const META = 'tt-sync-meta'
const USER = 'tt-user'
const FIRST_WAIT_MS = 4000

/** Which localStorage keys are progress worth syncing (UI things like folded sections stay per device). */
export function synced(k: string): boolean {
  return /-v\d+(-char)?$/.test(k) && !k.includes('hide-done') && !k.startsWith('tt-')
}

export interface User { id: string; name: string; avatar: string }
export interface MyChar { c: string; j: string; n?: string; l?: number }
export interface GuildChar { name: string; char_id: string; job: string; level: number }
interface Entry { v: string | null; t: number }
type Entries = Record<string, Entry>
/** user: who this device last synced as; t: when each key was last written; d: keys not sent yet. */
interface Meta { user: string; t: Record<string, number>; d?: string[] }

export const account = reactive({
  user: null as User | null,
  status: 'off' as 'off' | 'syncing' | 'ok' | 'error' | 'expired',
  /** Set when another device's progress arrived after the page had already loaded. */
  stale: false,
  guildChars: [] as GuildChar[],
  chars: [] as MyChar[],
})

let rawSet: (k: string, v: string) => void
let rawRemove: (k: string) => void
let meta: Meta = { user: '', t: {} }
const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let mounted = false
let busy: Promise<void> | null = null
let lastPull = 0

const ls = () => window.localStorage
const get = (k: string) => { try { return ls().getItem(k) } catch { return null } }
function token() { return get(TOKEN) }
function userIdOf(t: string | null) { return t && /^\d+\./.test(t) ? t.split('.')[0] : '' }
function saveMeta() { meta.d = [...dirty]; try { rawSet(META, JSON.stringify(meta)) } catch {} }

/** Writes made by the page (not by sync itself) get a fresh timestamp and are queued for sending. */
function patchStorage() {
  const proto = Storage.prototype
  const set = proto.setItem, remove = proto.removeItem
  rawSet = (k, v) => set.call(ls(), k, v)
  rawRemove = (k) => remove.call(ls(), k)
  proto.setItem = function (k: string, v: string) {
    const before = this === ls() ? this.getItem(k) : null
    set.call(this, k, v)
    if (this === ls() && synced(String(k)) && before !== String(v)) touched(String(k))
  }
  proto.removeItem = function (k: string) {
    const had = this === ls() && this.getItem(k) !== null
    remove.call(this, k)
    if (had && synced(String(k))) touched(String(k))
  }
}

function touched(k: string) {
  if (k === CHARS_KEY) account.chars = readChars()
  if (!account.user) return
  meta.t[k] = Date.now()
  dirty.add(k)
  saveMeta()
  schedule()
}

function schedule() {
  clearTimeout(timer)
  timer = setTimeout(() => push(), 1500)
}

async function call(body: object, keepalive = false): Promise<{ data: Entries; user?: any; guildChars?: GuildChar[] }> {
  const r = await fetch(API + '/api/site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
    body: JSON.stringify(body),
    keepalive,
  })
  if (r.status === 401) { logout(); account.status = 'expired'; throw new Error('expired') }
  if (!r.ok) throw new Error('sync ' + r.status)
  return r.json()
}

function outgoing(): Entries {
  const e: Entries = {}
  for (const k of dirty) e[k] = { v: get(k), t: meta.t[k] || Date.now() }
  return e
}

/** Takes the saved entries that are newer than ours. Returns true if anything here changed. */
function apply(data: Entries): boolean {
  let changed = false
  for (const [k, e] of Object.entries(data || {})) {
    if (!synced(k)) continue
    const mine = meta.t[k] || 0
    if (e.t > mine) {
      if (get(k) !== e.v) {
        if (e.v === null) rawRemove(k)
        else rawSet(k, e.v)
        changed = true
      }
      meta.t[k] = e.t
    } else if (e.t < mine && !dirty.has(k)) {
      dirty.add(k) // saved copy is older than ours (e.g. changed while offline)
    }
  }
  for (const k of Object.keys(meta.t)) if (!(k in (data || {}))) dirty.add(k)
  saveMeta()
  if (dirty.size && !busy) schedule()
  if (changed) {
    account.chars = readChars()
    if (mounted) account.stale = true
  }
  return changed
}

function profile(res: { user?: any; guildChars?: GuildChar[] }) {
  if (res.user) {
    const u = res.user
    account.user = { id: u.user_id, name: u.global_name || u.username, avatar: u.avatar }
    try { rawSet(USER, JSON.stringify(account.user)) } catch {}
  }
  if (res.guildChars) account.guildChars = res.guildChars
}

/** Sends queued changes and takes newer ones back. Runs one at a time. */
export function push(keepalive = false): Promise<void> {
  if (!account.user || !token()) return Promise.resolve()
  if (busy) return busy.then(() => (dirty.size ? push(keepalive) : undefined))
  const entries = outgoing()
  const sent = Object.fromEntries(Object.entries(entries).map(([k, e]) => [k, e.t]))
  account.status = 'syncing'
  busy = call({ entries }, keepalive)
    .then((res) => {
      for (const k of Object.keys(sent)) if (meta.t[k] === sent[k]) dirty.delete(k)
      busy = null
      apply(res.data)
      lastPull = Date.now()
      account.status = 'ok'
    })
    .catch(() => { if (account.user) account.status = 'error' })
    .finally(() => { busy = null })
  return busy
}

// ---------- first login on this device: merge instead of overwrite ----------

function day(s: unknown) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s))
  return m ? +m[1] * 10000 + +m[2] * 100 + +m[3] : 0
}
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** Keeps everything from both sides. Daily lists keep the newer day; other clashes keep the saved value. */
function deepMerge(mine: unknown, saved: unknown): unknown {
  if (isObj(mine) && isObj(saved)) {
    if ('date' in mine && 'date' in saved && mine.date !== saved.date) return day(mine.date) > day(saved.date) ? mine : saved
    const out: Record<string, unknown> = { ...mine }
    for (const [k, v] of Object.entries(saved)) out[k] = k in mine ? deepMerge(mine[k], v) : v
    return out
  }
  if (Array.isArray(mine) && Array.isArray(saved)) {
    const seen = new Set(saved.map((x) => JSON.stringify(x)))
    return [...saved, ...mine.filter((x) => !seen.has(JSON.stringify(x)))]
  }
  return saved
}

export function mergeValues(mine: string, saved: string): string {
  try { return JSON.stringify(deepMerge(JSON.parse(mine), JSON.parse(saved))) } catch { return saved }
}

async function firstLink(uid: string) {
  account.status = 'syncing'
  const res = await call({ entries: {}, profile: true })
  profile(res)
  const now = Date.now()
  meta = { user: uid, t: {} }
  const data = res.data || {}
  const keys: string[] = []
  for (let i = 0; i < ls().length; i++) { const k = ls().key(i); if (k && synced(k)) keys.push(k) }
  for (const k of keys) {
    const mine = get(k)!, saved = data[k]
    if (!saved || saved.v === null) { meta.t[k] = now; dirty.add(k) }
    else if (saved.v !== mine) { rawSet(k, mergeValues(mine, saved.v)); meta.t[k] = now; dirty.add(k) }
    else meta.t[k] = saved.t
  }
  apply(data)
  saveMeta()
  await push()
}

async function start() {
  const uid = userIdOf(token())
  if (!uid) return
  try { meta = JSON.parse(get(META) || 'null') || meta } catch {}
  if (meta.user !== uid) return firstLink(uid)
  for (const k of meta.d || []) dirty.add(k)
  account.status = 'syncing'
  const entries = outgoing()
  const res = await call({ entries, profile: true })
  profile(res)
  for (const k of Object.keys(entries)) if (meta.t[k] === entries[k].t) dirty.delete(k)
  apply(res.data)
  lastPull = Date.now()
  account.status = 'ok'
}

// ---------- public ----------

export function readChars(): MyChar[] {
  try {
    const v = JSON.parse(get(CHARS_KEY) || '[]')
    return Array.isArray(v) ? v.filter((x) => x && typeof x.c === 'string') : []
  } catch { return [] }
}
export function saveChars(list: MyChar[]) {
  try { ls().setItem(CHARS_KEY, JSON.stringify(list)) } catch {}
}

export function login() {
  location.href = API + '/api/auth?return=' + encodeURIComponent(location.href.split('#')[0])
}

/** Logs out of this device. Progress stays in this browser as it was before logging in. */
export function logout() {
  for (const k of [TOKEN, META, USER]) try { rawRemove(k) } catch {}
  meta = { user: '', t: {} }
  dirty.clear()
  account.user = null
  account.guildChars = []
  account.status = 'off'
}

export function avatarUrl(u: User) {
  return u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : ''
}

/** Called once before the app mounts. Waits a few seconds at most for the first pull. */
export async function initSync() {
  try { ls() } catch { return }
  patchStorage()
  account.chars = readChars()
  const m = /(?:^#|&)tt-auth=([^&]+)/.exec(location.hash)
  if (m) {
    rawSet(TOKEN, decodeURIComponent(m[1]))
    history.replaceState(history.state, '', location.pathname + location.search)
  }
  if (!token()) return
  try { account.user = JSON.parse(get(USER) || 'null') } catch {}
  if (!account.user) account.user = { id: userIdOf(token()), name: '', avatar: '' }

  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (dirty.size) push(true) }
    else if (Date.now() - lastPull > 30_000) push()
  })
  addEventListener('pagehide', () => { if (dirty.size) push(true) })

  const first = start().catch(() => { if (account.user) account.status = 'error' })
  await Promise.race([first, new Promise((r) => setTimeout(r, FIRST_WAIT_MS))])
  mounted = true
}
