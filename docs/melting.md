---
title: "Item Melting หลอมอุปกรณ์แลกกล่อง"
aside: false
outline: false
---

<div class="pg pg-guide vp-raw" data-page="melting">

<div class="wrap">

<header style="display:flex;flex-direction:column;gap:8px">

# Item Melting

<p class="lead">เอาอุปกรณ์ที่ไม่ใช้แล้วสูงสุด 5 ชิ้นไปหลอมแลกเป็น Fusion Box หนึ่งใบ เกรดกล่องขึ้นกับแต้มรวมของที่ใส่ หน้านี้บอกว่าแต้มคิดยังไง แต่ละเกรดได้อะไร และมีตัวช่วยเลือกของให้ถึงเกรดที่ต้องการโดยใช้แต้มเกินน้อยที่สุด</p>

<ul class="notes"><li>สูตรและตารางมาจากไฟล์เกมเกาหลีวันที่ 28 ม.ค. 2014 (MeltingInfo, MeltingDropInfo และตัวเกมฝั่งผู้เล่น) ชื่อกล่องและ Akuaregia ตาม oto.fandom เซิร์ฟที่เล่นอาจตั้งค่าต่างไป ให้ยึดแต้มที่หน้าต่างหลอมแสดงเป็นหลัก</li><li>ข้ามไปที่: <a href="#calc">ตัวช่วยเลือกของ</a> · <a href="#score">แต้มต่อชิ้น</a> · <a href="#grades">เกรดกล่อง</a> · <a href="#compare">หลอมเกรดไหนดี</a> · <a href="#boxes">ของในกล่อง</a></li></ul>

</header>

<section id="how">

## วิธีหลอม

<ul class="notes">
<li>คุยกับ <b>Professor Komby</b> เปิดหน้าต่าง Item Melting แล้ววางอุปกรณ์ได้สูงสุด 5 ชิ้น หน้าต่างจะแสดงแต้มของแต่ละชิ้นและแต้มรวม</li>
<li>หลอมแล้วของที่วางไว้หายหมด ได้ Fusion Box 1 ใบตามช่วงแต้มรวม (ดู <a href="#grades">เกรดกล่อง</a>)</li>
<li>ของที่ใส่ได้: อาวุธ หมวก เสื้อ ผ้าคลุม โล่ เครื่องประดับ ประดับหัว และประดับหน้า ที่ Lv สวม 30 ขึ้นไป ต้องถอดออกก่อน ของบางชิ้นถูกตั้งห้ามหลอมไว้ และวางชิ้นเดิมซ้ำไม่ได้</li>
<li>ค่าหลอมชิ้นละ 120,000 Galder (5 ชิ้น 600,000)</li>
</ul>

</section>

<section id="calc">

## ตัวช่วยเลือกของ

<p class="sub">วางของในหน้าต่างหลอมทีละชิ้นเพื่อดูแต้ม จดไว้ แล้วใส่ด้านล่าง ตัวช่วยจะจัดของเป็นรอบ ๆ ให้ได้จำนวนกล่องเกรดที่เลือกมากที่สุด ถ้ารอบไหนแต้มไม่ถึง จะบอกว่าต้องตีบวก เจาะรู หรือหาของแต้มเท่าไรมาแทน เปิด "เทียบทุกเกรด" เพื่อดูว่าของชุดเดียวกันหลอมเกรดอื่นได้กี่กล่อง รายการบันทึกไว้ในเบราว์เซอร์นี้ และซิงก์ข้ามเครื่องถ้าล็อกอิน</p>

<MeltingCalc />

</section>

<section id="score">

## แต้มต่อชิ้น

<div class="box">แต้ม = ตัดทศนิยมทิ้ง( 3.27 × เกรดของ + 40.5 × จำนวนรู + 0.68 × คุณภาพคอม + 1.15 × คุณภาพสเตตัส + 11.15 × ระดับตีบวก + 30 ถ้าเป็นของ Cash )</div>

