// Builds the redirect-only site for the old address https://jj-nilbodee.github.io/trickster/.
// The guide moved to https://upper-trickster.vercel.app; every old link (a page, an image, anything)
// lands on the same path there, with its ?query and #anchor kept.
//
// The browser's localStorage (ticked quests, calculators, "characters I play", the Discord login) belongs
// to the old address, so the redirect carries it along in the #fragment, which never reaches a server.
// The new site takes in the keys it doesn't have yet (docs/.vitepress/config.mts, MOVE_IN).
//
// Usage: node scripts/gh-pages-redirect.mjs <out dir>   (run by .github/workflows/deploy.yml)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const NEW = "https://upper-trickster.vercel.app";
const OLD_BASE = "/trickster";
const out = process.argv[2] || "redirect-dist";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// Runs on the old address. Works for any path, so the same code serves the pages and 404.html.
const script = `(function(){
var NEW=${JSON.stringify(NEW)},BASE=${JSON.stringify(OLD_BASE)};
var p=location.pathname;
if(p.indexOf(BASE)===0)p=p.slice(BASE.length);
p=p.replace(/\\/index\\.html$/,'/').replace(/\\.html$/,'')||'/';
var url=NEW+p+location.search,h=location.hash,d={},n=0;
try{var ls=localStorage;for(var i=0;i<ls.length;i++){var k=ls.key(i);d[k]=ls.getItem(k);n++}}catch(e){}
var move=n?'#tt-move='+encodeURIComponent(JSON.stringify({d:d,h:h})):'';
location.replace(url+(move&&move.length<1500000?move:h));
})()`;

function page(path, title) {
  const to = NEW + path;
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="canonical" href="${to}">
<meta name="robots" content="noindex">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="เว็บคู่มือย้ายไปที่ upper-trickster.vercel.app แล้ว">
<meta property="og:url" content="${to}">
<meta property="og:image" content="${NEW}/og.png">
<meta name="twitter:card" content="summary_large_image">
<script>${script}</script>
<noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>
<style>body{font-family:system-ui,sans-serif;background:#1b2532;color:#e8edf3;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center}a{color:#8fd3ff}</style>
</head>
<body><p>เว็บคู่มือย้ายไปที่ <a href="${to}">upper-trickster.vercel.app</a> แล้ว<br>กำลังพาไป…</p></body>
</html>
`;
}

mkdirSync(out, { recursive: true });
let count = 0;
for (const f of readdirSync("docs")) {
  if (!f.endsWith(".md")) continue;
  const name = f.slice(0, -3);
  const md = readFileSync(join("docs", f), "utf8");
  const title = /^title:\s*"?(.*?)"?\s*$/m.exec(md)?.[1] || "คู่มือ Trickster";
  if (name === "index") {
    writeFileSync(join(out, "index.html"), page("/", title));
  } else {
    // Old links were /trickster/<name>.html; GitHub Pages also serves that file at /trickster/<name>.
    writeFileSync(join(out, name + ".html"), page("/" + name, title));
  }
  count++;
}
// Everything else (images, data files, mistyped links): GitHub Pages shows 404.html, which redirects too.
writeFileSync(join(out, "404.html"), page("/", "คู่มือ Trickster"));
writeFileSync(join(out, ".nojekyll"), "");
console.log(`Wrote ${count} redirect pages + 404.html to ${out}`);
