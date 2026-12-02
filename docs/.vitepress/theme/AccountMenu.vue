<script setup lang="ts">
// Nav bar button: log in with Discord, see whether progress is saved, and list the characters you play.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CHARACTERS from '../../data/characters.json'
import { account, avatarUrl, login, logout, saveChars, type GuildChar, type MyChar } from './sync'

const CH = CHARACTERS as Record<string, { name: string; stat: string; jobs: string[] }>
const IDS = Object.keys(CH)
const open = ref(false)
const root = ref<HTMLElement>()
const panel = ref<HTMLElement>()
// Shown after mount only: the server-rendered page can't know who is logged in
const ready = ref(false)

const status = computed(() => ({
  off: '',
  syncing: 'กำลังบันทึก…',
  ok: 'บันทึกแล้ว ใช้ได้ทุกเครื่อง',
  error: 'บันทึกไม่สำเร็จ จะลองใหม่อัตโนมัติ',
  expired: 'หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่',
}[account.status]))

function update(i: number, patch: Partial<MyChar>) {
  const list = account.chars.map((c) => ({ ...c }))
  Object.assign(list[i], patch)
  if (patch.c) list[i].j = CH[patch.c].jobs[0]
  if (list[i].n === '') delete list[i].n
  if (!list[i].l) delete list[i].l
  saveChars(list)
}
function add() { saveChars([...account.chars, { c: 'bunny', j: CH.bunny.jobs[0] }]) }
function remove(i: number) { saveChars(account.chars.filter((_, k) => k !== i)) }

// Characters registered with the guild bot that aren't in the list yet
const fromGuild = computed(() => account.guildChars.filter((g) =>
  CH[g.char_id] && !account.chars.some((c) => c.c === g.char_id && (c.n || '').toLowerCase() === g.name.toLowerCase())))
function addGuild(g: GuildChar) {
  saveChars([...account.chars, { c: g.char_id, j: CH[g.char_id].jobs.includes(g.job) ? g.job : CH[g.char_id].jobs[0], n: g.name, l: g.level }])
}

