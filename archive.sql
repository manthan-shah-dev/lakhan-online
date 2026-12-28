-- Run once, after schema.sql
CREATE TABLE IF NOT EXISTS archived_bills (
  id INT PRIMARY KEY, customer VARCHAR(80), phone VARCHAR(15), pay_mode VARCHAR(10),
  total DECIMAL(10,2) NOT NULL, tax DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL, archived_at DATETIME NOT NULL, INDEX (archived_at), INDEX (phone)
);
CREATE TABLE IF NOT EXISTS archived_bill_items (
  id INT PRIMARY KEY, bill_id INT NOT NULL, stock_id INT NOT NULL,
  item_code VARCHAR(40) NOT NULL, item_name VARCHAR(120) NOT NULL,
  qty INT NOT NULL, returned INT NOT NULL, price DECIMAL(10,2) NOT NULL, gst_rate INT NOT NULL, INDEX (bill_id)
);
CREATE TABLE IF NOT EXISTS archived_exchanges (
  id INT PRIMARY KEY, bill_id INT NOT NULL, old_stock_id INT NOT NULL, new_stock_id INT NOT NULL,
  difference DECIMAL(10,2) NOT NULL, created_at DATETIME NOT NULL, INDEX (bill_id)
);
