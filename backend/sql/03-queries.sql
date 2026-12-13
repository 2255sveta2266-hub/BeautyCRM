-- Результаты можно сохранить из панели Data Output в pgAdmin.
SELECT * FROM appointments;
SELECT id, date, time FROM appointments WHERE status = 'pending';
SELECT id, name, price FROM services ORDER BY price DESC;
BEGIN;
INSERT INTO services (name, price, duration) VALUES ('SQL демо услуга', 900, 45) RETURNING *;
UPDATE services SET price = 1000 WHERE name = 'SQL демо услуга' RETURNING *;
DELETE FROM services WHERE name = 'SQL демо услуга' RETURNING *;
ROLLBACK;

SELECT a.id, c.name AS client, m.name AS master, s.name AS service, a.date, a.time
FROM appointments a
JOIN clients c ON c.id = a."clientId"
JOIN masters m ON m.id = a."masterId"
JOIN services s ON s.id = a."serviceId"
ORDER BY a.date, a.time, a.id;

SELECT s.name, COUNT(a.id) AS appointment_count
FROM services s
LEFT JOIN appointments a ON a."serviceId" = s.id
GROUP BY s.id, s.name
ORDER BY appointment_count DESC, s.name;
