import { useState } from 'react';
import JsBarcode from 'jsbarcode';
import Scanner from './Scanner.jsx';
import { printBill, printLabels, whatsappLink } from './print.js';

// T0000BS -> item T0000, color B, size S (number, color letter, size)
const parse = text => {
  const code = text.replace(/\s/g, '').toUpperCase();
  const m = code.match(/^([A-Z]\d+)?([A-Z])?(\d+|XS|S|M|L|XL|XXL|XXXL)?$/);
  if (!m || !code) return null;
  return Object.fromEntries(Object.entries({ no: m[1], color: m[2], size: m[3] }).filter(([, v]) => v));
};
const rs = n => '₹' + Number(n).toFixed(2);
const hex = { blue: '#2457d6', black: '#111', white: '#fff', red: '#c62828', green: '#2e7d32', grey: '#888', brown: '#795548', maroon: '#7b1f3a' };
const Dot = ({ name }) => <i style={{ background: hex[String(name).toLowerCase()] || '#ccc' }} />;
const blank = { item_no: '', name: '', price: '', qty: '' };
const noColor = { code: '', color_name: '', sizes: '' };

export default function App() {
  const [pass, setPass] = useState('');
  const [role, setRole] = useState(null);
  const [ex, setEx] = useState({ bill: '', old: '', new: '' });
  const [gst, setGst] = useState(() => localStorage.getItem('gst') === 'on');
  const toggleGst = () => { localStorage.setItem('gst', gst ? 'off' : 'on'); setGst(!gst); };
  const [camera, setCamera] = useState(false);
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState(new URLSearchParams(location.search).get('tab') || 'Billing');
  const [text, setText] = useState('');
  const [found, setFound] = useState([]);
  const [cart, setCart] = useState([]);
  const [cust, setCust] = useState({ customer: '', phone: '', pay: 'Cash' });
  const [form, setForm] = useState(blank);
  const [rows, setRows] = useState([noColor]);
  const setRow = (i, k, v) => setRows(rows.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const [disc, setDisc] = useState('');
  const [size, setSize] = useState('Small');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [bill, setBill] = useState(null);

  const [report, setReport] = useState(null);
  const [label, setLabel] = useState(null);
  const barcode = code => el => el && JsBarcode(el, code, { format: 'CODE128', height: 50, width: 1.5 });

  const api = async (path, body) => {
    const res = await fetch('/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-password': pass, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  };
  const run = async fn => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const add = s => setCart(c => {
    const line = c.find(x => x.id === s.id);
    if ((line?.qty ?? 0) >= s.qty) { setMsg('No more stock'); return c; }
    return line ? c.map(x => x === line ? { ...x, qty: x.qty + 1 } : x)
      : [...c, { ...s, stock: s.qty, qty: 1 }];
  });
  const search = e => {
    e.preventDefault();
    run(async () => {
      const q = parse(text);
      if (text.trim() && !q) throw new Error('Type a code like T0000BS');
      if (tab === 'Billing' && !(q?.no && q.color && q.size)) throw new Error('Type the full code, like T0000BS');
      const rows = await api('stock?' + new URLSearchParams(q || {}));
      setFound(tab === 'Stock' ? rows : []);
      if (!rows.length) setMsg('No stock found');
      else if (tab === 'Billing') { add(rows[0]); setText(''); }
    });
  };
  const scan = code => run(async () => {
    const q = parse(code);
    if (!(q?.no && q.color && q.size)) throw new Error(`Unknown barcode ${code}`);
    const rows = await api('stock?' + new URLSearchParams(q));
    if (!rows.length) throw new Error(`No item ${code}`);
    setMsg(`Scanned ${code}`);
    add(rows[0]);
  });
  const scanned = code => run(async () => {
    const q = parse(code);
    if (!(q?.no && q.color && q.size)) throw new Error(`Unknown barcode ${code}`);
    const rows = await api('stock?' + new URLSearchParams(q));
    if (!rows.length) throw new Error(`No item ${code}`);
    add(rows[0]); setMsg(`Scanned ${code}`);
  });
  const off = Math.min(100, Math.max(0, Number(disc) || 0));
  const net = x => Math.round(Number(x.price) * (100 - off)) / 100;
  const total = cart.reduce((t, x) => t + net(x) * x.qty, 0);
  const save = how => {
    if (how === 'whatsapp' && cust.phone.replace(/\D/g, '').length < 10) return setMsg('Enter the 10-digit mobile number for WhatsApp');
    // open the window on the click itself, so Chrome does not block it
    const w = window.open('', '_blank', 'width=800,height=700');
    if (!w) return setMsg('Allow pop-ups for this site, then try again');
    run(async () => {
    try {
    const r = await api('bills', { ...cust, gst, disc: off, items: cart });
    setLabel(null); setBill({ ...r, ...cust, items: cart.map(x => ({ ...x, price: net(x) })) });
    setCart([]); setFound([]); setDisc('');
    setList(await api('stock'));
    setMsg(how === 'whatsapp' ? `Bill ${r.id} saved. Attach the downloaded PDF in WhatsApp, then press Send.` : `Bill ${r.id} saved`);
    const done = { ...r, ...cust, items: cart.map(x => ({ ...x, price: net(x) })) };
    if (how === 'whatsapp') w.location = whatsappLink(done);
    else printBill(done, size, w);
    } catch (e) { w.close(); throw e; }
    });
  };
  const saveStock = e => {
    e.preventDefault();
    run(async () => {
      const list = v => [...new Set(v.toUpperCase().split(/[,\s]+/).filter(Boolean))];
      const todo = rows.map(r => ({ color: r.code.trim().toUpperCase(), color_name: r.color_name.trim(), sizes: list(r.sizes) }));
      if (!todo.every(r => /^[A-Z]$/.test(r.color) && r.color_name && r.sizes.length && r.sizes.every(z => /^(\d+|XS|S|M|L|XL|XXL|XXXL)$/.test(z))))
        throw new Error('Give each color a short letter, a name and sizes like S,M,L');
      let item_no = form.item_no;
      const made = [];
      try {
        for (const { color, color_name, sizes } of todo) for (const size of sizes) {
          const r = await api('stock', { ...form, item_no, color, color_name, size });
          item_no = r.item_no; // keep the same number for the rest
          made.push({ code: r.code, count: +form.qty, name: `${form.name} ${color_name} ${size}`, price: form.price });
        }
      } finally {
        if (made.length) {
          setLabel(made); setBill(null); setRows([noColor]);
          setForm({ ...blank, item_no, name: form.name, price: form.price });
        }
      }
      setMsg(`Added ${made.length} combinations of ${item_no}`);
    });
  };
  return (<>
    <header>
      <h1>Lakhan Collection<small>Men's wear billing</small></h1>
      <div className="row login">
        <input type="password" placeholder="Shop password" value={pass} onChange={e => { setPass(e.target.value); setRole(null); setReport(null); }} />
        <button onClick={() => run(async () => { setRole((await api('me')).role); setList(await api('stock')); })}>Login</button>
        {role === 'owner' && <button aria-pressed={gst} onClick={toggleGst}>GST: {gst ? 'On' : 'Off'}</button>}
        {role && <b>{role === 'owner' ? 'Owner' : 'Staff'}</b>}
      </div>
      <nav className="row">
        {(role === 'owner' ? ['Billing', 'Exchange', 'Stock list', 'Stock'] : ['Billing', 'Exchange', 'Stock list']).map(t => <button key={t} aria-pressed={tab === t} onClick={() => { setTab(t); setFound([]); setCamera(false); if (t === 'Stock list' && role) run(async () => setList(await api('stock'))); }}>{t}</button>)}
      </nav>
    </header>
    <main className={tab === 'Billing' ? 'two' : ''}>
      <section className="box">
      {role === 'owner' && <div className="row">
        <button onClick={() => window.open('/?tab=Stock', '_blank', 'width=900,height=700')}>Open barcode window</button>
        <button disabled={busy} onClick={() => run(async () => setReport(await api('reports')))}>Reports</button>
      </div>}
      {report && <div><p>Today: {report.today.bills} bills, {rs(report.today.total)}</p>
        <p>Fast selling (30 days): {report.top.map(x => `${x.code} (${x.sold})`).join(', ') || 'none yet'}</p>
        <p>Low stock: {report.low.map(x => `${x.code} (${x.qty} left)`).join(', ') || 'none'}</p></div>}
      {tab !== 'Stock list' && <form className="row" onSubmit={search}>
        <input className="wide" autoFocus placeholder="Scan barcode or type code, e.g. T0000BS" value={text} onChange={e => setText(e.target.value)} />
        <button disabled={busy}>{tab === 'Billing' ? 'Add to bill' : 'Find'}</button>
      </form>}
      <p role="status">{msg}</p>
      {found.length > 0 && <table><thead><tr><th>No</th><th>Item</th><th>Color</th><th>Size</th><th>Price</th><th>Stock</th><th></th></tr></thead>
        <tbody>{found.map(s => <tr key={s.id}><td>{s.item_no}</td><td>{s.name}</td><td>{s.color_name}</td><td>{s.size}</td><td>{rs(s.price)}</td><td>{s.qty}</td>
          <td>{tab === 'Billing' && s.qty > 0 && <button onClick={() => add(s)}>Add</button>}</td></tr>)}</tbody></table>}
      {tab === 'Stock list' && role && (() => {
        const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
        const shown = list.filter(s => {
          const text = `${s.item_no}${s.color}${s.size} ${s.item_no} ${s.name} ${s.color_name} ${s.size}`.toLowerCase().split(' ');
          return words.every(w => text.some(t => t.startsWith(w)));
        });
        return <div>
          <div className="row"><input className="wide" placeholder="Search code, item, color or size" value={filter} onChange={e => setFilter(e.target.value)} /></div>
          <p>{shown.length} entries, {shown.reduce((n, s) => n + s.qty, 0)} pieces</p>
          <table><thead><tr><th>Code</th><th>Item</th><th>Color</th><th>Size</th><th>Qty</th><th>Price</th></tr></thead>
            <tbody>{shown.map(s => <tr key={s.id}><td>{s.item_no}{s.color}{s.size}</td><td>{s.name}</td><td>{s.color_name}</td><td>{s.size}</td>
              <td style={s.qty <= 2 ? { color: '#c62828', fontWeight: 700 } : undefined}>{s.qty}</td><td>{rs(s.price)}</td></tr>)}</tbody></table>
        </div>;
      })()}
      {tab === 'Exchange' && role && <div>
        <button onClick={() => setCamera(!camera)}>{camera ? 'Close camera' : 'Scan with camera'}</button>
        {camera && <Scanner onCode={code => setEx(x => !x.old ? { ...x, old: code } : code === x.old ? x : { ...x, new: code })} />}
        <p>Scan the returned item first, then the new item.</p>
      </div>}
      {tab === 'Exchange' && <form className="row" onSubmit={e => {
        e.preventDefault();
        run(async () => {
          const { difference: d } = await api('exchange', ex);
          setEx({ bill: '', old: '', new: '' });
          setMsg(d > 0 ? `Exchanged. Collect ${rs(d)}` : d < 0 ? `Exchanged. Give back ${rs(-d)}` : 'Exchanged. Nothing to pay');
        });
      }}>
        {[['bill', 'Old bill number'], ['old', 'Returned item code'], ['new', 'New item code']].map(([k, label]) =>
          <input key={k} required placeholder={label} value={ex[k]} onChange={e => setEx({ ...ex, [k]: e.target.value })} />)}
        <button disabled={busy || !role}>Exchange</button>
      </form>}
      {tab === 'Billing' && role && list.some(s => s.qty > 0) && <>
        <h2>Quick items</h2>
        <div className="row quick">{list.filter(s => s.qty > 0).slice(0, 8).map(s => <button key={s.id} onClick={() => add(s)}>
          <Dot name={s.color_name} /><b>{s.item_no}{s.color}{s.size}</b><br />{s.name}, {rs(s.price)}</button>)}</div>
      </>}
      {tab === 'Billing' ? <>
        {role && <button onClick={() => setCamera(!camera)}>{camera ? 'Close camera' : 'Scan with camera'}</button>}
        {camera && role && <Scanner onCode={scanned} />}
      </> : null}
      </section>
      {tab === 'Billing' && <section className="box">
        <h2>Current bill</h2>
        <div className="row">
          <input placeholder="Customer name" value={cust.customer} onChange={e => setCust({ ...cust, customer: e.target.value })} />
          <input placeholder="Mobile" value={cust.phone} onChange={e => setCust({ ...cust, phone: e.target.value })} />
          <select value={cust.pay} onChange={e => setCust({ ...cust, pay: e.target.value })}><option>Cash</option><option>UPI</option><option>Card</option><option>Udhaar</option></select>
        </div>
        <table><tbody>{cart.map(x => <tr key={x.id}><td><Dot name={x.color_name} />{x.name} {x.color_name} {x.size}<br /><small>{x.item_no}{x.color}{x.size}</small></td><td>{x.qty} × {rs(net(x))}</td>
          <td><button onClick={() => setCart(cart.filter(c => c.id !== x.id))}>Remove</button></td></tr>)}</tbody></table>
        <div className="row"><input type="number" min="0" max="100" placeholder="Discount %" value={disc} onChange={e => setDisc(e.target.value)} /></div>
        <div className="total">{rs(total)}</div>
        <div className="row"><select aria-label="Bill size" value={size} onChange={e => setSize(e.target.value)}><option value="Small">Small (receipt)</option><option value="A4">A4</option></select></div>
        <div className="row">
          <button className="go" disabled={busy || !cart.length} onClick={() => save('whatsapp')}>Save &amp; WhatsApp</button>
          <button className="go" disabled={busy || !cart.length} onClick={() => save('print')}>Save &amp; Print</button>
        </div>
        {bill && <div className="row"><button onClick={() => printBill(bill, size)}>Print bill {bill.id} again</button>
          <button onClick={() => window.open(whatsappLink(bill), '_blank')} disabled={!bill.phone}>WhatsApp again</button></div>}
        <p><small>No exchange without bill. No return under any condition.</small></p>
      </section>}
      {tab === 'Stock' && role === 'owner' && <section className="box"><form className="row" onSubmit={saveStock}>
        {Object.keys(blank).map(k => <input key={k} required placeholder={{ item_no: 'T for new T-shirt, or T0000', qty: 'Qty of each' }[k] || k} type={k === 'price' || k === 'qty' ? 'number' : 'text'}
          value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} />)}
        {rows.map((r, i) => <div className="row wide" key={i} style={{ flexBasis: '100%' }}>
          <input required maxLength="1" placeholder="Short, e.g. B" value={r.code} onChange={e => setRow(i, 'code', e.target.value)} />
          <input required placeholder="Color name, e.g. Blue" value={r.color_name} onChange={e => setRow(i, 'color_name', e.target.value)} />
          <input required placeholder="Sizes: S,M" value={r.sizes} onChange={e => setRow(i, 'sizes', e.target.value)} />
          {rows.length > 1 && <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>}
        </div>)}
        <button type="button" onClick={() => setRows([...rows, noColor])}>Add another color</button>
        <button className="go" disabled={busy}>Add stock and make barcode</button>
      </form></section>}
      {tab === 'Stock' && label && <div>{label.map(l => <svg key={l.code} ref={barcode(l.code)} />)}
        <div><button onClick={() => printLabels(label)}>Print {label.reduce((n, l) => n + l.count, 0)} labels</button></div></div>}
    </main>
  </>);
}
