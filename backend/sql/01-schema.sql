BEGIN;
CREATE TABLE IF NOT EXISTS clients (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL CHECK (length(trim(name)) >= 2), phone text NOT NULL,
 email text, "isVip" boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS masters (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL CHECK (length(trim(name)) >= 2), specialization text NOT NULL
);
CREATE TABLE IF NOT EXISTS services (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name text NOT NULL CHECK (length(trim(name)) >= 2),
 price numeric(12,2) NOT NULL CHECK (price > 0),
 duration integer NOT NULL CHECK (duration BETWEEN 5 AND 480)
);
CREATE TABLE IF NOT EXISTS appointments (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 "clientId" integer NOT NULL REFERENCES clients(id),
 "masterId" integer NOT NULL REFERENCES masters(id),
 "serviceId" integer NOT NULL REFERENCES services(id),
 date date NOT NULL, time time NOT NULL CHECK (time BETWEEN '09:00' AND '21:00'),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','completed','cancelled')),
 comment text CHECK (length(comment) <= 500)
);
-- Отменённая запись освобождает время мастера.
CREATE UNIQUE INDEX IF NOT EXISTS appointments_active_slot
 ON appointments ("masterId", date, time) WHERE status <> 'cancelled';
CREATE TABLE IF NOT EXISTS client_accounts (
 id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 "clientId" integer NOT NULL UNIQUE REFERENCES clients(id) ON DELETE CASCADE,
 email text NOT NULL UNIQUE, password_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, "clientId" integer REFERENCES clients(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
COMMIT;