<table><thead><tr><th>ส่วน</th><th>ตัวคูณ</th><th>ค่าที่ใช้</th></tr></thead><tbody>
<tr><td class="nm" data-l="ส่วน">เกรดของ (RefineIndex)</td><td class="nw" data-l="ตัวคูณ">3.27</td><td data-l="ค่าที่ใช้">ค่าประจำแต่ละแบบของ เช่น Chaos 35, Ult. 52, Requiem 54, Altiverse 64 ตีบวกแล้วค่านี้ไม่เปลี่ยน</td></tr>
<tr><td class="nm" data-l="ส่วน">จำนวนรู</td><td class="nw" data-l="ตัวคูณ">40.5</td><td data-l="ค่าที่ใช้">รูทั้งหมดของชิ้นนั้น รวมรูที่ยังว่าง</td></tr>
<tr><td class="nm" data-l="ส่วน">คุณภาพคอม</td><td class="nw" data-l="ตัวคูณ">0.68</td><td data-l="ค่าที่ใช้">0–100 เฉลี่ยจากรูที่คอมแล้ว แต่ละรูเทียบค่าที่ได้กับช่วงของวัตถุดิบ ได้ค่า<b>ใกล้ต่ำสุด</b>ของวัตถุดิบยิ่งได้แต้มมาก ใกล้สูงสุดได้น้อย รูว่างไม่นับ ไม่ได้คอมเลยได้ 0</td></tr>
<tr><td class="nm" data-l="ส่วน">คุณภาพสเตตัส</td><td class="nw" data-l="ตัวคูณ">1.15</td><td data-l="ค่าที่ใช้">0–100 เฉลี่ยว่าสเตตัสเดิมแต่ละค่า (ก่อนตีบวกและคอม) อยู่ตรงไหนในช่วงสุ่มของของแบบนั้น ค่าสูงสุดของช่วงได้ 100 นับเฉพาะสเตตัสที่ปลายช่วงเกิน 10 ปืนนับ Gun AP ด้วย ไม่ใช่ % "Possible Status" ใน tooltip</td></tr>
<tr><td class="nm" data-l="ส่วน">ระดับตีบวก</td><td class="nw" data-l="ตัวคูณ">11.15</td><td data-l="ค่าที่ใช้">+1 เพิ่มราว 11 แต้ม</td></tr>
<tr><td class="nm" data-l="ส่วน">ของ Cash</td><td class="nw" data-l="ตัวคูณ">30</td><td data-l="ค่าที่ใช้">ของที่ติดสถานะ Cash ได้เพิ่ม 30</td></tr>
</tbody></table>

<p class="sub">ตัวเกมคิดแต้มทีละชิ้นแล้วตัดทศนิยมทิ้งก่อนรวม ไม่ได้รวมก่อนแล้วค่อยปัด</p>

<h3>แต้มตั้งต้น</h3>

<p class="sub">แต้มเมื่อคุณภาพคอมและคุณภาพสเตตัสเป็น 0 ไม่ได้ตีบวก และไม่ใช่ของ Cash ของจริงจะได้เท่านี้บวกส่วนที่เหลือ: คุณภาพสเตตัสเต็ม 100 เพิ่ม 115 คุณภาพคอมเต็ม 100 เพิ่ม 68</p>

<table><thead><tr><th>ของ (RefineIndex)</th><th>0 รู</th><th>1 รู</th><th>2 รู</th><th>3 รู</th><th>4 รู</th></tr></thead><tbody>
<tr><td class="nm" data-l="ของ">Chaos <span class="m">(35)</span></td><td class="nw" data-l="0 รู">114</td><td class="nw" data-l="1 รู">154</td><td class="nw" data-l="2 รู">195</td><td class="nw" data-l="3 รู">235</td><td class="nw" data-l="4 รู">276</td></tr>
<tr><td class="nm" data-l="ของ">Ult. <span class="m">(52)</span></td><td class="nw" data-l="0 รู">170</td><td class="nw" data-l="1 รู">210</td><td class="nw" data-l="2 รู">251</td><td class="nw" data-l="3 รู">291</td><td class="nw" data-l="4 รู">332</td></tr>
<tr><td class="nm" data-l="ของ">Requiem <span class="m">(54)</span></td><td class="nw" data-l="0 รู">176</td><td class="nw" data-l="1 รู">217</td><td class="nw" data-l="2 รู">257</td><td class="nw" data-l="3 รู">298</td><td class="nw" data-l="4 รู">338</td></tr>
<tr><td class="nm" data-l="ของ">Altiverse <span class="m">(64)</span></td><td class="nw" data-l="0 รู">209</td><td class="nw" data-l="1 รู">249</td><td class="nw" data-l="2 รู">290</td><td class="nw" data-l="3 รู">330</td><td class="nw" data-l="4 รู">371</td></tr>
</tbody></table>

