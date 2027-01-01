import { Feedback } from '../../components/ui/feedback';
import { PASSWORD_HINT, PASSWORD_PATTERN } from "../../../shared/password-policy";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { api, jsonRequest, message } from "../api";

export type Session = { orderMode?: import("../../../shared/cutover").Mode; guestDesk?: boolean; payrollManager?: boolean; mustChangePassword: boolean; roles: string[]; staffId: string | null; username: string; expiresAt: number };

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
      navigate(result.mustChangePassword ? "/change-password" : current.roles.includes("ADMIN") ? "/admin/users" : current.roles.includes("POS_OPERATOR") && current.orderMode!=="LIVE" && current.orderMode!=="RECOVERY" && !(current.roles.includes("STAFF") && current.staffId) ? "/pos" : current.roles.includes("STAFF") ? "/staff-portal" : "/account", { replace: true });
    } catch (error) {
      setError(message(error));
    } finally {
      form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((input) => { input.value = ""; });
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="portal-shell portal-designed portal-dark portal-login"><header className="portal-header"><Link className="portal-brand" to="/">朧月館</Link><span className="portal-area">館內工作專區</span></header>
    <main className="login-main"><section className="login-panel"><p className="portal-eyebrow">歡迎回館</p><h1>登入</h1><p className="login-description">使用館內帳號登入，繼續您的館務工作。</p>
      {location.state?.expired === true && <Feedback kind="info">登入已失效，請重新登入。</Feedback>}
      {location.state?.changed === true && <Feedback kind="info">密碼已修改，請重新登入。</Feedback>}
      <form className="staff-form" onSubmit={login}>
        <label>帳號<input name="username" autoComplete="username" required maxLength={64} /></label>
        <label>密碼<input name="password" type="password" autoComplete="current-password" required maxLength={256} /></label>
        {error && <Feedback kind="error">{error}</Feedback>}
        <button className="portal-primary" disabled={busy}>登入</button>
      </form><Link className="login-home" to="/">返回公開網站 →</Link>
    </section></main></div>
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
    const form = event.currentTarget;
    const data = new FormData(event.currentTarget);
    if (data.get("newPassword") !== data.get("confirmPassword")) {
      setError("兩次輸入的新密碼不一致，請重新確認。");
      form.querySelector<HTMLInputElement>('input[name="confirmPassword"]')?.focus();
      return;
    }
    locked.current = true;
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
    <section className="password-page">
      <header className="password-heading"><p className="portal-eyebrow">帳號安全</p><h1>修改密碼</h1><p>更新登入密碼，保護您的館內帳號。</p></header>
      <div className="password-panel"><h2>設定新的登入密碼</h2><p className="password-hint">修改成功後會登出並返回登入頁，請使用新密碼重新登入。</p>
      <form className="staff-form" onSubmit={change}>
        <label>目前密碼<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
        <label>新密碼（{PASSWORD_HINT}）
          <input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={32} pattern={PASSWORD_PATTERN} required />
        </label>
        <label>確認密碼<input name="confirmPassword" type="password" autoComplete="new-password" maxLength={32} required /></label>
        {error && <Feedback kind="error">{error}</Feedback>}
        <button className="portal-primary" disabled={busy}>儲存並重新登入</button>
      </form></div>
    </section>
  );
}
