import JsBarcode from 'jsbarcode';
import { makePdf } from './pdf.js';
const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rs = n => '₹' + Number(n).toFixed(2);
const TERMS = ['No exchange without bill.', 'No return under any condition.'];
const code = x => x.item_no + x.color + x.size;
const date = () => new Date().toLocaleString('en-IN');

function show(body, style, w = window.open('', '_blank', 'width=800,height=700')) {
  if (!w) return alert('Allow pop-ups for this site, then press the button again.');
  w.document.write(`<meta charset="utf-8"><title>Print</title><style>${style}@media print{button{display:none}}</style><button onclick="print()">Print</button>${body}`);
  w.document.close();
  w.focus();
}
const SIZES = {
  A4: '@page{size:A4;margin:10mm}body{font:16px system-ui;margin:0;padding:8mm;box-sizing:border-box;min-height:272mm;display:flex;flex-direction:column;text-align:center;border:1px solid #000}.items{flex:1;border-top:2px solid #000;border-bottom:2px solid #000}table{width:100%;border-collapse:collapse;text-align:left}td{padding:8px;border-bottom:1px solid #999}',
  Small: '@page{margin:2mm}body{font:12px monospace;width:72mm;margin:auto;text-align:center}table{width:100%;text-align:left}',
};
export const printBill = (b, size, w) => show(`<h2>LAKHAN COLLECTION</h2><p>Bill ${b.id}, ${date()}<br>${esc(b.customer)} ${esc(b.phone)}<br>Paid by ${esc(b.pay)}</p>
<div class="items"><table>${b.items.map(x => `<tr><td>${esc(code(x))} ${esc(x.name)} ${esc(x.color_name)}</td><td>${x.qty} × ${x.price}</td><td>${rs(x.qty * x.price)}</td></tr>`).join('')}</table></div>
<p>${b.tax > 0 ? `GST included: ${rs(b.tax)}<br>` : ''}<b>Total: ${rs(b.total)}</b>${b.points != null ? `<br>Loyalty points: ${b.points}` : ''}</p>
<p><b>${TERMS.join('<br>')}</b></p><p>Thank you, visit again</p>`, SIZES[size], w);

// WhatsApp takes text only; the person presses Send
export const whatsappLink = b => {
  const digits = String(b.phone).replace(/\D/g, '');
  makePdf(b).save(`Lakhan-bill-${b.id}.pdf`); // attach this file in the chat
  const text = `Lakhan Collection, bill ${b.id}: total ${rs(b.total)}. Your bill PDF is attached. Thank you.`;
  return `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${encodeURIComponent(text)}`;
};
export const printLabels = list => show(list.map(l => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  JsBarcode(svg, l.code, { format: 'CODE128', height: 45, width: 1.5 });
  return `<div>Lakhan Collection<br>${esc(l.name)} ${rs(l.price)}<br>${svg.outerHTML}</div>`.repeat(l.count);
}).join(''), SIZES.Small);
