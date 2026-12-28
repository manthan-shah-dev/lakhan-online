import { jsPDF } from 'jspdf';
// The built-in PDF font has no rupee sign, so amounts use "Rs."
const rs = n => 'Rs. ' + Number(n).toFixed(2);

export function makePdf(b) {
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const text = (t, x, y, size = 11, bold = false, align = 'left') => {
    d.setFont('helvetica', bold ? 'bold' : 'normal'); d.setFontSize(size); d.text(String(t), x, y, { align });
  };
  const head = () => {
    d.rect(10, 10, 190, 277);
    text('LAKHAN COLLECTION', 105, 24, 22, true, 'center');
    text("Men's wear", 105, 31, 11, false, 'center');
    d.line(10, 36, 200, 36);
    text(`Bill No: ${b.id}`, 15, 44, 12, true);
    text(`Date: ${new Date().toLocaleString('en-IN')}`, 195, 44, 11, false, 'right');
    text(`Customer: ${b.customer || '-'}`, 15, 51);
    text(`Mobile: ${b.phone || '-'}`, 195, 51, 11, false, 'right');
    d.line(10, 56, 200, 56);
    text('Item', 15, 63, 11, true); text('Qty', 130, 63, 11, true, 'right');
    text('Rate', 162, 63, 11, true, 'right'); text('Amount', 195, 63, 11, true, 'right');
    d.line(10, 67, 200, 67);
  };
  head();
  let y = 75;
  for (const x of b.items) {
    if (y > 225) { d.addPage(); head(); y = 75; }
    text(`${x.name} ${x.color_name} ${x.size}`.slice(0, 48), 15, y);
    text(`${x.item_no}${x.color}${x.size}`, 15, y + 5, 9);
    text(x.qty, 130, y, 11, false, 'right'); text(rs(x.price), 162, y, 11, false, 'right');
    text(rs(x.qty * x.price), 195, y, 11, false, 'right');
    y += 12;
  }
  d.line(10, 235, 200, 235);
  text(`Paid by: ${b.pay}`, 15, 244);
  if (b.tax > 0) text(`GST included: ${rs(b.tax)}`, 15, 251);
  if (b.points != null) text(`Loyalty points: ${b.points}`, 15, 258);
  text(`TOTAL: ${rs(b.total)}`, 195, 246, 16, true, 'right');
  d.line(10, 263, 200, 263);
  text('No exchange without bill. No return under any condition.', 105, 272, 11, true, 'center');
  text('Thank you, visit again', 105, 280, 10, false, 'center');
  return d;
}
