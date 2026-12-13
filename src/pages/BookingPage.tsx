import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Master, Service } from "../types";
import { request } from "../services/api";
import { MyAppointments } from "../components/MyAppointments";
import { dateKey, money } from "../utils/format";

type Account = { token: string; role: "admin" | "client" };
type Catalog = { masters: Master[]; services: Service[]; assignments: { masterId: number; serviceId: number }[] };

export default function BookingPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState(sessionStorage.getItem("beautycrm.role"));
  const [showVisits, setShowVisits] = useState(false);
  const [register, setRegister] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<{ service: string; master: string; date: string; time: string } | null>(null);
  const submitting = useRef(false);
  const [reload, setReload] = useState(0);
  const [serviceId, setServiceId] = useState("");
  const [masterId, setMasterId] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [revision, setRevision] = useState(0);
  const [availability, setAvailability] = useState<{key: string; times: string[]; error?: string}>();
  // Услугу связываем с мастером по ID из каталога, без сравнения названий.
  const allowedIds = new Set(catalog?.assignments.filter(link => link.serviceId === Number(serviceId)).map(link => link.masterId));
  const masters = catalog?.masters.filter(master => allowedIds.has(master.id)) ?? [];
  const params = new URLSearchParams({ serviceId, masterId, date }).toString();
  const slotKey = role === "client" && serviceId && masterId && date ? params + "&v=" + revision : "";
  const currentSlots = availability?.key === slotKey ? availability : undefined;

  useEffect(() => {
    if (!slotKey) return;
    let active = true;
    request<string[]>("/booking/slots?" + params).then(
      times => { if (active) setAvailability({ key: slotKey, times }); },
      reason => { if (active) setAvailability({ key: slotKey, times: [], error: reason.message }); },
    );
    return () => { active = false; };
  }, [params, slotKey]);

  function updateSelection(setValue: (value: string) => void, value: string) {
    setValue(value);
    setTime("");
    setError("");
  }

  useEffect(() => {
    if (role !== "client") return;
    let active = true;
    request<Catalog>("/booking/catalog").then(
      data => {
        if (!active) return;
        if (!Array.isArray(data?.masters) || !Array.isArray(data?.services) || !Array.isArray(data?.assignments)) {
          setError("Сервер запущен со старой версией каталога. Перезапусти NestJS и обнови каталог.");
          return;
        }
        setCatalog(data);
      },
      reason => { if (active) setError(reason.message); },
    );
    return () => { active = false; };
  }, [role, reload]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || receipt) return;
    submitting.current = true;
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setPending(true);
    setError("");
    try {
      if (role === "client") {
        await request("/booking/appointments", {
          method: "POST",
          body: JSON.stringify({ ...values, masterId: Number(values.masterId), serviceId: Number(values.serviceId) }),
        });
        const service = catalog?.services.find(item => item.id === Number(serviceId));
        const master = masters.find(item => item.id === Number(masterId));
        setReceipt({ service: service?.name ?? "", master: master?.name ?? "", date, time });
        setTime("");
        setRevision(value => value + 1);
      } else {
        const account = await request<Account>(register ? "/booking/register" : "/booking/login", {
          method: "POST", body: JSON.stringify(values),
        });
        sessionStorage.setItem("beautycrm.token", account.token);
        sessionStorage.setItem("beautycrm.role", account.role);
        setRole(account.role);
        if (account.role === "admin") navigate("/");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось выполнить запрос.");
      if (role === "client") {
        setTime("");
        setRevision(value => value + 1);
      }
    }
    finally { submitting.current = false; setPending(false); }
  }

  async function logout() {
    setPending(true);
    setError("");
    try {
      await request("/booking/logout", { method: "POST" });
      sessionStorage.removeItem("beautycrm.token");
      sessionStorage.removeItem("beautycrm.role");
      setRole(null);
      setShowVisits(false);
      setReceipt(null);
      setCatalog(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Не удалось выйти."); }
    finally { setPending(false); }
  }

  return (
    <main className="main-content">
      <section className="panel extra-section booking-panel">
        <p className="section-kicker">BEAUTYCRM</p>
        <h1>{showVisits ? "Мои записи" : receipt ? "Заявка на запись принята" : role === "client" ? "Запись в салон" : register ? "Регистрация клиента" : "Вход в BeautyCRM"}</h1>
        {showVisits ? <MyAppointments /> : receipt ? (
          <div className="booking-form">
            <div role="status">
              <p><strong>{receipt.date.split("-").reverse().join(".")} в {receipt.time}</strong></p>
              <p>{receipt.service} · {receipt.master}</p>
              <p>Администратор позвонит по указанному телефону, чтобы подтвердить запись.</p>
            </div>
            <button type="button" className="button button-outline" onClick={() => {
              setReceipt(null);
              setServiceId("");
              setMasterId("");
              setDate("");
              setTime("");
            }}>Новая запись</button>
          </div>
        ) : role === "admin" ? <Link to="/">Открыть панель администратора</Link> : (
          <form key={role ?? String(register)} className="booking-form" onSubmit={submit}>
            {role === "client" ? <>
              <label>Услуга
                <select name="serviceId" required value={serviceId} onChange={event => { updateSelection(setServiceId, event.target.value); setMasterId(""); }}>
                  <option value="" disabled>Выбери услугу</option>
                  {catalog?.services.map(s => <option key={s.id} value={s.id}>{s.name} · {money(s.price)} · {s.duration} мин</option>)}
                </select>
              </label>
              <label>Мастер
                <select name="masterId" required disabled={!masters.length} value={masterId} onChange={event => updateSelection(setMasterId, event.target.value)}>
                  <option value="" disabled>Выбери мастера</option>
                  {masters.map(m => <option key={m.id} value={m.id}>{m.name} · {m.specialization}</option>)}
                </select>
              </label>
              {serviceId && !masters.length && <p>Пока нет мастеров для этой услуги. Выбери другую услугу.</p>}
              <label>Дата
                <input name="date" type="date" min={dateKey(new Date())} required value={date} onChange={event => updateSelection(setDate, event.target.value)} />
              </label>
              <fieldset className="booking-slots">
                <legend>Свободное время</legend>
                {!slotKey ? <p>Выбери услугу, мастера и дату.</p> :
                  !currentSlots ? <p role="status">Проверяем расписание…</p> :
                  currentSlots.error ? <p role="alert">{currentSlots.error}</p> :
                  !currentSlots.times.length ? <p>На эту дату нет свободных окошек. Попробуй другую дату.</p> :
                  <div className="booking-slot-grid">
                    {currentSlots.times.map(slot => (
                      <label key={slot} className="booking-slot">
                        <input type="radio" name="time" value={slot} checked={slot === time} required onChange={() => setTime(slot)} />
                        <span>{slot}</span>
                      </label>
                    ))}
                  </div>}
              </fieldset>
              {catalog && (!catalog.services.length || !catalog.masters.length) && <p>Запись откроется, когда администратор добавит услуги и мастеров.</p>}
            </> : <>
              {register && <>
                <label>Имя<input name="firstName" autoComplete="given-name" minLength={2} maxLength={50} required /></label>
                <label>Фамилия<input name="lastName" autoComplete="family-name" minLength={2} maxLength={49} required /></label>
                <label>Телефон<input name="phone" type="tel" autoComplete="tel" minLength={7} maxLength={20} required /></label>
              </>}
              <label>Почта<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
              <label>Пароль<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} maxLength={128} required /></label>
            </>}
            <button type="submit" className="button button-primary" disabled={pending || (role === "client" && !currentSlots?.times.includes(time))}>
              {role === "client" ? "Записаться" : register ? "Зарегистрироваться" : "Войти"}
            </button>
          </form>
        )}
        {error && <p role="alert" className="form-message">{error}</p>}
        <div className="booking-actions">
          {role === "client" && <button type="button" className="button button-outline" disabled={pending} onClick={() => {
            setShowVisits(!showVisits);
            setReceipt(null);
            setError("");
          }}>{showVisits ? "К форме записи" : "Мои записи"}</button>}
          {role ? <button className="button button-outline" disabled={pending} onClick={() => void logout()}>Выйти</button> :
            <button className="button button-outline" disabled={pending} onClick={() => { setError(""); setRegister(!register); }}>{register ? "Уже есть аккаунт" : "Регистрация клиента"}</button>}
          {role === "client" && !catalog && error && <button className="button button-outline" onClick={() => { setError(""); setReload(reload + 1); }}>Загрузить каталог снова</button>}
        </div>
      </section>
    </main>
  );
}
