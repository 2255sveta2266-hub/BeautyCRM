import { useEffect, useState } from "react";
import { request } from "../services/api";
import type { Appointment } from "../types";

type Visit = Pick<Appointment, "id" | "date" | "time" | "status"> & { service: string; master: string };
const labels: Record<Visit["status"], string> = {
  pending: "Ожидает подтверждения",
  confirmed: "Подтверждена",
  completed: "Завершена",
  cancelled: "Отменена",
};

export function MyAppointments() {
  const [visits, setVisits] = useState<Visit[] | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    request<Visit[]>("/booking/appointments").then(
      result => { if (active) setVisits(result); },
      reason => { if (active) setError(reason instanceof Error ? reason.message : "Не удалось загрузить записи."); },
    );
    return () => { active = false; };
  }, [revision]);

  return (
    <div className="booking-form">
      <button type="button" className="button button-outline" onClick={() => {
        setError("");
        setVisits(null);
        setRevision(value => value + 1);
      }}>Обновить список</button>
      {error ? <p role="alert">{error}</p> : visits === null ? <p role="status">Загружаем записи…</p> :
        visits.length === 0 ? <p>У тебя пока нет записей.</p> :
        visits.map(visit => (
          <article className="data-card" key={visit.id}>
            <h3>{visit.service}</h3>
            <p>{visit.master} · {visit.date.split("-").reverse().join(".")} в {visit.time}</p>
            <p><strong>{labels[visit.status]}</strong></p>
          </article>
        ))}
    </div>
  );
}
