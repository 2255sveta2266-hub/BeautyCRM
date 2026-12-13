import { useEffect, useState } from "react";
import { useCRM } from "../context/CRMContext";
import { request } from "../services/api";
import type { Client } from "../types";

export function ClientProfileMerge({ client }: { client: Client }) {
  const crm = useCRM();
  const [candidateIds, setCandidateIds] = useState<number[]>([]);
  const [duplicateId, setDuplicateId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const email = client.email?.trim().toLowerCase();
  const matches = crm.clients.filter(row => candidateIds.includes(row.id));
  const hasSameEmail = crm.clients.some(row => row.id !== client.id && email && row.email?.trim().toLowerCase() === email);
  const mockMode = import.meta.env.VITE_API_URL === "http://localhost:3001";
  useEffect(() => {
    if (mockMode || !hasSameEmail) return;
    let active = true;
    request<number[]>(`/clients/${client.id}/merge-candidates`).then(
      ids => { if (active) setCandidateIds(ids); },
      reason => { if (active) setMessage(reason instanceof Error ? reason.message : "Не удалось найти дубли."); },
    );
    return () => { active = false; };
  }, [client.id, hasSameEmail, mockMode]);

  async function merge() {
    const duplicate = matches.find(row => row.id === Number(duplicateId));
    if (!duplicate || !window.confirm(`Ты проверила, что «${duplicate.name}» и «${client.name}» — один человек? Записи будут перенесены в открытую карточку и станут видны в кабинете клиента.`)) return;
    setBusy(true);
    setMessage("");
    try {
      await request(`/clients/${client.id}/merge/${duplicate.id}`, { method: "POST" });
      setDuplicateId("");
      setMessage("Карточки объединены. Записи перенесены.");
      await crm.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Не удалось объединить карточки.");
    } finally { setBusy(false); }
  }

  if ((!matches.length && !message) || mockMode) return null;
  return (
    <section className="booking-actions" aria-label="Объединение карточек">
      {matches.length > 0 && <>
        <label>Карточка с той же почтой{" "}
          <select value={duplicateId} onChange={event => setDuplicateId(event.target.value)} disabled={busy}>
            <option value="">Выбери дубль</option>
            {matches.map(row => <option key={row.id} value={row.id}>{row.name} · {row.phone} · №{row.id}</option>)}
          </select>
        </label>
        <button type="button" className="button button-outline" disabled={busy || !duplicateId} onClick={() => void merge()}>
          Объединить
        </button>
        <p>Открой карточку с аккаунтом и проверь личность клиента перед переносом записей.</p>
      </>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
