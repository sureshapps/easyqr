BEGIN;
ALTER TABLE easyqr.users
  ADD COLUMN IF NOT EXISTS username varchar(40),
  ADD COLUMN IF NOT EXISTS phone varchar(32),
  ADD COLUMN IF NOT EXISTS timezone varchar(80),
  ADD COLUMN IF NOT EXISTS avatar text,
  ADD COLUMN IF NOT EXISTS otp_key text,
  ADD COLUMN IF NOT EXISTS otp_step bigint;
CREATE UNIQUE INDEX IF NOT EXISTS easyqr_username ON easyqr.users (lower(username));

CREATE TABLE IF NOT EXISTS easyqr.audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  happened timestamptz NOT NULL DEFAULT now(),
  actor bigint,
  event text NOT NULL,
  target bigint NOT NULL
);
REVOKE ALL ON easyqr.audit FROM PUBLIC;
COMMIT;
