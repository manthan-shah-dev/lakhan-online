CREATE TABLE stock (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_no VARCHAR(20) NOT NULL,
  name VARCHAR(80) NOT NULL,
  color VARCHAR(20) NOT NULL,
  color_name VARCHAR(30) NOT NULL,
  size VARCHAR(10) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  qty INT NOT NULL DEFAULT 0,
  UNIQUE KEY (item_no, color, size)
);
CREATE TABLE bills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  customer VARCHAR(80), phone VARCHAR(15), pay_mode VARCHAR(10),
  total DECIMAL(10,2) NOT NULL, tax DECIMAL(10,2) NOT NULL,
  created_at DATETIME NOT NULL
);
CREATE TABLE bill_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  bill_id INT NOT NULL, stock_id INT NOT NULL,
  qty INT NOT NULL, returned INT NOT NULL DEFAULT 0, price DECIMAL(10,2) NOT NULL, gst_rate INT NOT NULL,
  FOREIGN KEY (bill_id) REFERENCES bills(id),
  FOREIGN KEY (stock_id) REFERENCES stock(id)
);
CREATE TABLE exchanges (
  id INT AUTO_INCREMENT PRIMARY KEY, bill_id INT NOT NULL,
  old_stock_id INT NOT NULL, new_stock_id INT NOT NULL,
  difference DECIMAL(10,2) NOT NULL, created_at DATETIME NOT NULL
);
