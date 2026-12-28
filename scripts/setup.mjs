import fs from 'node:fs';
import { createInterface } from 'node:readline/promises';
import mysql from 'mysql2/promise';

if (fs.existsSync('.env')) process.exit(0); // already set up

const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async q => (await rl.question(q)).trim();
const password = await ask('MySQL root password: ');
const owner = await ask('Choose an owner password: ');
const staff = await ask('Choose a different staff password: ');
rl.close();
if (!owner || !staff || owner === staff || [password, owner, staff].some(v => v.includes("'"))) {
  console.error("Passwords must be filled in, different, and without the ' character. Run again.");
  process.exit(1);
}
try {
  const db = await mysql.createConnection({ host: 'localhost', user: 'root', password, multipleStatements: true, allowPublicKeyRetrieval: true });
  await db.query('CREATE DATABASE IF NOT EXISTS lakhan; USE lakhan;');
  const [tables] = await db.query("SHOW TABLES LIKE 'stock'");
  if (!tables.length) await db.query(fs.readFileSync('schema.sql', 'utf8'));
  await db.query(fs.readFileSync('archive.sql', 'utf8'));
  await db.end();
} catch (e) {
  console.error('Database setup failed: ' + e.message);
  process.exit(1);
}
fs.writeFileSync('.env', `DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD='${password}'
DB_NAME=lakhan
APP_PASSWORD='${owner}'
STAFF_PASSWORD='${staff}'
`);
console.log('Setup done.');