<div class="box">ตัวอย่างจากไฟล์เกม: Chaos Stinger Gun 2 รูว่าง +0 ที่ Gun AP 336–343 ได้ 240 แต้ม ส่วน Gun AP 344–352 ได้ 241 ใช้ 240 ห้ากระบอกรวมได้ 1,200 ตกไปเกรด 5 เปลี่ยนหนึ่งกระบอกเป็น 241 รวมได้ 1,201 ขึ้นเกรด 4 พอดี<br/>ภาพจากเซิร์ฟจริง: Chaos Stinger Gun 163 · Chaos Stick 114 · Chaos Seeker 114 · Altiverse Spiritual Staff 249 รวม 640 ได้เกรด 7</div>

</section>

<section id="grades">

## เกรดกล่อง

<p class="sub">แต้มรวมนับขอบทั้งสองด้าน เช่น 1,200 ได้เกรด 5 · 1,201 และ 1,500 ได้เกรด 4 · 1,501 ได้เกรด 3</p>

<table><thead><tr><th>เกรด</th><th>แต้มรวม</th><th>กล่องที่ได้</th><th>ใส่ 5 ชิ้น เฉลี่ยชิ้นละ</th></tr></thead><tbody>
<tr><td class="nm" data-l="เกรด">1</td><td class="nw" data-l="แต้มรวม">2,101–32,000</td><td data-l="กล่อง">1 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">421+</td></tr>
<tr><td class="nm" data-l="เกรด">2</td><td class="nw" data-l="แต้มรวม">1,801–2,100</td><td data-l="กล่อง">2 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">361+</td></tr>
<tr><td class="nm" data-l="เกรด">3</td><td class="nw" data-l="แต้มรวม">1,501–1,800</td><td data-l="กล่อง">3 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">301+</td></tr>
<tr><td class="nm" data-l="เกรด"><b>4</b></td><td class="nw" data-l="แต้มรวม">1,201–1,500</td><td data-l="กล่อง">4 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">241+</td></tr>
<tr><td class="nm" data-l="เกรด">5</td><td class="nw" data-l="แต้มรวม">901–1,200</td><td data-l="กล่อง">5 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">181+</td></tr>
<tr><td class="nm" data-l="เกรด">6</td><td class="nw" data-l="แต้มรวม">701–900</td><td data-l="กล่อง">6 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">141+</td></tr>
<tr><td class="nm" data-l="เกรด">7</td><td class="nw" data-l="แต้มรวม">501–700</td><td data-l="กล่อง">7 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">101+</td></tr>
<tr><td class="nm" data-l="เกรด">8</td><td class="nw" data-l="แต้มรวม">301–500</td><td data-l="กล่อง">8 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">61+</td></tr>
<tr><td class="nm" data-l="เกรด">9</td><td class="nw" data-l="แต้มรวม">0–300</td><td data-l="กล่อง">9 Grade Fusion Box</td><td class="nw" data-l="5 ชิ้น เฉลี่ยชิ้นละ">0+</td></tr>
</tbody></table>

</section>

<section id="compare">

## หลอมเกรดไหนดี

