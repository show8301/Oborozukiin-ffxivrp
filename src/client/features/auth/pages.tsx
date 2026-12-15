import { PASSWORD_HINT, PASSWORD_PATTERN } from "../../../shared/password-policy";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { api, jsonRequest, message } from "../api";

export type Session = { mustChangePassword: boolean; roles: string[]; staffId: string | null; username: string; expiresAt: number };

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await api<Session>("/auth/login", jsonRequest("POST", {
        username: data.get("username"), password: data.get("password"),
      }));
      const current = await api<Session>("/auth/me");
      navigate(result.mustChangePassword ? "/change-password" : current.roles.includes("ADMIN") ? "/admin/users" : current.roles.includes("POS_OPERATOR") && !(current.roles.includes("STAFF") && current.staffId) ? "/pos" : "/staff-portal", { replace: true });
    } catch (error) {
      setError(message(error));
    } finally {
      form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => { input.value = ""; });
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="portal-shell">
      <h1>登入</h1>
      {location.state?.expired === true && <p role="status">登入已失效，請重新登入。</p>}
      {location.state?.changed === true && <p role="status">密碼已修改，請重新登入。</p>}
      <form className="staff-form" onSubmit={login}>
        <label>帳號<input name="username" autoComplete="username" required maxLength={64} /></label>
        <label>密碼<input name="password" type="password" autoComplete="current-password" required maxLength={256} /></label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>登入</button>
      </form>
    </section>
  );
}

export function ChangePasswordPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/auth/change-password", jsonRequest("POST", {
        currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword"),
      }));
      navigate("/login", { replace: true, state: { changed: true } });
    } catch (error) {
      setError(message(error));
    } finally {
      form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => { input.value = ""; });
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="portal-shell">
      <h1>修改密碼</h1>
      <form className="staff-form" onSubmit={change}>
        <label>目前密碼<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label>新密碼（{PASSWORD_HINT}）
          <input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={32} pattern={PASSWORD_PATTERN} required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>儲存並重新登入</button>
      </form>
    </section>
  );
}
