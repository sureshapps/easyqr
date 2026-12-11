ALTER TABLE easyqr_users
  ADD COLUMN role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  ADD COLUMN suspended_at DATETIME DEFAULT NULL;
