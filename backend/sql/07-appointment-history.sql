BEGIN;

ALTER TABLE appointments
  ADD COLUMN IF NOT EXISTS "priceAtBooking" numeric(12,2) CHECK ("priceAtBooking" > 0),
  ADD COLUMN IF NOT EXISTS "durationAtBooking" integer CHECK ("durationAtBooking" BETWEEN 5 AND 480);

-- Старые тарифы не хранились. Для уже созданных записей берём значения из каталога на день миграции.
UPDATE appointments a SET
  "priceAtBooking" = COALESCE(a."priceAtBooking", s.price),
  "durationAtBooking" = COALESCE(a."durationAtBooking", s.duration)
FROM services s
WHERE s.id = a."serviceId" AND (a."priceAtBooking" IS NULL OR a."durationAtBooking" IS NULL);

ALTER TABLE appointments
  ALTER COLUMN "priceAtBooking" SET NOT NULL,
  ALTER COLUMN "durationAtBooking" SET NOT NULL;

CREATE TABLE IF NOT EXISTS master_working_hours (
  "masterId" integer REFERENCES masters(id) ON DELETE CASCADE,
  weekday integer CHECK (weekday BETWEEN 1 AND 7),
  opens time,
  closes time,
  break_start time,
  break_end time,
  PRIMARY KEY ("masterId", weekday),
  CHECK (
    (opens IS NULL AND closes IS NULL AND break_start IS NULL AND break_end IS NULL)
    OR (
      opens IS NOT NULL AND closes IS NOT NULL
      AND opens >= TIME '09:00' AND opens < closes AND closes <= TIME '21:00'
      AND (
        (break_start IS NULL AND break_end IS NULL)
        OR (break_start IS NOT NULL AND break_end IS NOT NULL
            AND opens <= break_start AND break_start < break_end AND break_end <= closes)
      )
    )
  )
);

-- Отсутствие настройки сохраняет прежние часы работы салона. Пустая смена означает выходной.
CREATE OR REPLACE FUNCTION fits_master_hours(master_id integer, day date, starts time, minutes integer)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT starts >= COALESCE(h.opens, TIME '09:00')
    AND day + starts + minutes * INTERVAL '1 minute' <= day + COALESCE(h.closes, TIME '21:00')
    AND (h.weekday IS NULL OR h.opens IS NOT NULL)
    AND (h.break_start IS NULL OR starts >= h.break_end
      OR day + starts + minutes * INTERVAL '1 minute' <= day + h.break_start)
  FROM (VALUES (1)) fallback(dummy)
  LEFT JOIN master_working_hours h ON h."masterId" = master_id
     AND h.weekday = EXTRACT(ISODOW FROM day);
$$;

CREATE OR REPLACE FUNCTION appointment_interval_free(
  master_id integer, day date, starts time, minutes integer, exclude_id integer
)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM appointments a
    WHERE a."masterId" = master_id AND a.date = day
      AND a.status <> 'cancelled' AND a.id IS DISTINCT FROM exclude_id
      AND a.date + a.time < day + starts + minutes * INTERVAL '1 minute'
      AND day + starts < a.date + a.time + a."durationAtBooking" * INTERVAL '1 minute'
  );
$$;

CREATE OR REPLACE FUNCTION prevent_appointment_overlap()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('pending', 'confirmed') THEN
      RAISE EXCEPTION 'Новая запись должна ожидать подтверждения или быть подтверждена' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    IF NEW.status <> OLD.status AND NOT (
      (OLD.status = 'pending' AND NEW.status IN ('confirmed', 'cancelled'))
      OR (OLD.status = 'confirmed' AND NEW.status IN ('completed', 'cancelled'))
    ) THEN
      RAISE EXCEPTION 'Этот переход между статусами недоступен' USING ERRCODE = 'P0002';
    END IF;

    IF OLD.status IN ('completed', 'cancelled') AND
       ROW(OLD."masterId", OLD."serviceId", OLD.date, OLD.time)
       IS DISTINCT FROM ROW(NEW."masterId", NEW."serviceId", NEW.date, NEW.time) THEN
      RAISE EXCEPTION 'Завершённый или отменённый визит нельзя переносить' USING ERRCODE = 'P0002';
    END IF;

    NEW."priceAtBooking" := OLD."priceAtBooking";
    NEW."durationAtBooking" := OLD."durationAtBooking";
    IF ROW(OLD."masterId", OLD."serviceId", OLD.date, OLD.time)
       IS NOT DISTINCT FROM ROW(NEW."masterId", NEW."serviceId", NEW.date, NEW.time) THEN
      RETURN NEW;
    END IF;
  END IF;

  IF TG_OP = 'INSERT' OR NEW."serviceId" IS DISTINCT FROM OLD."serviceId" THEN
    SELECT price, duration INTO NEW."priceAtBooking", NEW."durationAtBooking"
    FROM services WHERE id = NEW."serviceId";
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Услуга не найдена' USING ERRCODE = '23503';
    END IF;
  END IF;

  IF NEW.status = 'cancelled' THEN RETURN NEW; END IF;
  -- Одна транзакция проверяет интервалы мастера на дату, пока остальные ждут её завершения.
  PERFORM pg_advisory_xact_lock(NEW."masterId", NEW.date - DATE '2000-01-01');
  PERFORM 1 FROM masters WHERE id = NEW."masterId" FOR SHARE;
  IF NOT EXISTS (SELECT 1 FROM master_services
                 WHERE "masterId" = NEW."masterId" AND "serviceId" = NEW."serviceId") THEN
    RAISE EXCEPTION 'Мастеру не назначена эта услуга' USING ERRCODE = 'P0002';
  END IF;
  IF NOT fits_master_hours(NEW."masterId", NEW.date, NEW.time, NEW."durationAtBooking") THEN
    RAISE EXCEPTION 'Время вне рабочего графика мастера или пересекается с перерывом' USING ERRCODE = 'P0002';
  END IF;
  IF NOT appointment_interval_free(NEW."masterId", NEW.date, NEW.time, NEW."durationAtBooking", NEW.id) THEN
    RAISE EXCEPTION 'Время мастера занято' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS appointments_no_overlap ON appointments;
CREATE TRIGGER appointments_no_overlap
BEFORE INSERT OR UPDATE ON appointments
FOR EACH ROW EXECUTE FUNCTION prevent_appointment_overlap();

COMMIT;
