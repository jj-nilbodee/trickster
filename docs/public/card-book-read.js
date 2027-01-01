// Card book reader (listen only). Paste into the Console of the PlayTrickster game tab, then open
// Stylist Noir > "สมุดการ์ด". When the book arrives, press F9: the guide's card book page opens in a new tab
// and fills in every card. It never sends or clicks anything in the game.
(async () => {
  const SITE = 'https://upper-trickster.vercel.app/card-book';
  const subtle = crypto.subtle, od = subtle.decrypt, td = new TextDecoder();
  const split = u => { const ps = []; if (u[0] == 0x47 && u[1] == 0x57 && u[2] == 0x42) { let o = 4; while (o + 4 <= u.length) { const n = u[o] | (u[o + 1] << 8) | (u[o + 2] << 16) | (u[o + 3] << 24); o += 4; if (n <= 0 || o + n > u.length) break; ps.push(u.subarray(o, o + n)); o += n; } } else ps.push(u); return ps; };
  const dec = (u, start) => { let o = start; const rv = () => { let r = 0, s = 0, b; do { b = u[o++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80 && o < u.length); return r; };
    const val = t => { if (t == 0) return false; if (t == 1) return true; if (t == 2) return null; if (t == 3) { const v = rv(); return v % 2 ? -(v + 1) / 2 : v / 2; } if (t == 5) return rv(); if (t == 7) { const n = rv(); const s = td.decode(u.subarray(o, o + n)); o += n; return s; } if (t == 9) { const n = rv(); const ob = {}; for (let i = 0; i < n && o < u.length; i++) { const k = rv(); ob[k] = val(u[o++]); } return ob; } if (t == 8) { const n = rv(); const a = []; for (let i = 0; i < n && o < u.length; i++) a.push(val(u[o++])); return a; } throw 0; };
    const res = {}; let g = 0; while (o < u.length && g++ < 400) { const k = rv(); res[k] = val(u[o++]); } if (o !== u.length) throw 1; return res; };
  const decAny = p => { for (let s = 13; s < 26; s++) { try { const d = dec(p, s); if (Object.keys(d).length) return d; } catch (e) {} } return null; };
  // A card entry: an object with a name ending in " Card" and an item id 24000-24999. Field ids change with game
  // updates, so the fields are told apart by their values: level is -1..3 (-1 = not in the book, 0 = placed, 1-3 = stars),
  // the other count is extra copies already put into the book (0 or more).
  const cardsIn = root => { const out = []; const walk = o => { if (!o || typeof o !== 'object') return; if (!Array.isArray(o)) { const ks = Object.keys(o); const nk = ks.find(k => typeof o[k] === 'string' && / Card$/.test(o[k])); const ik = ks.find(k => Number.isInteger(o[k]) && o[k] >= 24000 && o[k] < 25000); if (nk && ik) { out.push(o); return; } } for (const k in o) walk(o[k]); }; walk(root); return out; };
  let got = null;
  function read(list) {
    const ks = Object.keys(list[0]).filter(k => list.every(o => Number.isInteger(o[k]) && (o[k] < 24000 || o[k] >= 25000)));
    const lvK = ks.find(k => list.some(o => o[k] === -1) && list.every(o => o[k] >= -1 && o[k] <= 3));
    const rest = ks.filter(k => k !== lvK && list.every(o => o[k] >= 0));
    // The other two are card type (0-5) and copies put in. Cards not in the book always have 0 copies put in.
    const out = list.filter(o => o[lvK] === -1), zeros = k => out.filter(o => o[k] === 0).length;
    const spK = rest.sort((a, b) => zeros(b) - zeros(a))[0];
    const nk = Object.keys(list[0]).find(k => typeof list[0][k] === 'string');
    const c = {}; for (const o of list) { const lv = o[lvK] + 1, sp = spK ? o[spK] : 0; if (lv || sp) c[o[nk].replace(/ Card$/, '')] = sp ? [lv, sp] : [lv]; }
    return { v: 1, t: Date.now(), n: list.length, f: [lvK, spK], c };
  }
  subtle.decrypt = async function (a, k, d) { const r = await od.call(subtle, a, k, d); try { if (!got) for (const p of split(new Uint8Array(r))) { if (p.length < 4000) continue; const o = decAny(p); if (!o) continue; const list = cardsIn(o); if (list.length >= 200) { got = read(list); const placed = Object.values(got.c).filter(x => x[0] > 0).length; console.log('%c[card] ได้สมุดการ์ดแล้ว ' + list.length + ' ใบ (ลงแล้ว ' + placed + ' ใบ) กด F9 เพื่อเปิดหน้าเว็บ', 'color:#6f6;font-size:13px'); break; } } } catch (e) {} return r; };
  console.log('%c[card] เปิดสมุดการ์ดที่ Stylist Noir ได้เลย', 'color:#f9c;font-size:13px');
  const key = async e => {
    if (e.key !== 'F9') return;
    if (!got) { console.log('[card] ยังไม่ได้ข้อมูล ลองปิดแล้วเปิดสมุดการ์ดใหม่'); return; }
    removeEventListener('keydown', key, true); subtle.decrypt = od;
    const txt = 'TTCARD' + JSON.stringify(got);
    const w = window.open(SITE + '#import=' + encodeURIComponent(JSON.stringify(got)), '_blank');
    try { await navigator.clipboard.writeText(txt); } catch (err) {}
    console.log(w ? '[card] เปิดหน้าเว็บแล้ว' : '[card] เบราว์เซอร์บล็อกหน้าต่างใหม่ ข้อมูลถูกคัดลอกไว้แล้ว เปิด ' + SITE + ' แล้ววางในช่อง "นำเข้าจากเกม"');
  };
  addEventListener('keydown', key, true);
})();