<p class="sub">โอกาสได้ของแต่ละกลุ่มต่อหนึ่งกล่อง รวมจากตารางของในกล่องด้านล่าง (ไฟล์เกาหลี) เกรดสูงไม่ได้ดีกว่าทุกอย่าง: เกรด 2 ได้กล่อง Altiverse บ่อยกว่าเกรด 1 ส่วนเกรด 1 ได้ Akuaregia บ่อยกว่า และกล่อง Requiem ออกบ่อยสุดที่เกรด 5 ซึ่งใช้แต้มน้อยกว่าเกรด 4 ด้วย ตัวช่วยด้านบนบอกได้ว่าของที่มีหลอมได้กี่กล่องในแต่ละเกรด</p>

<div class="xs"><table><thead><tr><th>เกรด</th><th>แต้มรวม</th><th>กล่อง Altiverse</th><th>กล่อง Requiem</th><th>กล่อง Chaos</th><th>Akuaregia</th><th>Requiem Marble</th><th>คูปอง/เช็ค Galder</th><th>ยาและอื่น ๆ</th></tr></thead><tbody>
<tr><td class="nm" data-l="เกรด">1</td><td class="nw" data-l="แต้มรวม">2,101–32,000</td><td class="nw" data-l="กล่อง Altiverse">50.0%</td><td class="nw" data-l="กล่อง Requiem">–</td><td class="nw" data-l="กล่อง Chaos">–</td><td class="nw" data-l="Akuaregia">36.1%</td><td class="nw" data-l="Requiem Marble">5.6%</td><td class="nw" data-l="คูปอง/เช็ค Galder">8.3%</td><td class="nw" data-l="ยาและอื่น ๆ">–</td></tr>
<tr><td class="nm" data-l="เกรด">2</td><td class="nw" data-l="แต้มรวม">1,801–2,100</td><td class="nw" data-l="กล่อง Altiverse">58.5%</td><td class="nw" data-l="กล่อง Requiem">–</td><td class="nw" data-l="กล่อง Chaos">–</td><td class="nw" data-l="Akuaregia">29.3%</td><td class="nw" data-l="Requiem Marble">4.9%</td><td class="nw" data-l="คูปอง/เช็ค Galder">7.3%</td><td class="nw" data-l="ยาและอื่น ๆ">–</td></tr>
<tr><td class="nm" data-l="เกรด">3</td><td class="nw" data-l="แต้มรวม">1,501–1,800</td><td class="nw" data-l="กล่อง Altiverse">46.2%</td><td class="nw" data-l="กล่อง Requiem">20.5%</td><td class="nw" data-l="กล่อง Chaos">–</td><td class="nw" data-l="Akuaregia">20.5%</td><td class="nw" data-l="Requiem Marble">5.1%</td><td class="nw" data-l="คูปอง/เช็ค Galder">7.7%</td><td class="nw" data-l="ยาและอื่น ๆ">–</td></tr>
<tr><td class="nm" data-l="เกรด">4</td><td class="nw" data-l="แต้มรวม">1,201–1,500</td><td class="nw" data-l="กล่อง Altiverse">38.3%</td><td class="nw" data-l="กล่อง Requiem">34.0%</td><td class="nw" data-l="กล่อง Chaos">–</td><td class="nw" data-l="Akuaregia">17.0%</td><td class="nw" data-l="Requiem Marble">4.3%</td><td class="nw" data-l="คูปอง/เช็ค Galder">6.4%</td><td class="nw" data-l="ยาและอื่น ๆ">–</td></tr>
<tr><td class="nm" data-l="เกรด">5</td><td class="nw" data-l="แต้มรวม">901–1,200</td><td class="nw" data-l="กล่อง Altiverse">25.8%</td><td class="nw" data-l="กล่อง Requiem">51.5%</td><td class="nw" data-l="กล่อง Chaos">–</td><td class="nw" data-l="Akuaregia">8.6%</td><td class="nw" data-l="Requiem Marble">5.2%</td><td class="nw" data-l="คูปอง/เช็ค Galder">9.0%</td><td class="nw" data-l="ยาและอื่น ๆ">–</td></tr>
<tr><td class="nm" data-l="เกรด">6</td><td class="nw" data-l="แต้มรวม">701–900</td><td class="nw" data-l="กล่อง Altiverse">10.5%</td><td class="nw" data-l="กล่อง Requiem">42.1%</td><td class="nw" data-l="กล่อง Chaos">14.0%</td><td class="nw" data-l="Akuaregia">7.0%</td><td class="nw" data-l="Requiem Marble">5.3%</td><td class="nw" data-l="คูปอง/เช็ค Galder">10.5%</td><td class="nw" data-l="ยาและอื่น ๆ">10.5%</td></tr>
<tr><td class="nm" data-l="เกรด">7</td><td class="nw" data-l="แต้มรวม">501–700</td><td class="nw" data-l="กล่อง Altiverse">–</td><td class="nw" data-l="กล่อง Requiem">24.5%</td><td class="nw" data-l="กล่อง Chaos">32.7%</td><td class="nw" data-l="Akuaregia">–</td><td class="nw" data-l="Requiem Marble">6.1%</td><td class="nw" data-l="คูปอง/เช็ค Galder">12.2%</td><td class="nw" data-l="ยาและอื่น ๆ">24.5%</td></tr>
<tr><td class="nm" data-l="เกรด">8</td><td class="nw" data-l="แต้มรวม">301–500</td><td class="nw" data-l="กล่อง Altiverse">–</td><td class="nw" data-l="กล่อง Requiem">13.0%</td><td class="nw" data-l="กล่อง Chaos">43.5%</td><td class="nw" data-l="Akuaregia">–</td><td class="nw" data-l="Requiem Marble">–</td><td class="nw" data-l="คูปอง/เช็ค Galder">26.1%</td><td class="nw" data-l="ยาและอื่น ๆ">17.4%</td></tr>
<tr><td class="nm" data-l="เกรด">9</td><td class="nw" data-l="แต้มรวม">0–300</td><td class="nw" data-l="กล่อง Altiverse">–</td><td class="nw" data-l="กล่อง Requiem">–</td><td class="nw" data-l="กล่อง Chaos">29.0%</td><td class="nw" data-l="Akuaregia">–</td><td class="nw" data-l="Requiem Marble">–</td><td class="nw" data-l="คูปอง/เช็ค Galder">25.8%</td><td class="nw" data-l="ยาและอื่น ๆ">45.2%</td></tr>
</tbody></table></div>

