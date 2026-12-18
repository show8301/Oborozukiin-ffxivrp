import { Feedback } from './feedback';
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { message } from "../../features/api";

export function ActionForm({ children, submit, label = "儲存", confirm, onBusy }: {
  onBusy?: (busy:boolean)=>void; children: ReactNode; submit: (data: FormData) => Promise<void>; label?: string; confirm?: string;
}) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  return <form className="staff-form" onSubmit={async (event) => {
    event.preventDefault();
    if (locked.current || confirm && !window.confirm(confirm)) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    locked.current = true; setBusy(true); onBusy?.(true); setError(""); setStatus("");
    try { await submit(data); setStatus("操作已完成。"); }
    catch (error) { setError(message(error)); }
    finally {
      form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => { input.value = ""; });
      locked.current = false; setBusy(false); onBusy?.(false);
    }
  }}>
    <fieldset disabled={busy}>{children}<button>{busy ? "處理中…" : label}</button></fieldset>
    {error && <Feedback kind="error">{error}</Feedback>}{status && <Feedback kind="success">{status}</Feedback>}
  </form>;
}
