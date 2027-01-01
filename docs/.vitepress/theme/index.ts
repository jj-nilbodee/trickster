import { h } from 'vue'
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import PageBehavior from './PageBehavior.vue'
import JobsGuide from './JobsGuide.vue'
import ExpCalculator from './ExpCalculator.vue'
import EquipmentDB from './EquipmentDB.vue'
import MonsterDB from './MonsterDB.vue'
import DigDB from './DigDB.vue'
import CompoundDB from './CompoundDB.vue'
import BoxDB from './BoxDB.vue'
import ShopDB from './ShopDB.vue'
import MyShopDB from './MyShopDB.vue'
import MatureDB from './MatureDB.vue'
import QuestDB from './QuestDB.vue'
import MapDB from './MapDB.vue'
import DamageCalc from './DamageCalc.vue'
import FortuneCalc from './FortuneCalc.vue'
import MeltingCalc from './MeltingCalc.vue'
import CardBook from './CardBook.vue'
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
    app.component('MonsterDB', MonsterDB)
    app.component('DigDB', DigDB)
    app.component('CompoundDB', CompoundDB)
    app.component('BoxDB', BoxDB)
    app.component('ShopDB', ShopDB)
    app.component('MyShopDB', MyShopDB)
    app.component('MatureDB', MatureDB)
    app.component('QuestDB', QuestDB)
    app.component('MapDB', MapDB)
    app.component('DamageCalc', DamageCalc)
    app.component('FortuneCalc', FortuneCalc)
    app.component('MeltingCalc', MeltingCalc)
    app.component('CardBook', CardBook)
  },
} satisfies Theme
