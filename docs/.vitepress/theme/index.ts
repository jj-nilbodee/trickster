import { h } from 'vue'
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import PageBehavior from './PageBehavior.vue'
import JobsGuide from './JobsGuide.vue'
import ExpCalculator from './ExpCalculator.vue'
import EquipmentDB from './EquipmentDB.vue'
import DamageCalc from './DamageCalc.vue'
import AccountMenu from './AccountMenu.vue'
import { initSync } from './sync'
import './styles/hub.css'
import './styles/guide.css'
import './styles/key.css'
import './styles/episode.css'
import './styles/palettes.css'
import './styles/layout.css'
import './styles/theme.css'

export default {
  extends: DefaultTheme,
  // Login button (and the characters you play) next to the theme switch
  Layout: () => h(DefaultTheme.Layout, null, { 'nav-bar-content-after': () => h(AccountMenu) }),
  // Pull progress saved from other devices before the pages read localStorage (logged-in only, a few seconds at most)
  async enhanceApp({ app }) {
    if (!import.meta.env.SSR) await initSync()
    app.component('PageBehavior', PageBehavior)
    app.component('JobsGuide', JobsGuide)
    app.component('ExpCalculator', ExpCalculator)
    app.component('EquipmentDB', EquipmentDB)
    app.component('DamageCalc', DamageCalc)
  },
} satisfies Theme
