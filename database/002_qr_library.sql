BEGIN;
CREATE TABLE IF NOT EXISTS easyqr.qr_codes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES easyqr.users(id) ON DELETE CASCADE,
  title varchar(100) NOT NULL,
  type varchar(30) NOT NULL,
  payload text NOT NULL CHECK (octet_length(payload) BETWEEN 1 AND 2953),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  archived_at timestamptz,
  restricted_at timestamptz
);
CREATE INDEX IF NOT EXISTS easyqr_qr_owner ON easyqr.qr_codes (user_id, id DESC);
COMMIT;
