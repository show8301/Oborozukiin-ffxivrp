import { useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router";
import { api, jsonRequest, message } from "../api";

export type Session = { mustChangePassword: boolean; roles: string[]; staffId: string | null };

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await api<Session>("/auth/login", jsonRequest("POST", {
        username: data.get("username"), password: data.get("password"),
      }));
      navigate(result.mustChangePassword ? "/change-password" : "/staff-portal", { replace: true });
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>登入</h1>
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

  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      setBusy(false);
    }
  }

  return (
    <section>
      <h1>修改密碼</h1>
      <form className="staff-form" onSubmit={change}>
        <label>目前密碼<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label>新密碼（至少 15 個字元）
          <input name="newPassword" type="password" autoComplete="new-password" minLength={15} maxLength={256} required />
        </label>
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>儲存並重新登入</button>
      </form>
    </section>
  );
}
