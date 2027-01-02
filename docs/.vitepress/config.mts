import { defineConfig } from 'vitepress'

const items = (list: string[][]) => list.map(([text, link]) => ({ text, link }))

// Guide pages, grouped by topic. Each group has a hub page (docs/hub-*.md) that the home page links to.
const guideGroups = [
  {
    text: 'เควส',
    link: '/hub-quests',
    collapsed: true,
    items: items([
      ['เควสรายวัน', '/daily-quests'],
      ['เควสการ์ด', '/card-girl-quests'],
      ['เควส Phantom School', '/phantom-school-quests'],
      ['เควสสกิล', '/skill-quests'],
      ['เควสล่ามอน', '/monster-quests'],
      ['Party Quest', '/party-quests'],
    ]),
  },
  {
    text: 'ตัวละครและการต่อสู้',
    link: '/hub-character',
    collapsed: true,
    items: items([
      ['อาชีพ', '/jobs'],
      ['สเตตัส', '/stats'],
      ['สูตรคำนวณดาเมจ', '/damage'],
      ['สีผมและฉายา', '/character-look'],
      ['คำนวณดูดวง Stella', '/fortune'],
      ['สมุดการ์ด', '/card-book'],
    ]),
  },
  {
    text: 'เก็บเลเวลและเดินทาง',
    link: '/hub-leveling',
    collapsed: true,
    items: items([
      ['แมพเก็บเลเวล', '/leveling-maps'],
      ['คำนวณ EXP', '/exp-calculator'],
      ['Fiesta Zone', '/fiesta'],
      ['เส้นทางเชื่อมแมพ', '/map-links'],
    ]),
  },
  {
    text: 'บอสและดันเจี้ยน',
    link: '/hub-bosses',
    collapsed: true,
    items: items([
      ['บอส', '/bosses'],
      ['บอสรุ่นใหม่', '/new-bosses'],
      ['Tartarus', '/tartarus'],
      ['Tower of Chaos', '/tower-of-chaos'],
    ]),
  },
  {
    text: 'ฐานข้อมูลจากไฟล์เกม',
    link: '/hub-database',
    collapsed: true,
    items: items([
      ['ฐานข้อมูลอุปกรณ์', '/equipment'],
      ['ฐานข้อมูลมอนสเตอร์', '/monsters'],
      ['ตารางขุด', '/dig'],
      ['ของในกล่อง', '/boxes'],
      ['ร้านค้าและแลกของ', '/shops'],
      ['Card Identification', '/cards'],
      ['ของใน MyShop', '/myshop'],
    ]),
  },
  {
    text: 'ตีบวก ผสม และสัตว์เลี้ยง',
    link: '/hub-crafting',
    collapsed: true,
    items: items([
      ['อัตราเสริมอุปกรณ์', '/enhance-rates'],
      ['สูตร Compound', '/compound'],
      ['วัตถุดิบ Mature Compound', '/mature'],
      ['Item Melting', '/melting'],
      ['Guardian', '/guardian'],
      ['Pet Synergy', '/pet-synergy'],
    ]),
  },
]

// Town pages in the order the game opens them; key-* pages also hold that town's key quest.
const keyQuests = [
  ['Coral Beach', '/town-coral-beach'],
  ['Desert Beach', '/key-desert-beach'],
  ['Megalopolis', '/key-megalopolis'],
  ['Caballa Relics', '/key-caballa-relics'],
  ['Oops Wharf', '/key-oops-wharf'],
  ['Mermaid Palace', '/key-mermaid-palace'],
  ['Mirage Island', '/town-mirage-island'],
  ['Ghost Blue', '/key-ghost-blue'],
  ['Rose Garden', '/key-rose-garden'],
  ['Black Swamp', '/key-black-swamp'],
  ['Underground Dev Room', '/town-underground-dev-room'],
  ['Snow Hill', '/key-snow-hill'],
  ['Techichi Volcano', '/key-techichi-volcano'],
  ['Tapasco Volcano', '/key-tapasco-volcano'],
  ['Alteo Empire', '/town-alteo-empire'],
  ['Abyss', '/town-abyss'],
]

