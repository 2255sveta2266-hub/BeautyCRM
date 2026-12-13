BEGIN;

-- Учитываем длительность услуг и проверяем расписание при сохранении.
CREATE OR REPLACE FUNCTION prevent_appointment_overlap()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  visit_duration integer;
BEGIN
  IF NEW.status = 'cancelled' THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status <> 'cancelled' AND
       ROW(OLD."masterId", OLD."serviceId", OLD.date, OLD.time)
       IS NOT DISTINCT FROM ROW(NEW."masterId", NEW."serviceId", NEW.date, NEW.time)
    THEN RETURN NEW; END IF;
  END IF;

  -- Параллельные записи к одному мастеру на одну дату проверяются по очереди.
  PERFORM pg_advisory_xact_lock(NEW."masterId", NEW.date - DATE '2000-01-01');
  SELECT duration INTO visit_duration FROM services WHERE id = NEW."serviceId";
  IF NEW.date + NEW.time + visit_duration * INTERVAL '1 minute' > NEW.date + TIME '21:00' THEN
    RAISE EXCEPTION 'Приём заканчивается после закрытия' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM appointments a JOIN services s ON s.id = a."serviceId"
    WHERE a."masterId" = NEW."masterId" AND a.date = NEW.date
      AND a.status <> 'cancelled' AND a.id IS DISTINCT FROM NEW.id
      AND a.date + a.time < NEW.date + NEW.time + visit_duration * INTERVAL '1 minute'
      AND NEW.date + NEW.time < a.date + a.time + s.duration * INTERVAL '1 minute'
  ) THEN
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
