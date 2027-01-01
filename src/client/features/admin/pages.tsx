import {useSession} from '../../layouts/protected';
import { useUnsavedChanges } from '../../components/ui/unsaved-changes';
import { CreateAccountForm } from './temporary-password';
import { Feedback } from '../../components/ui/feedback';
import { POSITION_NAMES } from '../../../shared/payroll';
import { ServiceFields,serviceForm } from '../staff/service-fields';
import { SortableList } from '../menu/sortable-list';
import { MenuDialog } from '../menu/menu-dialog';
import './staff-management.css';
import './management.css';
import { useCallback, useEffect, useState } from "react";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "../../../shared/password-policy";
import { ActionForm } from "../../components/ui/action-form";
import { api, jsonRequest, message } from "../api";
import type { Profile } from "../staff/public-pages";
import { rpNames } from "../staff/public-pages";
import { StaffImages } from "../staff/images";

type Account = { id: string; username: string; staffId: string | null; roles: string[]; active: boolean; mustChangePassword: boolean };
type ManagedProfile = Profile & { version:number; sortOrder: number; isPublic: boolean; employmentStatus: "ACTIVE" | "DEPARTED" };
const roles = { STAFF: "店員 STAFF", POS_OPERATOR: "舊 POS 操作 POS_OPERATOR（切換後失效）", ADMIN: "管理員 ADMIN" };
const positions = POSITION_NAMES;
const field = (data: FormData, name: string) => String(data.get(name) ?? "");
const tags = (data: FormData, name: string) => field(data, name).split(/[,、]/).map((v) => v.trim()).filter(Boolean);
function Password({ required = true }: { required?: boolean }) {
  return <label>暫時密碼（{PASSWORD_HINT}）<input type="password" name="password" autoComplete="new-password" required={required} minLength={8} maxLength={32} pattern={PASSWORD_PATTERN} /></label>;
}
function RoleFields({ selected = ["STAFF"] }: { selected?: string[] }) {
  const mode=useSession()?.orderMode;
  const retired=mode==='LIVE'||mode==='RECOVERY';
  return <fieldset><legend>系統角色（可複選）</legend>{Object.entries(roles).map(([code, name]) => retired&&code==="POS_OPERATOR"&&!selected.includes(code)?null:<label className="checkbox-field" key={code}>
    <input type="checkbox" name="roles" value={code} defaultChecked={selected.includes(code)} />{name}</label>)}</fieldset>;
}
function useAdminData() {
  const [accounts, setAccounts] = useState<Account[]>();
  const [staff, setStaff] = useState<ManagedProfile[]>();
  const [error, setError] = useState("");
  const load = useCallback(async (signal?: AbortSignal) => {
    const [users, profiles] = await Promise.all([
      api<Account[]>("/admin/users", { signal }), api<ManagedProfile[]>("/admin/staff", { signal }),
    ]);
    if (!signal?.aborted) { setAccounts(users); setStaff(profiles); setError(""); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal).catch((error: unknown) => { if (!controller.signal.aborted) setError(message(error)); });
    return () => controller.abort();
  }, [load]);
  return { accounts, staff, load, error };
}