// Main story: an overview page, then one page per episode.
const story = [
  ['ภาพรวมเนื้อเรื่อง', '/story-quest'],
  ['Episode 0 · The Start of an Adventure', '/episode-0'],
  ['Episode 1 · Secret of the Alteo Empire', '/episode-1'],
  ['Episode 2 · Mirage Island', '/episode-2'],
  ['Episode 3 · Dreams of an Empire', '/episode-3'],
  ['Episode 4 · Beyond the Veil', '/episode-4'],
  ['Episode 5 · Rebirth of Memories', '/episode-5'],
  ['Episode 6 · Songs of Love and Fate', '/episode-6'],
]

// Absolute address of the published site, for link previews (Discord, LINE, Facebook need full URLs)
const SITE = 'https://upper-trickster.vercel.app/'
const DESCRIPTION = 'สรุปเควสและคู่มือ Trickster Online จากวิกิ ggFTW'

// The old site (jj-nilbodee.github.io/trickster) now only redirects here, and sends that browser's
// localStorage along as #tt-move=<json> (see scripts/gh-pages-redirect.mjs). Keys this browser already has
// on the new address stay as they are. Runs once per browser.
const MOVE_IN = `(function(){try{var h=location.hash,m=/^#tt-move=(.*)$/.exec(h);if(!m)return;var o=JSON.parse(decodeURIComponent(m[1]));var ls=localStorage;if(!ls.getItem('tt-moved-in')){var d=o.d||{};for(var k in d)if(ls.getItem(k)===null)ls.setItem(k,d[k]);ls.setItem('tt-moved-in',String(Date.now()))}history.replaceState(null,'',location.pathname+location.search+(o.h||''))}catch(e){}})()`

export default defineConfig({
  lang: 'th',
  title: 'คู่มือ Trickster',
  description: DESCRIPTION,
  // Vercel serves the site at the domain root, next to the guild bot's /api and /party.
  // Pages are /jobs rather than /jobs.html (vercel.json has cleanUrls too).
  cleanUrls: true,
  head: [
    // Before anything reads localStorage: take in the ticks carried over from the old GitHub Pages address.
    ['script', {}, MOVE_IN],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    ['link', { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }],
    ['meta', { name: 'theme-color', content: '#1b2532' }],
    // Link preview card when the site is shared in Discord and other chats
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'คู่มือ Trickster' }],
    ['meta', { property: 'og:locale', content: 'th_TH' }],
    ['meta', { property: 'og:image', content: SITE + 'og.png' }],
    ['meta', { property: 'og:image:width', content: '1200' }],
    ['meta', { property: 'og:image:height', content: '630' }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: SITE + 'og.png' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    ['link', {
      rel: 'stylesheet',
      href: 'https://fonts.googleapis.com/css2?family=Mali:wght@400;500;600;700&family=Noto+Sans+Thai:wght@400;500;600;700&display=swap',
    }],
  ],
  // Each page's own title, description and address on its preview card
  transformHead({ pageData, title, description }) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
    return [
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description || DESCRIPTION }],
      ['meta', { property: 'og:url', content: SITE + path }],
    ]
  },
  // Dark mode first; the theme switch still offers light.
  appearance: 'dark',
  // Keep spaces between inline tags exactly as written in the pages.
  vue: { template: { compilerOptions: { whitespace: 'preserve' } } },
  themeConfig: {
    nav: [{ text: 'หน้ารวม', link: '/' }],
    sidebar: [
      ...guideGroups,
      { text: 'เควสตามเมือง', items: items(keyQuests) },
      { text: 'เควสเนื้อเรื่อง (Story / Episode)', items: items(story) },
    ],
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: 'https://github.com/jj-nilbodee/trickster' }],
    docFooter: { prev: 'ก่อนหน้า', next: 'ถัดไป' },
    sidebarMenuLabel: 'เมนู',
    returnToTopLabel: 'กลับขึ้นบน',
    darkModeSwitchLabel: 'ธีม',
    lightModeSwitchTitle: 'เปลี่ยนเป็นธีมสว่าง',
    darkModeSwitchTitle: 'เปลี่ยนเป็นธีมมืด',
    footer: { message: 'ข้อมูลสรุปจากวิกิ ggFTW ฉบับ mirror ของ LifeTO' },
  },
})
