import { confirmUnsavedNavigation } from '../components/ui/unsaved-changes';
import { Feedback } from '../components/ui/feedback';
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { api, message, RequestError } from "../features/api";
import type { Session } from "../features/auth/pages";
import "./protected.css";

const SessionContext = createContext<Session | null>(null);
export function useSession() { return useContext(SessionContext); }
const navigation = [
  ["店員管理", "/admin/staff"], ["帳號與權限管理", "/admin/users"],
  ["菜單管理", "/admin/menu"], ["消費紀錄管理", "/admin/orders"], ["營業規劃管理", "/admin/schedules"],
] as const;

export function ProtectedLayout({ area }: { area: "desk" | "admin" | "staff" | "password" | "pos" | "payroll" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [problem, setProblem] = useState("");
  const [revision, setRevision] = useState(0);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const content = useRef<HTMLElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const current = await api<Session>("/auth/me", { signal: controller.signal });
        if (controller.signal.aborted) return;
        setSession(current);
        setProblem("");
        if (current.mustChangePassword && area !== "password") navigate("/change-password", { replace: true });
      } catch (error) {
        if (controller.signal.aborted) return;
        setSession(null);
        if (error instanceof RequestError && error.status === 401) navigate("/login", { replace: true, state: { expired: true } });
        else setProblem(message(error));
      }
    };
    void load();
    return () => controller.abort();
  }, [location.pathname, navigate, revision, area]);
  useEffect(() => {
    const invalidated = () => { setSession(null); setRevision((value) => value + 1); };
    window.addEventListener("session-invalidated", invalidated);
    return () => window.removeEventListener("session-invalidated", invalidated);
  }, []);
  useEffect(() => {
    if (!session) return;
    const timer = window.setTimeout(() => {
      setSession(null);
      navigate("/login", { replace: true, state: { expired: true } });
    }, Math.max(0, session.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [session, navigate]);
  const live=session?.orderMode==="LIVE"||session?.orderMode==="RECOVERY";
  const admin=session?.roles.includes("ADMIN") && !session.mustChangePassword;
  const staff=session?.roles.includes("STAFF") && session.staffId && !session.mustChangePassword;
  const desk=session?.guestDesk && !session.mustChangePassword;
  const onsite=live && (desk || staff || admin);
  const permitted = session && (area === "password" || !session.mustChangePassword &&
    (area === "desk" ? !!session.guestDesk : area === "payroll" ? session.roles.includes("STAFF") && !!session.staffId : area === "admin" ? session.roles.includes("ADMIN") : area === "pos" ? !live && session.roles.some(r=>r==="ADMIN"||r==="POS_OPERATOR") : session.roles.includes("STAFF") && !!session.staffId));
  async function logout() {
    if (busy || !confirmUnsavedNavigation()) return;
    setBusy(true);
    try { await api("/auth/logout", { method: "POST" }); setSession(null); navigate("/login", { replace: true }); }
    catch (error) { setProblem(message(error)); }
    finally { setBusy(false); }
  }
  function selectPage() { setOpen(false); requestAnimationFrame(() => content.current?.focus()); }
  return <div className={"portal-shell portal-designed portal-dark portal-"+area}>
    <a className="portal-skip" href="#portal-main">跳至主要內容</a>
    <header className="portal-header"><Link className="portal-brand" to="/">朧月館</Link><span className="portal-area">{area === "desk" ? "櫃檯入場" : area === "admin" ? "管理後台" : area === "staff" ? "本人專區" : area === "pos" ? "POS 點餐結帳" : area === "payroll" ? "薪資管理" : "帳號安全"}</span>
      {session && <><span className="portal-username">{session.username}</span><button disabled={busy} onClick={() => void logout()}>登出</button></>}
    </header>
    {problem && <Feedback kind="error">{problem} <button onClick={() => setRevision((v) => v + 1)}>重試</button></Feedback>}
    {!session && !problem && <Feedback kind="loading" title="驗證登入狀態中…" />}
    {session && !permitted && !session.mustChangePassword && <main><h1>沒有操作權限</h1><p>此區域需要對應角色與本人綁定。</p><Link to="/">返回公開網站</Link></main>}
    {permitted && <SessionContext.Provider value={session}>
      <div className="portal-grid">
        <aside className="portal-sidebar">
          <button ref={menu} className="portal-menu-toggle" aria-expanded={open} aria-controls="portal-navigation" onClick={() => setOpen(!open)}>功能選單{open ? " · 收合" : " · 展開"}</button>
          <nav id="portal-navigation" className={open ? "portal-nav is-open" : "portal-nav"} aria-label="館務與帳號導覽"
            onKeyDown={(event) => { if (event.key === "Escape") { setOpen(false); menu.current?.focus(); } }}>
            {onsite && <p className="portal-nav-caption">營業現場</p>}
            {live && desk && <NavLink to="/desk" onClick={selectPage}>櫃檯入場</NavLink>}
            {live && staff && <NavLink to="/staff-portal/duty" onClick={selectPage}>當班看板</NavLink>}
            {live && admin && <NavLink to="/admin/duty" onClick={selectPage}>場次訂單與作廢審核</NavLink>}
            {admin && <><p className={onsite?"portal-nav-divider":"portal-nav-caption"}>館務管理</p>{navigation.map(([name, path]) => path
              ? <NavLink key={name} to={path} onClick={selectPage}>{name}</NavLink>
              : <button key={name} disabled>{name} <small>開發中</small></button>)}</>}
            {session.orderMode && admin && <NavLink to="/admin/cutover" onClick={selectPage}>點餐入口切換</NavLink>}
            <p className={onsite || admin ? "portal-nav-divider" : "portal-nav-caption"}>工作與帳號</p>
            {!session.mustChangePassword && session.roles.includes("STAFF") && session.staffId && <><NavLink to="/staff-portal" end onClick={selectPage}>本人資料維護</NavLink><NavLink to="/staff-portal/schedules" onClick={selectPage}>營業日期與出勤回覆</NavLink></>}
            {!live && !session.mustChangePassword && session.roles.some(r=>r==="ADMIN"||r==="POS_OPERATOR") && <NavLink to="/pos" onClick={selectPage}>POS 點餐結帳</NavLink>}
            {!session.mustChangePassword && session.roles.includes("STAFF") && session.staffId && <NavLink to="/payroll" onClick={selectPage}>{session.payrollManager?"薪資與出席管理":"本人薪資查詢"}</NavLink>}
            <NavLink to="/change-password" onClick={selectPage}>修改密碼</NavLink>
            <Link to="/" onClick={selectPage}>公開網站</Link>
          </nav>
        </aside>
        <main id="portal-main" ref={content} tabIndex={-1}><Outlet /></main>
      </div>
    </SessionContext.Provider>}
  </div>;
}