</section>

<section id="boxes">

## ของในกล่อง

<p class="sub">เปิดแล้วสุ่มได้ 1 อย่างตามโอกาสในตาราง (ไฟล์เกมเกาหลี) กล่อง Chaos / Requiem / Altiverse ที่อยู่ข้างในเปิดได้อะไร ดูต่อที่หน้า <a href="./boxes?q=Fusion&amp;kr=1">ของในกล่อง</a></p>

<details class="fold"><summary><b>1 Grade Fusion Box</b> <span class="m">แต้มรวม 2,101–32,000 · 12 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Special Akuaregia of Nate</td><td class="nw" data-l="โอกาส">25%</td></tr><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">11.11%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Altiverse Flash Bat Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Altiverse Thorny Rose Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Altiverse Maiden Queen Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Altiverse Crimson Box</td><td class="nw" data-l="โอกาส">8.33%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">5.56%</td></tr><tr><td data-l="ของ">10000Galder coupon</td><td class="nw" data-l="โอกาส">2.78%</td></tr><tr><td data-l="ของ">100K Galder Check</td><td class="nw" data-l="โอกาส">2.78%</td></tr><tr><td data-l="ของ">1 Mil Galder Check</td><td class="nw" data-l="โอกาส">2.78%</td></tr></tbody></table></details>
<details class="fold"><summary><b>2 Grade Fusion Box</b> <span class="m">แต้มรวม 1,801–2,100 · 12 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">14.63%</td></tr><tr><td data-l="ของ">Special Akuaregia of Nate</td><td class="nw" data-l="โอกาส">14.63%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Altiverse Flash Bat Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Altiverse Thorny Rose Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Altiverse Maiden Queen Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Altiverse Crimson Box</td><td class="nw" data-l="โอกาส">9.76%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">4.88%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">2.44%</td></tr><tr><td data-l="ของ">10000Galder coupon</td><td class="nw" data-l="โอกาส">2.44%</td></tr><tr><td data-l="ของ">1 Mil Galder Check</td><td class="nw" data-l="โอกาส">2.44%</td></tr></tbody></table></details>
<details class="fold"><summary><b>3 Grade Fusion Box</b> <span class="m">แต้มรวม 1,501–1,800 · 14 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Stage 5 Requiem Box</td><td class="nw" data-l="โอกาส">10.26%</td></tr><tr><td data-l="ของ">Stage 6 Requiem Box</td><td class="nw" data-l="โอกาส">10.26%</td></tr><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">10.26%</td></tr><tr><td data-l="ของ">Special Akuaregia of Nate</td><td class="nw" data-l="โอกาส">10.26%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Altiverse Flash Bat Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Altiverse Thorny Rose Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Altiverse Maiden Queen Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Altiverse Crimson Box</td><td class="nw" data-l="โอกาส">7.69%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">5.13%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">2.56%</td></tr><tr><td data-l="ของ">10000Galder coupon</td><td class="nw" data-l="โอกาส">2.56%</td></tr><tr><td data-l="ของ">1 Mil Galder Check</td><td class="nw" data-l="โอกาส">2.56%</td></tr></tbody></table></details>
<details class="fold" open><summary><b>4 Grade Fusion Box</b> <span class="m">แต้มรวม 1,201–1,500 · 16 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Stage 3 Requiem Box</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Stage 4 Requiem Box</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Stage 5 Requiem Box</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Stage 6 Requiem Box</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Special Akuaregia of Nate</td><td class="nw" data-l="โอกาส">8.51%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Altiverse Flash Bat Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Altiverse Thorny Rose Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Altiverse Maiden Queen Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Altiverse Crimson Box</td><td class="nw" data-l="โอกาส">6.38%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">4.25%</td></tr><tr><td data-l="ของ">2000 Galder Coupon</td><td class="nw" data-l="โอกาส">2.13%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">2.13%</td></tr><tr><td data-l="ของ">10000Galder coupon</td><td class="nw" data-l="โอกาส">2.13%</td></tr></tbody></table></details>
<details class="fold"><summary><b>5 Grade Fusion Box</b> <span class="m">แต้มรวม 901–1,200 · 15 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Stage 1 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Stage 2 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Stage 3 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Stage 4 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Stage 5 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Stage 6 Requiem Box</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">8.58%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">6.44%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">6.44%</td></tr><tr><td data-l="ของ">Altiverse Flash Bat Box</td><td class="nw" data-l="โอกาส">6.44%</td></tr><tr><td data-l="ของ">Altiverse Thorny Rose Box</td><td class="nw" data-l="โอกาส">6.44%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">5.15%</td></tr><tr><td data-l="ของ">2000 Galder Coupon</td><td class="nw" data-l="โอกาส">3%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">3%</td></tr><tr><td data-l="ของ">10000Galder coupon</td><td class="nw" data-l="โอกาส">3%</td></tr></tbody></table></details>
<details class="fold"><summary><b>6 Grade Fusion Box</b> <span class="m">แต้มรวม 701–900 · 17 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">[Great] Chaos Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">[Holy] Chaos Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 1 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 2 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 3 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 4 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 5 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Stage 6 Requiem Box</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Akuaregia of Nate</td><td class="nw" data-l="โอกาส">7.02%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">5.26%</td></tr><tr><td data-l="ของ">Worldly Cure × 50</td><td class="nw" data-l="โอกาส">5.26%</td></tr><tr><td data-l="ของ">Twinkle Potion × 50</td><td class="nw" data-l="โอกาส">5.26%</td></tr><tr><td data-l="ของ">Altiverse Spiritual Box</td><td class="nw" data-l="โอกาส">5.26%</td></tr><tr><td data-l="ของ">Altiverse Twist Box</td><td class="nw" data-l="โอกาส">5.26%</td></tr><tr><td data-l="ของ">1000 Galder Coupon</td><td class="nw" data-l="โอกาส">3.51%</td></tr><tr><td data-l="ของ">2000 Galder Coupon</td><td class="nw" data-l="โอกาส">3.51%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">3.51%</td></tr></tbody></table></details>
<details class="fold"><summary><b>7 Grade Fusion Box</b> <span class="m">แต้มรวม 501–700 · 16 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">[Lousy] Chaos Box</td><td class="nw" data-l="โอกาส">8.16%</td></tr><tr><td data-l="ของ">[Decent] Chaos Box</td><td class="nw" data-l="โอกาส">8.16%</td></tr><tr><td data-l="ของ">[Great] Chaos Box</td><td class="nw" data-l="โอกาส">8.16%</td></tr><tr><td data-l="ของ">[Holy] Chaos Box</td><td class="nw" data-l="โอกาส">8.16%</td></tr><tr><td data-l="ของ">Requiem Marble</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Elixir Extract × 50</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Jewelry Potion × 50</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Worldly Cure × 35</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Twinkle Potion × 35</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Stage 1 Requiem Box</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Stage 2 Requiem Box</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Stage 3 Requiem Box</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">Stage 4 Requiem Box</td><td class="nw" data-l="โอกาส">6.12%</td></tr><tr><td data-l="ของ">1000 Galder Coupon</td><td class="nw" data-l="โอกาส">4.08%</td></tr><tr><td data-l="ของ">2000 Galder Coupon</td><td class="nw" data-l="โอกาส">4.08%</td></tr><tr><td data-l="ของ">5000 Galder Coupon</td><td class="nw" data-l="โอกาส">4.08%</td></tr></tbody></table></details>
<details class="fold"><summary><b>8 Grade Fusion Box</b> <span class="m">แต้มรวม 301–500 · 12 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">500 galder coupon</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">1000 Galder Coupon</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">2000 Galder Coupon</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">Elixir Extract × 35</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">Jewelry Potion × 35</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">[Bad] Chaos Box</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">[Lousy] Chaos Box</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">[Decent] Chaos Box</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">[Great] Chaos Box</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">[Holy] Chaos Box</td><td class="nw" data-l="โอกาส">8.7%</td></tr><tr><td data-l="ของ">Stage 1 Requiem Box</td><td class="nw" data-l="โอกาส">6.52%</td></tr><tr><td data-l="ของ">Stage 2 Requiem Box</td><td class="nw" data-l="โอกาส">6.52%</td></tr></tbody></table></details>
<details class="fold"><summary><b>9 Grade Fusion Box</b> <span class="m">แต้มรวม 0–300 · 8 อย่าง</span></summary>
<table class="drops"><thead><tr><th>ของ</th><th>โอกาส</th></tr></thead><tbody><tr><td data-l="ของ">Compound Waste</td><td class="nw" data-l="โอกาส">19.36%</td></tr><tr><td data-l="ของ">500 galder coupon</td><td class="nw" data-l="โอกาส">12.9%</td></tr><tr><td data-l="ของ">1000 Galder Coupon</td><td class="nw" data-l="โอกาส">12.9%</td></tr><tr><td data-l="ของ">Elixir Extract</td><td class="nw" data-l="โอกาส">12.9%</td></tr><tr><td data-l="ของ">Jewelry Potion</td><td class="nw" data-l="โอกาส">12.9%</td></tr><tr><td data-l="ของ">[Bad] Chaos Box</td><td class="nw" data-l="โอกาส">9.68%</td></tr><tr><td data-l="ของ">[Lousy] Chaos Box</td><td class="nw" data-l="โอกาส">9.68%</td></tr><tr><td data-l="ของ">[Decent] Chaos Box</td><td class="nw" data-l="โอกาส">9.68%</td></tr></tbody></table></details>

</section>

</div>

</div>
