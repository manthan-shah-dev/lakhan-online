// Next 4-digit number for a type letter. After 9999, reuses a sold-out number with no active bills.
export async function getNextItemNo(pool, letter) {
  const pattern = `^${letter}[0-9]{4}$`; // letter is already checked by the caller
  const [[{ n }]] = await pool.query(
    'SELECT MAX(CAST(SUBSTRING(item_no,2) AS UNSIGNED)) AS n FROM stock WHERE item_no REGEXP ?', [pattern]);
  if (n === null) return letter + '0000';
  if (Number(n) < 9999) return letter + String(Number(n) + 1).padStart(4, '0');
  const [free] = await pool.query(
    `SELECT s.item_no FROM stock s LEFT JOIN bill_items i ON i.stock_id = s.id
     WHERE s.item_no REGEXP ? GROUP BY s.item_no
     HAVING COUNT(i.id) = 0 AND MAX(s.qty) = 0 ORDER BY s.item_no LIMIT 1`, [pattern]);
  if (!free.length) throw new Error(`No free ${letter} number up to 9999`);
  await pool.query('DELETE FROM stock WHERE item_no = ?', [free[0].item_no]);
  return free[0].item_no;
}
