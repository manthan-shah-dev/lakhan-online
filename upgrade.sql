-- Only for a database created from an earlier schema.sql
ALTER TABLE bill_items ADD returned INT NOT NULL DEFAULT 0;
CREATE TABLE exchanges (
  id INT AUTO_INCREMENT PRIMARY KEY, bill_id INT NOT NULL,
  old_stock_id INT NOT NULL, new_stock_id INT NOT NULL,
  difference DECIMAL(10,2) NOT NULL, created_at DATETIME NOT NULL
);