function outside(e: Event) {
  const t = e.target as Node
  // a removed row is no longer in the page, but the click was still inside the panel
  if (open.value && t.isConnected && !root.value?.contains(t) && !panel.value?.contains(t)) open.value = false
}
function esc(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
onMounted(() => { ready.value = true; document.addEventListener('click', outside); document.addEventListener('keydown', esc) })
onBeforeUnmount(() => { document.removeEventListener('click', outside); document.removeEventListener('keydown', esc) })
const reload = () => location.reload()
</script>

<template>
  <div v-if="ready" ref="root" class="acct">
    <button type="button" class="acct-btn" :aria-expanded="open" aria-haspopup="dialog" @click="open = !open"
      :title="account.user ? 'บัญชีและตัวละคร' : 'เข้าสู่ระบบ'">
      <template v-if="account.user">
        <img v-if="avatarUrl(account.user)" :src="avatarUrl(account.user)" alt="" class="av" />
        <span v-else class="av av-txt">{{ (account.user.name || '?').slice(0, 1) }}</span>
        <span v-if="account.status === 'error' || account.status === 'expired'" class="dot" />
      </template>
      <template v-else>
        <svg class="dc" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.5 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4-2 1 1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.4c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.6 8 10.6s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>
        <span class="lbl">เข้าสู่ระบบ</span>
      </template>
    </button>

    <div v-if="account.stale" class="acct-stale">
      มีความคืบหน้าใหม่จากเครื่องอื่น <button type="button" @click="reload">โหลดใหม่</button>
    </div>

    <Teleport to="body">
    <div v-if="open" ref="panel" class="acct-panel" role="dialog" aria-label="บัญชีและตัวละคร">
      <div v-if="account.user" class="who">
        <img v-if="avatarUrl(account.user)" :src="avatarUrl(account.user)" alt="" class="av" />
        <div>
          <div class="nm">{{ account.user.name || 'Discord' }}</div>
          <div class="st" :class="account.status">{{ status }}</div>
        </div>
      </div>
      <div v-else class="intro">
        <p v-if="account.status === 'expired'" class="st error">{{ status }}</p>
        <p>เข้าสู่ระบบด้วย Discord เพื่อเก็บเควสที่ติ๊ก เครื่องคิดเลข และตัวละครที่เล่น ไว้ใช้ได้ทุกเครื่อง
          ที่ติ๊กไว้ในเครื่องนี้แล้วจะถูกเก็บไปด้วย</p>
        <button type="button" class="primary" @click="login">เข้าสู่ระบบด้วย Discord</button>
      </div>

      <h4>ตัวละครที่เล่น</h4>
      <p v-if="!account.chars.length" class="muted">ยังไม่มี กดเพิ่มด้านล่าง</p>
      <div v-for="(c, i) in account.chars" :key="i" class="row">
        <select :value="c.c" aria-label="ตัวละคร" @change="update(i, { c: ($event.target as HTMLSelectElement).value })">
          <option v-for="id in IDS" :key="id" :value="id">{{ CH[id].name }}</option>
        </select>
        <select :value="c.j" aria-label="อาชีพ" @change="update(i, { j: ($event.target as HTMLSelectElement).value })">
          <option v-for="j in CH[c.c]?.jobs || []" :key="j" :value="j">{{ j }}</option>
        </select>
        <input :value="c.n || ''" placeholder="ชื่อในเกม" aria-label="ชื่อในเกม" maxlength="24"
          @change="update(i, { n: ($event.target as HTMLInputElement).value.trim() })" />
        <input :value="c.l || ''" type="number" min="1" max="999" placeholder="Lv" aria-label="เลเวล" class="lv"
          @change="update(i, { l: Math.min(999, Math.max(0, parseInt(($event.target as HTMLInputElement).value) || 0)) })" />
        <button type="button" class="x" aria-label="ลบ" @click="remove(i)">×</button>
      </div>
      <div v-for="g in fromGuild" :key="g.char_id + g.name" class="guild">
        ลงทะเบียนกับบอทไว้: <b>{{ g.name }}</b> ({{ g.job || CH[g.char_id].name }} Lv {{ g.level }})
        <button type="button" @click="addGuild(g)">+ เพิ่ม</button>
      </div>
      <button type="button" class="add" @click="add">+ เพิ่มตัวละคร</button>

      <button v-if="account.user" type="button" class="out" @click="logout">ออกจากระบบ</button>
    </div>
    </Teleport>
  </div>
</template>

<style scoped>
.acct { position: relative; display: flex; align-items: center; margin-left: 12px }
.acct-btn { display: flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg-soft); color: var(--vp-c-text-1); font-size: 13px; font-weight: 500; cursor: pointer; position: relative }
.acct-btn:hover { border-color: var(--vp-c-brand-1) }
.acct-btn:has(.av) { padding: 0; border: 0; background: none; width: 32px; justify-content: center }
.dc { width: 18px; height: 18px; color: #5865f2 }
.av { width: 30px; height: 30px; border-radius: 50%; object-fit: cover; flex: none }
.av-txt { display: grid; place-items: center; background: var(--vp-c-brand-soft); color: var(--vp-c-brand-1); font-weight: 600 }
.dot { position: absolute; right: 0; top: 0; width: 9px; height: 9px; border-radius: 50%; background: #e5534b; border: 2px solid var(--vp-c-bg) }
@media (max-width: 420px) { .lbl { display: none } .acct-btn { padding: 0 8px } }
@media (max-width: 640px) { .acct-panel { left: 12px; right: 12px; top: 64px; width: auto } }

.acct-panel { position: fixed; right: 16px; top: 70px; width: min(380px, calc(100vw - 24px)); max-height: calc(100vh - 90px); overflow: auto; padding: 16px; border-radius: 16px; border: 1px solid var(--vp-c-divider); background: var(--vp-c-bg-elv); box-shadow: 0 12px 32px #0004; z-index: 100; font-size: 14px }
.who { display: flex; gap: 10px; align-items: center; margin-bottom: 4px }
.who .av { width: 40px; height: 40px }
.nm { font-weight: 600 }
.st { font-size: 12px; color: var(--vp-c-text-2) }
.st.ok { color: #3fb950 } .st.error, .st.expired { color: #e5534b }
.intro p { margin: 0 0 10px; line-height: 1.6; color: var(--vp-c-text-2) }
h4 { margin: 16px 0 8px; font-size: 14px; font-weight: 600 }
.muted { color: var(--vp-c-text-3); margin: 0 0 6px }
.row { display: grid; grid-template-columns: 1fr 1.2fr 1fr 52px 24px; gap: 4px; margin-bottom: 6px }
.row select, .row input { min-width: 0; height: 30px; padding: 0 6px; border: 1px solid var(--vp-c-divider); border-radius: 8px; background: var(--vp-c-bg); color: var(--vp-c-text-1); font: inherit; font-size: 13px }
.x { border: 0; background: none; color: var(--vp-c-text-3); font-size: 18px; cursor: pointer }
.x:hover { color: #e5534b }
.guild { margin: 6px 0; font-size: 13px; color: var(--vp-c-text-2) }
.guild button, .add, .acct-stale button { border: 0; background: none; color: var(--vp-c-brand-1); font: inherit; font-weight: 600; cursor: pointer; padding: 0 }
.add { margin-top: 4px }
.primary { width: 100%; height: 36px; border: 0; border-radius: 10px; background: #5865f2; color: #fff; font: inherit; font-weight: 600; cursor: pointer }
.primary:hover { background: #4752c4 }
.out { display: block; width: 100%; margin-top: 16px; height: 32px; border: 1px solid var(--vp-c-divider); border-radius: 10px; background: none; color: var(--vp-c-text-2); font: inherit; cursor: pointer }
.acct-stale { position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%); padding: 10px 16px; border-radius: 12px; background: var(--vp-c-bg-elv); border: 1px solid var(--vp-c-divider); box-shadow: 0 8px 24px #0004; font-size: 14px; z-index: 100; white-space: nowrap }
</style>
