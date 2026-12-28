import mysql from 'mysql2/promise';
const env = process.env;

export default async () => {
  const db = await mysql.createConnection({
    host: env.DB_HOST, port: Number(env.DB_PORT || 4000), user: env.DB_USER,
    password: env.DB_PASSWORD, database: env.DB_NAME,
    allowPublicKeyRetrieval: ['localhost', '127.0.0.1'].includes(env.DB_HOST),
    ssl: ['localhost', '127.0.0.1'].includes(env.DB_HOST) ? undefined : { minVersion: 'TLSv1.2', ...(env.DB_CA && { ca: env.DB_CA.replace(/\\n/g, '\n') }) },
  });
  // GST records must be kept for years, so never delete the archive sooner by accident
  const keepYears = Number(env.ARCHIVE_KEEP_YEARS) || 8;
  try {
    await db.beginTransaction();
    // one fixed cutoff, so exactly what is copied is what gets deleted
    const [[{ cutoff }]] = await db.query('SELECT UTC_TIMESTAMP() - INTERVAL 90 DAY AS cutoff');
    const old = 'b.created_at < ?';
    await db.query(`INSERT INTO archived_bills
      SELECT b.id, b.customer, b.phone, b.pay_mode, b.total, b.tax, b.created_at, UTC_TIMESTAMP() FROM bills b WHERE ${old}`, [cutoff]);
    await db.query(`INSERT INTO archived_bill_items
      SELECT i.id, i.bill_id, i.stock_id, CONCAT(s.item_no, s.color, s.size), CONCAT(s.name, ' ', s.color_name),
             i.qty, i.returned, i.price, i.gst_rate
      FROM bill_items i JOIN bills b ON b.id = i.bill_id JOIN stock s ON s.id = i.stock_id WHERE ${old}`, [cutoff]);
    await db.query(`INSERT INTO archived_exchanges
      SELECT e.* FROM exchanges e JOIN bills b ON b.id = e.bill_id WHERE ${old}`, [cutoff]);
    await db.query(`DELETE e FROM exchanges e JOIN bills b ON b.id = e.bill_id WHERE ${old}`, [cutoff]);
    await db.query(`DELETE i FROM bill_items i JOIN bills b ON b.id = i.bill_id WHERE ${old}`, [cutoff]);
    await db.query(`DELETE b FROM bills b WHERE ${old}`, [cutoff]);

    const expired = 'a.archived_at < UTC_TIMESTAMP() - INTERVAL ? YEAR';
    for (const table of ['archived_exchanges', 'archived_bill_items'])
      await db.query(`DELETE t FROM ${table} t JOIN archived_bills a ON a.id = t.bill_id WHERE ${expired}`, [keepYears]);
    await db.query(`DELETE a FROM archived_bills a WHERE ${expired}`, [keepYears]);
    await db.commit();
  } catch (e) {
    await db.rollback();
    throw e;
  } finally {
    await db.end();
  }
};
