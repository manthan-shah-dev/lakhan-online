// Adds sample stock for practice:  node scripts/seed.mjs
// Removes unused sample stock:     node scripts/seed.mjs remove
import mysql from 'mysql2/promise';
process.loadEnvFile('.env');
const env = process.env;
const items = [['T0000','Sample T-shirt','B','Blue','S',499,5],['T0000','Sample T-shirt','K','Black','M',499,2],
  ['S0000','Sample Shirt','W','White','L',899,6],['J0000','Sample Jeans','K','Black','32',1299,4],
  ['K0000','Sample Kurta','R','Red','XL',1499,3],['B0000','Sample Blazer','K','Black','40',3999,2]];
const db = await mysql.createConnection({ host: env.DB_HOST, port: Number(env.DB_PORT), user: env.DB_USER,
  password: env.DB_PASSWORD, database: env.DB_NAME, allowPublicKeyRetrieval: true });
if (process.argv[2] === 'remove') {
  const [r] = await db.query("DELETE FROM stock WHERE name LIKE 'Sample %' AND id NOT IN (SELECT stock_id FROM bill_items)");
  console.log(`Removed ${r.affectedRows} sample entries. Ones already on a bill are kept.`);
} else {
  const [r] = await db.query('INSERT IGNORE INTO stock (item_no,name,color,color_name,size,price,qty) VALUES ?', [items]);
  console.log(`Added ${r.affectedRows} sample entries.`);
}
await db.end();