export function AccountsPage() {
  const { accounts, staff, load, error } = useAdminData();
  const [selected, setSelected] = useState<string>();
  const [creating,setCreating]=useState(false),[busy,setBusy]=useState(false),[editDirty,setEditDirty]=useState(false),[passwordDirty,setPasswordDirty]=useState(false),[notice,setNotice]=useState('');
  const account = accounts?.find((row) => row.id === selected);
  return <div className="account-management">
    <header className="admin-page-heading"><div><p className="admin-eyebrow">館務管理 / 帳號</p><h1>帳號與權限管理</h1><p>管理登入權限與本人綁定，密碼重設請從各帳號編輯。</p></div><button className="portal-primary" disabled={!accounts||!staff||busy} onClick={()=>{setNotice('');setCreating(true);}}>新增帳號</button></header>
    {error && <Feedback kind="error">{error}</Feedback>}{notice&&<Feedback kind="success">{notice}</Feedback>}
    {!accounts && !error && <Feedback kind="loading" title="載入中…" />}
    {accounts && staff && <>
      <section className="admin-panel" aria-labelledby="account-list-title"><div className="admin-panel-heading"><h2 id="account-list-title">帳號列表 <span className="staff-count">{accounts.length} 個</span></h2><p>登入帳號・系統角色・本人綁定</p></div>
      {accounts.length === 0 && <Feedback kind="empty" title="目前沒有帳號">請從上方「新增帳號」建立登入資料。</Feedback>}
      <ul className="account-list">{accounts.map((row) => <li key={row.id}>
        <div className="account-identity"><h3>{row.username}</h3><p>本人：{staff.find((p) => p.id === row.staffId)?.nickname ?? "未綁定"}</p></div>
        <div className="account-roles">{row.roles.map(role=><span key={role}>{roles[role as keyof typeof roles]??role}</span>)}</div>
        <div className="account-state"><span className={'staff-badge '+(row.active?'is-public':'is-departed')}>{row.active ? "啟用" : "停用"}</span><span>{row.mustChangePassword ? "待改密碼" : "已改密碼"}</span></div>
        <button aria-label={'編輯 '+row.username} onClick={() => {setEditDirty(false);setPasswordDirty(false);setNotice('');setSelected(row.id);}}>編輯</button>
      </li>)}</ul></section>
      <aside className="admin-help"><h2>帳號安全與綁定</h2><p>暫時密碼請以私訊交付本人；首次及重設後須改密碼。已綁定帳號不可解除或換綁。</p></aside>
      {creating&&<MenuDialog title="新增帳號" busy={busy} close={()=>setCreating(false)} className="account-create-dialog">
        <p className="admin-form-hint">設定登入資料與系統角色；可在建立時首次綁定本人。</p>
        <CreateAccountForm onBusy={setBusy} onCreated={load}>
          <label>帳號<input name="username" autoComplete="off" required minLength={3} maxLength={64} pattern="[A-Za-z0-9_.\-]+" /></label>
          <RoleFields />
          <label>首次綁定本人<select name="staffId"><option value="">未綁定</option>{staff.filter((p) => p.employmentStatus === "ACTIVE" && !accounts.some((a) => a.staffId === p.id)).map((p) => <option key={p.id} value={p.id}>{p.characterName} · {p.nickname}</option>)}</select></label>
        </CreateAccountForm>
      </MenuDialog>}
      {account && <MenuDialog title={'編輯帳號：'+account.username} busy={busy} close={()=>setSelected(undefined)} hasUnsavedChanges={editDirty||passwordDirty} className="account-edit-dialog" initialFocus="input[name=roles]"><fieldset className="account-editor" disabled={busy} key={account.id}>
        <section onChangeCapture={()=>setEditDirty(true)} onInputCapture={()=>setEditDirty(true)}><h3>權限與本人資料</h3><p className="admin-form-hint">停用帳號會撤銷所有登入；已綁定的店員無法換綁。</p>
        <ActionForm onBusy={setBusy} confirm="確認更新帳號狀態與權限？停用將撤銷所有登入。" submit={async (data) => {
          await api("/admin/users/" + account.id, jsonRequest("PATCH", {
            roles: data.getAll("roles"), active: data.has("active"),
            ...(!account.staffId && field(data, "staffId") ? { staffId: field(data, "staffId") } : {}),
            ...(!account.active && data.has("active") ? { password: field(data, "password") } : {}),
          }));
          await load();setEditDirty(false);
        }}>
          <RoleFields selected={account.roles} />
          <label className="checkbox-field"><input type="checkbox" name="active" defaultChecked={account.active} />啟用帳號</label>
          {!account.active && <><p>重新啟用必須先確認店員已在職，並同時設定新的暫時密碼。</p><Password required={false} /></>}
          {account.staffId ? <p>已綁定：{staff.find((p) => p.id === account.staffId)?.characterName}</p> :
            <label>首次綁定本人<select name="staffId"><option value="">未綁定</option>{staff.filter((p) => p.employmentStatus === "ACTIVE" && !accounts.some((a) => a.staffId === p.id)).map((p) => <option key={p.id} value={p.id}>{p.characterName} · {p.nickname}</option>)}</select></label>}
        </ActionForm></section>
        <section className="account-password-section" onChangeCapture={()=>setPasswordDirty(true)} onInputCapture={()=>setPasswordDirty(true)}><h3>重設密碼</h3><p className="admin-form-hint">獨立送出，重設後會撤銷此帳號所有登入，並要求本人重新改密碼。</p>
        <ActionForm onBusy={setBusy} label="重設密碼" confirm="確認重設密碼並撤銷此帳號所有登入？" submit={async (data) => {
          await api("/admin/users/" + account.id + "/reset-password", jsonRequest("POST", { password: field(data, "password") })); await load();setPasswordDirty(false);
        }}><Password /></ActionForm></section>
      </fieldset></MenuDialog>}
    </>}
  </div>;
}

