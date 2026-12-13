BEGIN;

-- Меняем только прежние стартовые подписи, оставляя ID и связи записей.
UPDATE clients SET name = 'Марина Белова'
WHERE email = 'client1@example.test' AND name = 'Тестовый клиент 1';
UPDATE clients SET name = 'Ирина Волкова'
WHERE email = 'client2@example.test' AND name = 'Тестовый клиент 2';
UPDATE masters SET name = 'Анна Крылова'
WHERE name = 'Учебный мастер 1' AND specialization = 'Маникюр';
UPDATE masters SET name = 'Ольга Синицына'
WHERE name = 'Учебный мастер 2' AND specialization = 'Стрижки';

INSERT INTO masters (name, specialization)
SELECT v.name, v.specialization
FROM (VALUES ('Анна Крылова', 'Маникюр'), ('Ольга Синицына', 'Стрижки'),
  ('Вера Лебедева', 'Брови и ресницы'), ('Дарья Лукина', 'Окрашивание'),
  ('Алина Морозова', 'Укладки')) v(name, specialization)
WHERE NOT EXISTS (SELECT 1 FROM masters m WHERE m.name = v.name);

INSERT INTO services (name, price, duration)
SELECT v.name, v.price, v.duration
FROM (VALUES ('Маникюр', 1500, 60), ('Стрижка', 2100, 45),
  ('Маникюр с покрытием', 2200, 90), ('Педикюр', 2500, 75),
  ('Коррекция бровей', 800, 30), ('Ламинирование ресниц', 2100, 60),
  ('Тонирование волос', 3200, 90), ('Укладка', 1700, 45),
  ('Вечерняя укладка', 2600, 75)) v(name, price, duration)
WHERE NOT EXISTS (SELECT 1 FROM services s WHERE s.name = v.name);

INSERT INTO clients (name, phone, email)
SELECT v.name, v.phone, v.email FROM (VALUES
  ('Марина Белова', '+79000000001', 'client1@example.test'),
  ('Ирина Волкова', '+79000000002', 'client2@example.test'),
  ('Елена Соколова', '+79000000003', 'elena@example.test'),
  ('Наталья Миронова', '+79000000004', 'natalia@example.test')) v(name, phone, email)
WHERE NOT EXISTS (SELECT 1 FROM clients c WHERE c.email = v.email);

WITH visits(email, master, service, day_offset, visit_time, status) AS (
  VALUES
    ('client1@example.test','Анна Крылова','Маникюр с покрытием',1,'10:00','confirmed'),
    ('client2@example.test','Ольга Синицына','Стрижка',1,'14:00','confirmed'),
    ('elena@example.test','Вера Лебедева','Коррекция бровей',1,'11:00','pending'),
    ('natalia@example.test','Дарья Лукина','Тонирование волос',1,'15:00','pending'),
    ('elena@example.test','Алина Морозова','Укладка',2,'12:30','confirmed'),
    ('natalia@example.test','Анна Крылова','Педикюр',2,'16:00','pending'),
    ('client1@example.test','Вера Лебедева','Ламинирование ресниц',3,'13:00','confirmed'),
    ('client2@example.test','Алина Морозова','Вечерняя укладка',3,'17:00','pending'),
    ('elena@example.test','Ольга Синицына','Стрижка',4,'10:30','pending'),
    ('natalia@example.test','Дарья Лукина','Тонирование волос',4,'12:00','confirmed')
)
INSERT INTO appointments ("clientId","masterId","serviceId",date,time,status)
SELECT c.id, m.id, s.id, today.day + v.day_offset, v.visit_time::time, v.status
FROM visits v
CROSS JOIN LATERAL (SELECT id FROM clients WHERE email = v.email ORDER BY id LIMIT 1) c
CROSS JOIN LATERAL (SELECT id FROM masters WHERE name = v.master ORDER BY id LIMIT 1) m
CROSS JOIN LATERAL (SELECT id, duration FROM services WHERE name = v.service ORDER BY id LIMIT 1) s
CROSS JOIN (SELECT (now() AT TIME ZONE 'Asia/Irkutsk')::date AS day) today
WHERE NOT EXISTS (
  SELECT 1 FROM appointments a JOIN services current_service ON current_service.id = a."serviceId"
  WHERE a."masterId" = m.id AND (
    (a."clientId" = c.id AND a."serviceId" = s.id AND a.time = v.visit_time::time)
    OR (a.date = today.day + v.day_offset AND a.status <> 'cancelled'
      AND a.date + a.time < today.day + v.day_offset + v.visit_time::time + s.duration * INTERVAL '1 minute'
      AND today.day + v.day_offset + v.visit_time::time < a.date + a.time + current_service.duration * INTERVAL '1 minute')
  )
);

COMMIT;
