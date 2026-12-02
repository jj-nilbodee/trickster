---
title: "สูตรคำนวณดาเมจ"
aside: false
outline: false
---

<div class="pg pg-guide vp-raw" data-page="damage">

<div class="wrap">

<header style="display:flex;flex-direction:column;gap:8px">

# สูตรคำนวณดาเมจ

<p class="lead">ดาเมจที่ตีเข้าเป้าจริงถูกหักด้วยเกราะ (DP, MD หรือ HV) ก่อน แล้วค่อยลดตาม % ต้านทานของเป้าหมาย หน้านี้รวมสูตรแต่ละแบบ พร้อมเครื่องคิดที่เลือกบอสแล้วเติมค่าเกราะให้เลย</p>

<ul class="notes"><li>สูตรจากวิกิ oto.fandom หน้า Damage ยังเป็นสูตรที่ผู้เล่นทดลองหา ไม่ใช่ตัวเลขทางการ ใช้ดูคร่าวๆ ว่าตีแบบไหนเข้าดีกว่า</li><li>ค่าเกราะกับค่าต้านของบอสในเครื่องคิดมาจาก oto.fandom เช่นกัน ดูสเตตัสฝั่งเราได้ที่หน้า <a href="stats.html">สเตตัส</a></li></ul>

</header>

<nav class="toc"><a href="#calc">เครื่องคิด</a><a href="#formula">สูตรทั้งหมด</a><a href="#melee">ตีปกติมีธาตุ</a><a href="#gun">ปืน</a><a href="#tips">สรุปใช้ยังไง</a></nav>

<section id="calc">

## เครื่องคิดดาเมจ

<p class="sub">"ดาเมจก่อนหักเกราะ" คือเลขดาเมจของสกิลหรือ AP ฝั่งเรา ถ้าไม่รู้ ลองเทียบสองแบบด้วยเลขเดียวกันเพื่อดูว่าแบบไหนเข้าเป้ามากกว่า</p>

<DamageCalc />

</section>

<section id="formula">

## สูตรทั้งหมด

<table><thead><tr><th>ดาเมจแบบไหน</th><th>หักด้วย</th><th>ลดด้วยต้าน</th><th>สูตร</th></tr></thead><tbody>
<tr><td class="nm" data-l="ดาเมจ">กายภาพ <span class="m">สกิลสาย Power, Sense, Charm · ตีปกติไม่มีธาตุ · ของปา การ์ด</span></td><td data-l="หักด้วย">DP</td><td data-l="ต้าน">ต้านกายภาพ</td><td data-l="สูตร">(ดาเมจ − 0.75 × DP) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">สกิลธาตุสายพลัง <span class="m">ไฟ น้ำ ลม ดิน ไฟฟ้า</span></td><td data-l="หักด้วย">DP</td><td data-l="ต้าน">ต้านธาตุนั้น</td><td data-l="สูตร">(ดาเมจ − 0.75 × DP) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">เวทไม่มีธาตุ</td><td data-l="หักด้วย">MD</td><td data-l="ต้าน">ต้านเวท</td><td data-l="สูตร">(ดาเมจ − 0.9 × MD) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">เวทธาตุ <span class="m">ไฟ น้ำ ลม ดิน ไฟฟ้า แสง มืด</span></td><td data-l="หักด้วย">MD</td><td data-l="ต้าน">ต้านธาตุนั้น</td><td data-l="สูตร">(ดาเมจ − 0.9 × MD) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">Shadow</td><td data-l="หักด้วย">MD</td><td data-l="ต้าน">ต้าน Shadow</td><td data-l="สูตร">(ดาเมจ − 0.9 × MD) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">ปืน <span class="m">กระสุน</span></td><td data-l="หักด้วย">HV (1 HV = เกราะปืน 30)</td><td data-l="ต้าน">ต้านปืน</td><td data-l="สูตร">(ดาเมจ − 30 × HV) × (1 − ต้าน% / 100)</td></tr>
<tr><td class="nm" data-l="ดาเมจ">พิษ <span class="m">Poison Pouch, Poison Assault</span></td><td data-l="หักด้วย">หักไม่ได้</td><td data-l="ต้าน">ไม่โดนต้าน (ลดได้ด้วยชุดอย่าง Sumo Suit)</td><td data-l="สูตร">Barrier ดูดดาเมจพิษได้</td></tr>
</tbody></table>

<ul class="notes">
<li>ดาเมจทุกแบบลดได้อีกชั้นด้วยค่า Damage Resistance จากชุดหรือของอย่าง Sumo Suit</li>
<li>สายพลังโดนหัก 0.75 เท่าของ DP ส่วนสายเวทโดนหัก 0.9 เท่าของ MD เวทจึงโดนเกราะหักหนักกว่าเล็กน้อยถ้า DP กับ MD เท่ากัน</li>
</ul>

</section>

<section id="melee">

## ตีปกติที่อาวุธมีธาตุ

<div class="box">ดาเมจแบ่งเป็น 2 ส่วนคิดแยกกันแล้วบวกกัน<br/><b>ส่วนกายภาพ</b> = (AP − 0.75 × DP) × (1 − ต้านกายภาพ% / 100)<br/><b>ส่วนธาตุ</b> = (AP × ธาตุ% − 0.75 × DP × ธาตุ%) × (1 − ต้านธาตุ% / 100)</div>

<p class="sub">ตัวอย่าง: AP 50,000 ธาตุไฟ 30% ตี Koiosu (DP 12,750 · ต้านกายภาพ 80% · ต้านไฟ 75%) ส่วนกายภาพ = (50,000 − 9,563) × 0.20 ≈ 8,087 · ส่วนธาตุ = (15,000 − 2,869) × 0.25 ≈ 3,033 · รวมประมาณ 11,120</p>

</section>

<section id="gun">

## ปืน

<div class="box">ดาเมจปืนตีปกติ (ก่อนหักเกราะ) = <b>20 × (AC − 48) + Gun AP</b> แล้วค่อยหัก 30 × HV ของเป้าหมาย และลดตามต้านปืน</div>

<p class="sub">HV ของบอสมักต่ำมาก (Koiosu 30, True Kronos 35 คือหักแค่ 900–1,050) ปืนเลยแทบไม่โดนเกราะหัก นี่คือเหตุผลที่บอสรุ่นใหม่หลายตัวแพ้ปืน ดูที่หน้า <a href="new-bosses.html">บอสรุ่นใหม่</a></p>

</section>

<section id="tips">

## สรุปใช้ยังไง

<ul class="notes">
<li>เจอบอส DP สูงแต่ต้านธาตุต่ำ ใช้สกิลธาตุที่บอสต้านน้อย เกราะยังหักเท่าเดิมแต่ต้านลดน้อยกว่า</li>
<li>บอสในหอ (Requiem, Ed) ต้านเวทไม่มีธาตุ 99% ตีด้วยเวทไม่มีธาตุแทบไม่เข้า ให้ใช้เวทธาตุหรือปืน</li>
<li>ถ้าดาเมจก่อนหักเกราะต่ำกว่าส่วนที่โดนหัก จะเข้าแทบเป็นศูนย์ เพิ่ม AP/MA ก่อนจะคุ้มกว่าเลือกธาตุ</li>
</ul>

</section>

<footer>สูตรจากวิกิ oto.fandom <a href="https://oto.fandom.com/wiki/Damage" rel="noopener" target="_blank">Damage</a> · ค่าเกราะและต้านของบอสจากหน้าบอสแต่ละตัวใน oto.fandom</footer>

</div>

</div>

<PageBehavior />
