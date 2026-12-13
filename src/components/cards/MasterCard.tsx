import { useState } from "react";
import { useCRM } from "../../context/CRMContext";
import { request } from "../../services/api";
import { CardActions } from "./CardActions";
import { MasterHours } from "./MasterHours";
import type { Master } from "../../types";

interface MasterCardProps {
  master: Master;
  onEdit: () => void;
  onDelete: () => void;
}

// карточка мастера
export function MasterCard({ master, onEdit, onDelete }: MasterCardProps) {
  const { services } = useCRM();
  const [selected, setSelected] = useState<number[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mockMode = import.meta.env.VITE_API_URL === "http://localhost:3001";
  const path = `/masters/${master.id}/services`;

  async function changeServices(save: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const ids = await request<number[]>(path, save ? {
        method: "PATCH", body: JSON.stringify({ serviceIds: selected }),
      } : undefined);
      setSelected(ids);
      if (save) setMessage("Услуги сохранены.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось загрузить услуги.");
    } finally { setBusy(false); }
  }

  return (
    <article className="data-card">
      <div className="card-top">
        <h3>{master.name}</h3>
      </div>
      <p>{master.specialization}</p>
      <CardActions onEdit={onEdit} onDelete={onDelete} />
      {!mockMode && <MasterHours masterId={master.id} masterName={master.name} />}
      {!mockMode && (
        <div className="booking-actions">
          {selected === null ? (
            <button type="button" className="button button-outline" disabled={busy} onClick={() => void changeServices(false)}>Назначить услуги</button>
          ) : (
            <fieldset className="booking-slots" disabled={busy}>
              <legend>Услуги мастера</legend>
              {services.length === 0 && <p>Сначала добавь услуги в каталог.</p>}
              {services.map(service => (
                <label key={service.id} style={{ display: "block" }}>
                  <input type="checkbox" checked={selected.includes(service.id)} onChange={event => {
                    setMessage("");
                    setSelected(event.target.checked ? [...selected, service.id] : selected.filter(id => id !== service.id));
                  }} /> {service.name}
                </label>
              ))}
              <div className="booking-actions">
                <button type="button" className="button button-primary" onClick={() => void changeServices(true)}>Сохранить услуги</button>
                <button type="button" className="button button-outline" onClick={() => { setSelected(null); setMessage(""); }}>Закрыть</button>
              </div>
            </fieldset>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      )}
    </article>
  );
}
