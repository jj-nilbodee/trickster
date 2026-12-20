// Guild war score reader v3 (listen only). Paste into the Console of the PlayTrickster tab,
// then open the guild war window > history and click each date you want (castle and stone). Press F9 to finish.
// It copies JSON for the "นำเข้าคะแนนจากเกม" box on https://upper-trickster.vercel.app/warscores
// Field ids per player are in MAPS below (the game renumbers them on updates).
// Points are not sent by the game; the window shows kills x 100 + floor(Totem dmg x 10 / 3) + captures x 1000.
// Stone war dates come as 1YYYYMMDD.
// It never sends or clicks anything.
(async () => {
  const subtle = crypto.subtle, od = subtle.decrypt, oe = subtle.encrypt, td = new TextDecoder();
  const wars = [], seen = new Set(); let guild = '';
  const split = u => { const ps = []; if (u[0] == 0x47 && u[1] == 0x57 && u[2] == 0x42) { let o = 4; while (o + 4 <= u.length) { const n = u[o] | (u[o + 1] << 8) | (u[o + 2] << 16) | (u[o + 3] << 24); o += 4; if (n <= 0 || o + n > u.length) break; ps.push(u.subarray(o, o + n)); o += n; } } else ps.push(u); return ps; };
  const dec = (u, start) => { let o = start; const rv = () => { let r = 0, s = 0, b; do { b = u[o++]; r += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80 && o < u.length); return r; };
    const val = t => { if (t == 0) return false; if (t == 1) return true; if (t == 2) return null; if (t == 3) { const v = rv(); return v % 2 ? -(v + 1) / 2 : v / 2; } if (t == 5) return rv(); if (t == 7) { const n = rv(); const s = td.decode(u.subarray(o, o + n)); o += n; return s; } if (t == 9) { const n = rv(); const ob = {}; for (let i = 0; i < n && o < u.length; i++) { const k = rv(); ob[k] = val(u[o++]); } return ob; } if (t == 8) { const n = rv(); const a = []; for (let i = 0; i < n && o < u.length; i++) a.push(val(u[o++])); return a; } throw 0; };
    const res = {}; let g = 0; while (o < u.length && g++ < 300) { const k = rv(); res[k] = val(u[o++]); } if (o !== u.length) throw 1; return res; };
  const decAny = p => { for (let s = 13; s < 26; s++) { try { const d = dec(p, s); if (Object.keys(d).length) return d; } catch (e) {} } return null; };
  const view = d => d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  // Field ids per game version (the 2026-12-20 update renumbered them). Checked against the in-game window / earlier imports.
  const MAPS = [{ name: 81, guild: 1342, kills: 960, deaths: 1672, stone: 3575, cap: 710 }, { name: 3351, guild: 3170, kills: 1194, deaths: 1135, stone: 967, cap: 2955 }];
  const mapOf = x => x && typeof x === 'object' && !Array.isArray(x) ? MAPS.find(m => typeof x[m.name] === 'string' && (m.kills in x || m.deaths in x || m.guild in x)) : null;
  const findList = o => { if (!o || typeof o !== 'object') return null; for (const v of Object.values(o)) { if (Array.isArray(v)) { const x = v.find(mapOf); if (x) { const m = mapOf(x); return { m, list: v.filter(y => mapOf(y) === m) }; } } else { const r = findList(v); if (r) return r; } } return null; };
  const kind = o => Object.values(o).find(v => v === 'stone' || v === 'castle');
  const dateIn = o => Object.values(o).find(v => typeof v === 'number' && v >= 20200101 && v < 200000000);
  const b64 = p => { let s = ''; for (let i = 0; i < p.length; i++) s += String.fromCharCode(p[i]); return btoa(s); };
  let wantDate = 'latest', wantType = 'castle', lastReq = 0, hooked = false; const debug = [];
  subtle.encrypt = async function (a, k, d) { try { for (const p of split(view(d))) { const o = decAny(p); if (o && Object.values(o).includes('history')) { wantDate = dateIn(o) || 'latest'; wantType = kind(o) || wantType; lastReq = Date.now(); console.log('[war-scores] ขอประวัติวันที่ ' + wantDate); } } } catch (e) {} return oe.call(subtle, a, k, d); };
  subtle.decrypt = async function (a, k, d) { const r = await od.call(subtle, a, k, d); try { if (!hooked) { hooked = true; console.log('[war-scores] ต่อกับเกมได้แล้ว'); } for (const p of split(new Uint8Array(r))) { if (p.length < 300) continue; const o = decAny(p); if (o && o[2961]) guild = o[2961]; const found = o && findList(o), list = found && found.list;
    if (!list) { if (Date.now() - lastReq < 8000 && debug.length < 6) { debug.push({ type: p[13] | (p[14] << 8), size: p.length, keys: o ? Object.keys(o).slice(0, 20) : null, b64: b64(p.subarray(0, 20000)) }); console.log('[war-scores] ได้ข้อความขนาด ' + p.length + (o ? ' (อ่านได้ แต่ไม่พบรายชื่อ)' : ' (อ่านไม่ได้)')); } continue; }
    const m = found.m, date = String(dateIn(o) || wantDate).slice(-8), type = (kind(o) || wantType) === 'stone' ? 'stone' : 'castle', key = type + date;
    const rows = list.map(x => { const k = x[m.kills] || 0, t = x[m.stone] || 0, c = x[m.cap] || 0; return { name: x[m.name], guild: x[m.guild] || '', kills: k, deaths: x[m.deaths] || 0, stone: t, captures: c, score: k * 100 + Math.floor(t * 10 / 3) + c * 1000 }; });
    const i = wars.findIndex(w => w.type + w.date === key); if (i >= 0) wars[i].rows = rows; else wars.push({ type, date, rows });
    console.log('[war-scores] ได้ ' + (type === 'stone' ? 'วอร์หิน' : 'วอร์ปราสาท') + ' ' + date + ': ' + list.length + ' คน'); } } catch (e) {} return r; };
  console.log('%c[war-scores] เปิดหน้าต่างวอร์ > history แล้วกดทีละวันที่ เสร็จแล้วกด F9', 'color:#fc6;font-size:13px');
  await new Promise(r => { const k = e => { if (e.key === 'F9') { removeEventListener('keydown', k, true); r(); } }; addEventListener('keydown', k, true); setTimeout(r, 600000); });
  subtle.encrypt = oe; subtle.decrypt = od;
  for (let i = wars.length - 1; i >= 0; i--) if (!/^\d{8}$/.test(wars[i].date)) wars.splice(i, 1);
  if (guild) for (const w of wars) w.rows = w.rows.filter(r => r.guild === guild);
  const txt = JSON.stringify(wars.length ? { guild, wars } : { guild, wars, debug, hooked, lastReq: !!lastReq });
  try { await navigator.clipboard.writeText(txt); console.log('[war-scores] คัดลอกแล้ว ' + wars.length + ' วอร์ ไปวางในหน้า warscores > นำเข้าคะแนนจากเกม'); } catch (e) { console.log(txt); console.log('[war-scores] คัดลอกไม่ได้ ก็อปข้อความด้านบนแทน'); }
})();
