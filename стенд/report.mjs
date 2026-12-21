import fs from 'fs';
import sharp from 'sharp';
const { methods, results } = JSON.parse(fs.readFileSync('results/summary.json', 'utf8'));
const withT = results.filter((r) => r.hasTruth);
const avg = (id, k) => { const v = withT.map((r) => r.m[id][k]).filter((x) => x != null); return v.reduce((a, b) => a + b, 0) / (v.length || 1); };
const med = (id, k) => { const v = results.map((r) => r.m[id][k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
const good = (id) => withT.filter((r) => r.m[id].iou >= 0.95).length;
const cls = (v) => (v >= 0.95 ? 'ok' : v >= 0.8 ? 'mid' : 'bad');

let html = `<!doctype html><meta charset="utf-8"><title>Стенд: удаление фона у логотипов</title>
<style>
body{font:14px/1.4 -apple-system,Helvetica,Arial;margin:24px;background:#111;color:#eee}
h1{font-size:20px} table{border-collapse:collapse;margin:12px 0 28px}
td,th{padding:6px 12px;border-bottom:1px solid #333;text-align:left}
.ok{color:#6fdc8c}.mid{color:#f0c040}.bad{color:#ff6b6b}
.row{display:flex;gap:10px;margin:0 0 22px;align-items:flex-start}
.cell{width:230px}.cell b{display:block;font-weight:600;margin-top:4px}.cell small{color:#aaa}
.chk{width:230px;height:230px;background:conic-gradient(#ccc 25%,#fff 0 50%,#ccc 0 75%,#fff 0) 0 0/16px 16px;border-radius:6px;overflow:hidden}
.chk img{width:100%;height:100%;display:block}
h2{font-size:15px;margin:18px 0 6px;color:#9ab}
.note{color:#9aa;max-width:900px}
</style>
<h1>Стенд: удаление фона у логотипов + подгон 1:1</h1>
<p class="note">Тест на ${results.length} синтетических логотипах (с эталонной маской). Время замерено на CPU в Node (onnxruntime-node), это не WebGPU в браузере.
«Простая заливка» — упрощённая база для ориентира, не настоящий алгоритм приложения (в нём есть очистка «дырок» в буквах и другие улучшения).
IoU: 1.0 = маска совпала с эталоном. MAE: средняя ошибка прозрачности, меньше — лучше.</p>
<table><tr><th>Метод</th><th>Средний IoU</th><th>Средняя MAE</th><th>Логотипов с IoU ≥ 0.95</th><th>Время, медиана</th></tr>`;
for (const m of methods)
  html += `<tr><td>${m.label}</td><td class="${cls(avg(m.id,'iou'))}">${avg(m.id,'iou').toFixed(3)}</td><td>${avg(m.id,'mae').toFixed(3)}</td><td>${good(m.id)} из ${withT.length}</td><td>${med(m.id,'ms')} мс</td></tr>`;
html += `</table>`;
for (const r of results) {
  html += `<h2>${r.name}</h2><div class="row"><div class="cell"><div class="chk"><img src="${r.name}/original.png"></div><b>Оригинал</b></div>`;
  for (const m of methods) {
    const x = r.m[m.id];
    html += `<div class="cell"><div class="chk"><img src="${r.name}/${m.id}.png"></div><b>${m.label}</b><small class="${x.iou!=null?cls(x.iou):''}">${x.iou!=null?'IoU '+x.iou.toFixed(3)+' · ':''}${x.ms} мс</small></div>`;
  }
  html += `</div>`;
}
fs.writeFileSync('results/index.html', html);

// контактный лист для беглого просмотра одним PNG (шахматка под прозрачностью)
const T = 200, cols = methods.length + 1;
const chk = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}"><defs><pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#fff"/><rect width="10" height="10" fill="#ccc"/><rect x="10" y="10" width="10" height="10" fill="#ccc"/></pattern></defs><rect width="100%" height="100%" fill="url(#p)"/></svg>`)).png().toBuffer();
const comps = [];
for (let r = 0; r < results.length; r++) {
  const names = ['original', ...methods.map((m) => m.id)];
  for (let c = 0; c < names.length; c++) {
    const img = await sharp(`results/${results[r].name}/${names[c]}.png`).resize(T, T, { fit: 'contain', background: { r:0,g:0,b:0,alpha:0 } }).png().toBuffer();
    comps.push({ input: chk, left: c * T, top: r * T }, { input: img, left: c * T, top: r * T });
  }
}
await sharp({ create: { width: cols * T, height: results.length * T, channels: 3, background: '#222' } }).composite(comps).png().toFile('results/contact_sheet.png');
console.log('ok');
