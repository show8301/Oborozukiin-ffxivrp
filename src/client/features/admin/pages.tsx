import { ServiceFields,serviceForm } from '../staff/service-fields';
import { SortableList } from '../menu/sortable-list';
import { MenuDialog } from '../menu/menu-dialog';
import './staff-management.css';
import { useCallback, useEffect, useState } from "react";
import { PASSWORD_HINT, PASSWORD_PATTERN } from "../../../shared/password-policy";
import { ActionForm } from "../../components/ui/action-form";
import { api, jsonRequest, message } from "../api";
import type { Profile } from "../staff/public-pages";
import { rpNames } from "../staff/public-pages";
import { StaffImages } from "../staff/images";

type Account = { id: string; username: string; staffId: string | null; roles: string[]; active: boolean; mustChangePassword: boolean };
type ManagedProfile = Profile & { version:number; sortOrder: number; isPublic: boolean; employmentStatus: "ACTIVE" | "DEPARTED" };
const roles = { STAFF: "店員 STAFF", POS_OPERATOR: "POS 操作 POS_OPERATOR", ADMIN: "管理員 ADMIN" };
const positions = { MANAGER: "經理", FRONT_DESK: "櫃檯", SERVER: "服務生", APPOINTMENT: "指名人員", PART_TIME: "兼職" };
const field = (data: FormData, name: string) => String(data.get(name) ?? "");
const tags = (data: FormData, name: string) => field(data, name).split(/[,、]/).map((v) => v.trim()).filter(Boolean);
function Password({ required = true }: { required?: boolean }) {
  return <label>暫時密碼（{PASSWORD_HINT}）<input type="password" name="password" autoComplete="new-password" required={required} minLength={8} maxLength={32} pattern={PASSWORD_PATTERN} /></label>;
}
function RoleFields({ selected = ["STAFF"] }: { selected?: string[] }) {
  return <fieldset><legend>系統角色（可複選）</legend>{Object.entries(roles).map(([code, name]) => <label className="checkbox-field" key={code}>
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
  const account = accounts?.find((row) => row.id === selected);
  return <>
    <h1>帳號與權限管理</h1>
    <p>暫時密碼請以私訊交付本人；首次及重設後須改密碼。已綁定帳號不可解除或換綁。</p>
    {error && <p role="alert">{error}</p>}
    {!accounts && !error && <p role="status">載入中…</p>}
    {accounts && staff && <>
      <section className="portal-card"><h2>建立帳號</h2>
        <ActionForm label="建立帳號" submit={async (data) => {
          await api("/admin/users", jsonRequest("POST", { username: field(data, "username"), password: field(data, "password"),
            roles: data.getAll("roles"), staffId: field(data, "staffId") || null }));
          await load();
        }}>
          <label>帳號<input name="username" autoComplete="off" required minLength={3} maxLength={64} pattern="[A-Za-z0-9_.\-]+" /></label>
          <Password /><RoleFields />
          <label>首次綁定本人<select name="staffId"><option value="">未綁定</option>{staff.filter((p) => p.employmentStatus === "ACTIVE" && !accounts.some((a) => a.staffId === p.id)).map((p) => <option key={p.id} value={p.id}>{p.characterName} · {p.nickname}</option>)}</select></label>
        </ActionForm>
      </section>
      <h2>帳號列表</h2>
      {accounts.length === 0 && <p>目前沒有帳號。</p>}
      <ul className="portal-list">{accounts.map((row) => <li className="portal-card" key={row.id}>
        <h3>{row.username}</h3><p>{row.active ? "啟用" : "停用"} · {row.mustChangePassword ? "待改密碼" : "已改密碼"}</p>
        <p>{row.roles.join("、")}</p><p>本人：{staff.find((p) => p.id === row.staffId)?.nickname ?? "未綁定"}</p>
        <button onClick={() => setSelected(row.id)} aria-pressed={selected === row.id}>管理 {row.username}</button>
      </li>)}</ul>
      {account && <section className="portal-card" key={account.id}>
        <h2>管理帳號：{account.username}</h2>
        <ActionForm confirm="確認更新帳號狀態與權限？停用將撤銷所有登入。" submit={async (data) => {
          await api("/admin/users/" + account.id, jsonRequest("PATCH", {
            roles: data.getAll("roles"), active: data.has("active"),
            ...(!account.staffId && field(data, "staffId") ? { staffId: field(data, "staffId") } : {}),
            ...(!account.active && data.has("active") ? { password: field(data, "password") } : {}),
          }));
          await load();
        }}>
          <RoleFields selected={account.roles} />
          <label className="checkbox-field"><input type="checkbox" name="active" defaultChecked={account.active} />啟用帳號</label>
          {!account.active && <><p>重新啟用必須先確認店員已在職，並同時設定新的暫時密碼。</p><Password required={false} /></>}
          {account.staffId ? <p>已綁定：{staff.find((p) => p.id === account.staffId)?.characterName}</p> :
            <label>首次綁定本人<select name="staffId"><option value="">未綁定</option>{staff.filter((p) => p.employmentStatus === "ACTIVE" && !accounts.some((a) => a.staffId === p.id)).map((p) => <option key={p.id} value={p.id}>{p.characterName} · {p.nickname}</option>)}</select></label>}
        </ActionForm>
        <h3>重設密碼</h3>
        <ActionForm label="重設密碼" confirm="確認重設密碼並撤銷此帳號所有登入？" submit={async (data) => {
          await api("/admin/users/" + account.id + "/reset-password", jsonRequest("POST", { password: field(data, "password") })); await load();
        }}><Password /></ActionForm>
      </section>}
    </>}
  </>;
}

export function StaffManagementPage() {
  const { staff, load, error } = useAdminData();
  const [selected, setSelected] = useState<string>();
  const [busy,setBusy]=useState(false),[sortDirty,setSortDirty]=useState(false),[editDirty,setEditDirty]=useState(false),[imageDirty,setImageDirty]=useState(false);
  const profile = staff?.find((row) => row.id === selected);
  return <>
    <h1>店員管理</h1>
    <p>離職會立即停用關聯帳號及撤銷所有登入。復職先恢復在職，再至帳號管理沿用原帳號、設定暫時密碼並重新啟用。</p>
    {error && <p role="alert">{error}</p>}{!staff && !error && <p role="status">載入中…</p>}
    <section className="portal-card"><h2>新增店員</h2><ActionForm label="建立店員" submit={async (data) => {
      const made = await api<ManagedProfile>("/admin/staff", jsonRequest("POST", { characterName: field(data, "characterName"), nickname: field(data, "nickname"), position: field(data, "position") }));
      await load(); setEditDirty(false); setImageDirty(false); setSelected(made.id);
    }}><IdentityFields /></ActionForm></section>
    {staff && staff.length === 0 && <p>目前沒有店員資料，請先新增。</p>}
    {staff&&<SortableList key={staff.map(p=>p.id+':'+p.version).join(',')} rows={staff.map(p=>({...p,name:p.nickname}))} label="店員排序" disabled={busy||!!selected} onDirty={setSortDirty} onBusy={setBusy} save={async entries=>{await api('/admin/staff/order',jsonRequest('PATCH',{entries}));await load();setSortDirty(false);}}>{row=><div className="staff-list-content"><div><strong>{row.characterName} · {row.nickname}</strong><p>{positions[row.position]} · {row.employmentStatus==='ACTIVE'?'在職':'離職'} · {row.isPublic?'公開':'不公開'}</p></div><button disabled={sortDirty||busy} onClick={()=>{setEditDirty(false);setImageDirty(false);setSelected(row.id);}}>編輯 {row.nickname}</button></div>}</SortableList>}
    {profile && <MenuDialog title={'編輯店員：'+profile.nickname} busy={busy} close={()=>setSelected(undefined)} hasUnsavedChanges={editDirty||imageDirty} className="staff-edit-dialog"><section className="portal-card" key={profile.id}><div onChangeCapture={()=>setEditDirty(true)} onInputCapture={()=>setEditDirty(true)}>
      <ActionForm onBusy={setBusy} confirm="確認儲存店員資料？離職會立即停用帳號、撤銷登入及公開存取。" submit={async (data) => {
        await api("/admin/staff/" + profile.id, jsonRequest("PATCH", {
          characterName: field(data, "characterName"), nickname: field(data, "nickname"), position: field(data, "position"),
          sortOrder: Number(field(data, "sortOrder")), isPublic: data.has("isPublic"), employmentStatus: field(data, "employmentStatus"),
          version:profile.version, ...serviceForm(data), introduction: field(data, "introduction"), keywords: tags(data, "keywords"), rpLevels: data.getAll("rpLevels"),
        })); await load(); setEditDirty(false);
      }}>
        <IdentityFields profile={profile} />
        <label>排序<input type="number" name="sortOrder" required min={0} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={profile.sortOrder} /></label>
        <label className="checkbox-field"><input type="checkbox" name="isPublic" defaultChecked={profile.isPublic} />公開資料</label>
        <label>在職狀態<select name="employmentStatus" defaultValue={profile.employmentStatus}><option value="ACTIVE">在職</option><option value="DEPARTED">離職</option></select></label>
        <label>個人介紹<textarea name="introduction" rows={5} maxLength={4000} defaultValue={profile.introduction} /></label>
        <label>個性關鍵詞（頓號分隔）<input name="keywords" defaultValue={profile.keywords.join("、")} /></label>
        <ServiceFields offerings={profile.offerings} services={profile.personalServices} onDirty={()=>setEditDirty(true)}/>
        <fieldset><legend>RP 程度</legend>{Object.entries(rpNames).map(([code, name]) => <label className="checkbox-field" key={code}><input type="checkbox" name="rpLevels" value={code} defaultChecked={profile.rpLevels.some((v) => v === code)} />{name}</label>)}</fieldset>
      </ActionForm></div>
      {profile.employmentStatus === "ACTIVE" && <StaffImages onDirty={setImageDirty} onBusy={setBusy} profile={profile} base={"/admin/staff/" + profile.id} reload={load} />}
    </section></MenuDialog>}
  </>;
}
function IdentityFields({ profile }: { profile?: ManagedProfile }) {
  return <><label>角色名稱<input name="characterName" required maxLength={100} defaultValue={profile?.characterName} /></label>
    <label>店內暱稱<input name="nickname" required maxLength={100} defaultValue={profile?.nickname} /></label>
    <label>職位<select name="position" defaultValue={profile?.position ?? "SERVER"}>{Object.entries(positions).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label></>;
}