export function StaffManagementPage() {
  const { staff, load, error } = useAdminData();
  const [selected, setSelected] = useState<string>();
  const [busy,setBusy]=useState(false),[sortDirty,setSortDirty]=useState(false),[editDirty,setEditDirty]=useState(false),[imageDirty,setImageDirty]=useState(false);
  const [creating, setCreating] = useState(false);
  useUnsavedChanges(sortDirty, busy);
  const profile = staff?.find((row) => row.id === selected);
  return <div className="staff-management">
    <header className="admin-page-heading"><div><p className="admin-eyebrow">館務管理 / 店員</p><h1>店員管理</h1><p>整理館內名單，維護每位店員的公開介紹與服務。</p></div><button className="portal-primary" disabled={busy || sortDirty || !!selected || creating} onClick={()=>setCreating(true)}>新增店員</button></header>
    {error && <Feedback kind="error">{error}</Feedback>}{!staff && !error && <Feedback kind="loading" title="載入中…" />}
    <section className="staff-directory" aria-labelledby="staff-directory-title"><div className="staff-directory-heading"><div><h2 id="staff-directory-title">店員名單 {staff && <span className="staff-count">{staff.length} 位</span>}</h2><p>調整排列後，請儲存排序；編輯資料請點各列右側按鈕。</p></div><span className="staff-directory-label">職位・公開狀態・在職狀態</span></div>
    {staff && staff.length === 0 && <Feedback kind="empty" title="目前沒有店員資料">請從上方「新增店員」建立基本資料。</Feedback>}
    {staff&&<SortableList key={staff.map(p=>p.id+':'+p.version).join(',')} rows={staff.map(p=>({...p,name:p.nickname}))} label="店員排序" disabled={busy||!!selected||creating} onDirty={setSortDirty} onBusy={setBusy} save={async entries=>{await api('/admin/staff/order',jsonRequest('PATCH',{entries}));await load();setSortDirty(false);}}>{row=><div className="staff-list-content"><div className="staff-row-identity"><strong>{row.nickname}</strong><span>{row.characterName}</span></div><div className="staff-row-state"><span className="staff-position">{positions[row.position]}</span><span className={'staff-badge '+(row.isPublic?'is-public':'')}>{row.isPublic?'公開':'不公開'}</span><span className={'staff-badge '+(row.employmentStatus==='DEPARTED'?'is-departed':'')}>{row.employmentStatus==='ACTIVE'?'在職':'離職'}</span></div><button disabled={sortDirty||busy} aria-label={'編輯 '+row.nickname} onClick={()=>{setEditDirty(false);setImageDirty(false);setSelected(row.id);}}>編輯</button></div>}</SortableList>}
    </section>
    <aside className="staff-employment-note"><h2>離職與復職</h2><p>離職會立即停用關聯帳號及撤銷所有登入。復職先恢復在職，再至帳號管理沿用原帳號、設定暫時密碼並重新啟用。</p></aside>
    {creating && <MenuDialog title="新增店員" busy={busy} close={()=>setCreating(false)} className="staff-create-dialog"><section><p className="staff-form-hint">先建立基本資料，再補上介紹、可提供服務與圖片。</p><ActionForm onBusy={setBusy} label="建立店員" submit={async (data) => {
      const made = await api<ManagedProfile>("/admin/staff", jsonRequest("POST", { characterName: field(data, "characterName"), nickname: field(data, "nickname"), position: field(data, "position") }));
      await load(); setEditDirty(false); setImageDirty(false); setCreating(false); setSelected(made.id);
    }}><IdentityFields /></ActionForm></section></MenuDialog>}
    {profile && <MenuDialog title={'編輯店員：'+profile.nickname} busy={busy} close={()=>setSelected(undefined)} hasUnsavedChanges={editDirty||imageDirty} className="staff-edit-dialog"><section className="portal-card" key={profile.id}><div onChangeCapture={()=>setEditDirty(true)} onInputCapture={()=>setEditDirty(true)}>
      <ActionForm onBusy={setBusy} confirm="確認儲存店員資料？離職會立即停用帳號、撤銷登入及公開存取。" submit={async (data) => {
        await api("/admin/staff/" + profile.id, jsonRequest("PATCH", {
          characterName: field(data, "characterName"), nickname: field(data, "nickname"), position: field(data, "position"),
          sortOrder: Number(field(data, "sortOrder")), isPublic: data.has("isPublic"), employmentStatus: field(data, "employmentStatus"),
          version:profile.version, ...serviceForm(data), introduction: field(data, "introduction"), keywords: tags(data, "keywords"), rpLevels: data.getAll("rpLevels"),
        })); await load(); setEditDirty(false);
      }}>
        <div className="staff-editor-overview">
          <fieldset className="staff-editor-section"><legend>基本資料</legend><p className="staff-form-hint">角色名稱用於識別，店內暱稱用於公開介紹。</p><div className="staff-field-grid"><IdentityFields profile={profile} />
            <input type="hidden" name="sortOrder" value={profile.sortOrder} /></div>
          </fieldset>
          <fieldset className="staff-editor-section staff-visibility"><legend>公開與在職狀態</legend>
            <label className="checkbox-field"><input type="checkbox" name="isPublic" defaultChecked={profile.isPublic} />公開資料</label>
            <label>在職狀態<select name="employmentStatus" defaultValue={profile.employmentStatus}><option value="ACTIVE">在職</option><option value="DEPARTED">離職</option></select></label>
            <p className="staff-form-hint">離職會停用關聯帳號、撤銷登入及公開存取。</p>
          </fieldset>
        </div>
        <fieldset className="staff-editor-section"><legend>個人介紹</legend><label>個人介紹<textarea name="introduction" rows={5} maxLength={4000} defaultValue={profile.introduction} /></label>
          <label>個性關鍵詞（頓號分隔）<input name="keywords" defaultValue={profile.keywords.join("、")} /></label>
        </fieldset>
        <section className="staff-service-section" aria-label="服務設定"><div className="staff-section-intro"><h3>服務設定</h3><p>共用服務勾選可提供項目；個人服務另填名稱、單價與單位。</p></div>
          <fieldset className="staff-editor-section staff-rp-fields"><legend>RP 程度</legend><div className="staff-choice-grid">{Object.entries(rpNames).map(([code, name]) => <label className="checkbox-field" key={code}><input type="checkbox" name="rpLevels" value={code} defaultChecked={profile.rpLevels.some((v) => v === code)} />{name}</label>)}</div></fieldset>
          <ServiceFields offerings={profile.offerings} services={profile.personalServices} onDirty={()=>setEditDirty(true)}/>
        </section>
        <p className="staff-save-note">以上資料與服務一起儲存；圖片請在下方另行儲存。</p>
      </ActionForm></div>
      {profile.employmentStatus === "ACTIVE" && <div className="staff-image-section"><StaffImages onDirty={setImageDirty} onBusy={setBusy} profile={profile} base={"/admin/staff/" + profile.id} reload={load} /></div>}
    </section></MenuDialog>}
  </div>;
}
function IdentityFields({ profile }: { profile?: ManagedProfile }) {
  return <><label>角色名稱<input name="characterName" required maxLength={100} defaultValue={profile?.characterName} /></label>
    <label>店內暱稱<input name="nickname" required maxLength={100} defaultValue={profile?.nickname} /></label>
    <label>職位<select aria-label="職位" name="position" defaultValue={profile?.position ?? "SERVER"}>{Object.entries(positions).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label></>;
}
