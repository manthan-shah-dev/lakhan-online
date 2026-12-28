import mysql from 'mysql2/promise';
import { getNextItemNo } from '../lib/itemNo.mjs';
export const config = { path: '/api/*' };
const env = process.env;
const pool = mysql.createPool({
  host: env.DB_HOST, port: Number(env.DB_PORT || 3306), user: env.DB_USER,
  password: env.DB_PASSWORD, database: env.DB_NAME, connectionLimit: 2,
  allowPublicKeyRetrieval: ['localhost', '127.0.0.1'].includes(env.DB_HOST),
  ssl: ['localhost', '127.0.0.1'].includes(env.DB_HOST) ? undefined : { minVersion: 'TLSv1.2', ...(env.DB_CA && { ca: env.DB_CA.replace(/\\n/g, '\n') }) },
});
const json = (data, status = 200) => Response.json(data, { status });
const up = v => String(v || '').trim().toUpperCase();

export default async (req) => {
  const pass = req.headers.get('x-password');
  const role = env.APP_PASSWORD && pass === env.APP_PASSWORD ? 'owner'
    : env.STAFF_PASSWORD && pass === env.STAFF_PASSWORD ? 'staff' : null;
  if (!role) return json({ error: 'Wrong password' }, 401);
  // online, short passwords are too easy to guess
  if (!['localhost', '127.0.0.1'].includes(env.DB_HOST) && [env.APP_PASSWORD, env.STAFF_PASSWORD].some(p => p && p.length < 10))
    return json({ error: 'Set passwords of at least 10 characters before using this online' }, 403);
  const url = new URL(req.url);
  const route = req.method + ' ' + url.pathname;
  const staffRoutes = ['GET /api/me', 'GET /api/stock', 'POST /api/bills', 'POST /api/exchange'];
  if (role !== 'owner' && !staffRoutes.includes(route)) return json({ error: 'Only the owner can do this' }, 403);
  try {
    if (route === 'GET /api/me') return json({ role });
    if (route === 'POST /api/exchange') {
      const b = await req.json();
      const db = await pool.getConnection();
      try {
        await db.beginTransaction();
        const find = 'CONCAT(s.item_no,s.color,s.size)=?';
        const [[old]] = await db.query(
          `SELECT i.id, i.price, i.stock_id, i.gst_rate FROM bill_items i JOIN stock s ON s.id=i.stock_id
           WHERE i.bill_id=? AND ${find} AND i.returned < i.qty LIMIT 1 FOR UPDATE`, [b.bill, up(b.old)]);
        if (!old) throw new Error('That item is not on this bill, or was already exchanged');
        const [[item]] = await db.query(`SELECT * FROM stock s WHERE ${find} FOR UPDATE`, [up(b.new)]);
        if (!item || item.qty < 1) throw new Error('New item is not in stock');
        const difference = Number(item.price) - Number(old.price);
        await db.query('UPDATE bill_items SET returned=returned+1 WHERE id=?', [old.id]);
        await db.query('UPDATE stock SET qty=qty+1 WHERE id=?', [old.stock_id]);
        await db.query('UPDATE stock SET qty=qty-1 WHERE id=?', [item.id]);
        const rate = !old.gst_rate ? 0 : item.price / 1.05 <= 2500 ? 5 : 18;
        await db.query('INSERT INTO bill_items (bill_id,stock_id,qty,price,gst_rate) VALUES (?,?,1,?,?)', [b.bill, item.id, item.price, rate]);
        await db.query('INSERT INTO exchanges (bill_id,old_stock_id,new_stock_id,difference,created_at) VALUES (?,?,?,?,UTC_TIMESTAMP())',
          [b.bill, old.stock_id, item.id, difference]);
        await db.commit();
        return json({ difference });
      } catch (e) { await db.rollback(); return json({ error: e.message }, 400); }
      finally { db.release(); }
    }
    if (route === 'GET /api/stock') {
      const where = [], args = [];
      for (const [param, col] of [['no', 'item_no'], ['color', 'color'], ['size', 'size']]) {
        const v = up(url.searchParams.get(param));
        if (v) { where.push(`${col} = ?`); args.push(v); }
      }
      const [rows] = await pool.query(
        `SELECT * FROM stock ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY item_no, color, size LIMIT 5000`, args);
      return json(rows);
    }
    if (route === 'POST /api/stock') {
      const b = await req.json();
      let no = up(b.item_no); const color = up(b.color), size = up(b.size);
      if (!no || !b.name || !String(b.color_name || '').trim() || !color || !size || !(b.price > 0) || !Number.isInteger(+b.qty))
        return json({ error: 'Fill all stock fields' }, 400);
      if (!/^[TSJPKB](\d{4})?$/.test(no))
        return json({ error: 'Item number must be T, S, J, P, K or B, alone or with a saved number' }, 400);
      const colorName = String(b.color_name).trim();
      const [clash] = await pool.query(
        'SELECT 1 FROM stock WHERE (color=? AND color_name<>?) OR (color_name=? AND color<>?) LIMIT 1',
        [color, colorName, colorName, color]);
      if (clash.length) return json({ error: `${color} and ${colorName} do not match the saved colors` }, 400);
      if (no.length > 1) {
        const [saved] = await pool.query('SELECT 1 FROM stock WHERE item_no=? LIMIT 1', [no]);
        if (!saved.length) return json({ error: `No item ${no}. Enter only ${no[0]} for a new number` }, 400);
      }
      // A single letter means: make the next number for that type
      if (/^[A-Z]$/.test(no)) {
        try { no = await getNextItemNo(pool, no); }
        catch (e) { return json({ error: e.message }, 400); }
      }
      if (!/^[A-Z]\d+$/.test(no) || !/^[A-Z]$/.test(color) || !/^(\d+|XS|S|M|L|XL|XXL|XXXL)$/.test(size))
        return json({ error: 'Check the item number, color letter and size' }, 400);
      await pool.query(
        `INSERT INTO stock (item_no,name,color,color_name,size,price,qty) VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), color_name=VALUES(color_name), price=VALUES(price), qty=qty+VALUES(qty)`,
        [no, b.name, color, String(b.color_name).trim(), size, b.price, +b.qty]);
      return json({ code: no + color + size, item_no: no });
    }
    if (route === 'POST /api/bills') {
      const b = await req.json();
      if (!b.items?.length) return json({ error: 'Bill is empty' }, 400);
      const db = await pool.getConnection();
      try {
        await db.beginTransaction();
        let total = 0, tax = 0; const lines = [];
        for (const it of b.items) {
          const qty = +it.qty;
          if (!Number.isInteger(qty) || qty < 1) throw new Error('Invalid quantity');
          const [[s]] = await db.query('SELECT * FROM stock WHERE id=? FOR UPDATE', [it.id]);
          if (!s || s.qty < qty) throw new Error(`Not enough stock for item ${s?.item_no ?? ''}`);
          const off = Math.min(100, Math.max(0, Number(b.disc) || 0));
          const price = Math.round(Number(s.price) * (100 - off)) / 100, amount = price * qty;
          const rate = !b.gst ? 0 : price / 1.05 <= 2500 ? 5 : 18; // prices include GST
          total += amount; tax += amount - amount / (1 + rate / 100);
          await db.query('UPDATE stock SET qty=qty-? WHERE id=?', [qty, s.id]);
          lines.push([s.id, qty, price, rate]);
        }
        const [r] = await db.query(
          'INSERT INTO bills (customer,phone,pay_mode,total,tax,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())',
          [b.customer, b.phone, b.pay, total, tax]);
        await db.query('INSERT INTO bill_items (bill_id,stock_id,qty,price,gst_rate) VALUES ?',
          [lines.map(l => [r.insertId, ...l])]);
        await db.commit();
        let points = null; // 1 point per ₹100 spent, by mobile number
        if (b.phone) {
          const [[p]] = await pool.query(`SELECT SUM(total) AS spent FROM
             (SELECT total FROM bills WHERE phone=? UNION ALL SELECT total FROM archived_bills WHERE phone=?) t`, [b.phone, b.phone]);
          points = Math.floor(Number(p.spent) / 100);
        }
        return json({ id: r.insertId, total, tax, points });
      } catch (e) { await db.rollback(); return json({ error: e.message }, 400); }
      finally { db.release(); }
    }
    if (route === 'GET /api/reports') {
      const code = 'CONCAT(s.item_no,s.color,s.size) AS code';
      const [[today]] = await pool.query(
        `SELECT COUNT(*) AS bills, COALESCE(SUM(total),0) AS total FROM bills
         WHERE DATE(created_at + INTERVAL 330 MINUTE) = DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)`);
      const [top] = await pool.query(
        `SELECT ${code}, SUM(i.qty - i.returned) AS sold FROM bill_items i JOIN bills b ON b.id=i.bill_id
         JOIN stock s ON s.id=i.stock_id WHERE b.created_at > UTC_TIMESTAMP() - INTERVAL 30 DAY
         GROUP BY s.id ORDER BY sold DESC LIMIT 10`);
      const [low] = await pool.query(`SELECT ${code}, s.qty FROM stock s WHERE s.qty <= 2 ORDER BY s.qty LIMIT 20`);
      const [[ex]] = await pool.query(
        `SELECT COALESCE(SUM(difference),0) AS d FROM exchanges
         WHERE DATE(created_at + INTERVAL 330 MINUTE) = DATE(UTC_TIMESTAMP() + INTERVAL 330 MINUTE)`);
      today.total = Number(today.total) + Number(ex.d);
      return json({ today, top, low });
    }
    return json({ error: 'Not found' }, 404);
  } catch (e) { console.error(e); return json({ error: 'Database error' }, 500); }
};
