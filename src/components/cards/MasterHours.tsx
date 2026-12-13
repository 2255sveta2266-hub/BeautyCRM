import { useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { request } from "../../services/api";

type Hours = {
  weekday: number;
  opens: string | null;
  closes: string | null;
  breakStart: string | null;
  breakEnd: string | null;
};

const weekdays = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const timeFields = [
  ["opens", "Начало работы"],
  ["closes", "Конец работы"],
  ["breakStart", "Начало перерыва"],
  ["breakEnd", "Конец перерыва"],
] as const;

const defaultHours = (weekday: number): Hours => ({
  weekday, opens: "09:00", closes: "21:00", breakStart: null, breakEnd: null,
});

export function MasterHours({ masterId, masterName }: { masterId: number; masterName: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [hours, setHours] = useState<Hours[] | null>(null);
  const [draft, setDraft] = useState<Hours | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const path = `/masters/${masterId}/hours`;

  async function load() {
    setBusy(true);
    setHours(null);
    setDraft(null);
    setMessage("");
    setError("");
    dialog.current?.showModal();
    try {
      setHours(await request<Hours[]>(path));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось загрузить график.");
    } finally { setBusy(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    if (Boolean(draft.breakStart) !== Boolean(draft.breakEnd)) {
      setError("Укажи начало и конец перерыва или оставь оба поля пустыми.");
      return;
    }
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { weekday, ...fields } = draft;
      const updated = await request<Hours>(`${path}/${weekday}`, {
        method: "PATCH", body: JSON.stringify(fields),
      });
      setHours(previous => [...(previous ?? []).filter(day => day.weekday !== weekday), updated]);
      setDraft(null);
      setMessage(`${weekdays[weekday - 1]}: график сохранён.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось сохранить график.");
    } finally { setBusy(false); }
  }

  return (
    <div className="booking-actions">
      <button type="button" className="button button-outline" disabled={busy} onClick={() => void load()}>График работы</button>
      <dialog ref={dialog} className="modal master-hours-dialog" aria-labelledby={titleId}
        onCancel={event => { if (busy) event.preventDefault(); }}>
        <div className="modal-heading">
          <div>
            <h2 id={titleId}>График работы</h2>
            <p>{masterName}</p>
          </div>
          <button type="button" className="modal-close" aria-label="Закрыть график" disabled={busy}
            onClick={() => dialog.current?.close()}>×</button>
        </div>

        {busy && hours === null && <p role="status">Загружаем график…</p>}
        {hours !== null && (
          <table className="master-hours-week">
            <thead>
              <tr><th scope="col">День</th><th scope="col">Смена</th><th scope="col">Перерыв</th><th scope="col">Действие</th></tr>
            </thead>
            <tbody>
              {weekdays.map((weekday, index) => {
                const day = hours.find(item => item.weekday === index + 1) ?? defaultHours(index + 1);
                return (
                  <tr key={weekday}>
                    <th scope="row">{weekday}</th>
                    <td>{day.opens === null ? "Выходной" : `${day.opens}–${day.closes}`}</td>
                    <td>{day.breakStart && day.breakEnd ? `${day.breakStart}–${day.breakEnd}` : "—"}</td>
                    <td>
                      <button type="button" className="button button-outline"
                        aria-label={`Изменить график: ${weekday}`} disabled={busy}
                        aria-pressed={draft?.weekday === day.weekday}
                        onClick={() => { setDraft(day); setMessage(""); setError(""); }}>Изменить</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        {draft && (
          <form onSubmit={save} className="master-hours-edit">
            <fieldset disabled={busy}>
              <legend>{weekdays[draft.weekday - 1]}</legend>
              <label>
                <input type="checkbox" checked={draft.opens === null} onChange={event => {
                  setDraft(event.target.checked
                    ? { weekday: draft.weekday, opens: null, closes: null, breakStart: null, breakEnd: null }
                    : defaultHours(draft.weekday));
                }} /> Выходной
              </label>
              {draft.opens !== null && (
                <div className="master-hours-fields">
                  {timeFields.map(([field, label]) => (
                    <label className="form-field" key={field}>
                      {label}
                      <input type="time" required={field === "opens" || field === "closes"}
                        value={draft[field] ?? ""} onChange={event => {
                          const value = event.target.value;
                          setDraft(previous => previous && ({ ...previous, [field]: field === "opens" ? value : value || null }));
                        }} />
                    </label>
                  ))}
                </div>
              )}
              <div className="booking-actions">
                <button type="submit" className="button button-primary">Сохранить график</button>
                <button type="button" className="button button-outline" onClick={() => { setDraft(null); setError(""); }}>Отмена</button>
              </div>
            </fieldset>
          </form>
        )}
        {error && <p className="form-message" role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </dialog>
    </div>
  );
}
