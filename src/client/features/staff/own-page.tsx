import { useUnsavedChanges } from '../../components/ui/unsaved-changes';
import { Feedback } from '../../components/ui/feedback';
import { ServiceFields,serviceForm } from './service-fields';
import { useEffect, useRef, useState } from "react";
import { StaffImages } from "./images";
import type { FormEvent } from "react";
import { useNavigate } from "react-router";
import { api, jsonRequest, message, RequestError } from "../api";
import { rpNames } from "./public-pages";
import type { Profile } from "./public-pages";

export function OwnStaffPage() {
  const navigate = useNavigate();
  const locked = useRef(false);
  const [profile, setProfile] = useState<Profile>();
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false), [imageDirty, setImageDirty] = useState(false), [imageBusy, setImageBusy] = useState(false);
  const [formRevision, setFormRevision] = useState(0);
  useUnsavedChanges(dirty || imageDirty, busy || imageBusy);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const result = await api<Profile>("/staff-portal/profile", { signal: controller.signal });
        if (!controller.signal.aborted) setProfile(result);
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof RequestError && error.status === 401) navigate("/login", { replace: true });
        else setProblem(message(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [navigate]);

  async function perform(work: () => Promise<void>, done: string) {
    if (locked.current) return;
    locked.current = true;
    setProblem("");
    setStatus("");
    setBusy(true);
    try {
      await work();
      setStatus(done);
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) navigate("/login", { replace: true });
      else if (error instanceof RequestError && error.code === "PASSWORD_CHANGE_REQUIRED") {
        navigate("/change-password", { replace: true });
      } else setProblem(message(error));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const tags = (name: string) => String(values.get(name) ?? "").split(/[,、]/).map((tag) => tag.trim()).filter(Boolean);
    void perform(async () => { setProfile(await api<Profile>("/staff-portal/profile", jsonRequest("PATCH", {
      introduction: values.get("introduction"), keywords: tags("keywords"), version:profile?.version, ...serviceForm(values),
      rpLevels: values.getAll("rpLevels"),
    }))); setDirty(false); setFormRevision(value => value + 1); }, "個人資料已更新。");
  }

  return (
    <div className="own-profile-page">
      <header className="staff-page-heading"><p className="portal-eyebrow">本人專區 / 個人資料</p><h1>店員專區</h1><p>維護您的公開介紹、服務與相簿。</p></header>
      {problem && <Feedback kind="error">{problem}</Feedback>}
      {status && <Feedback kind="success">{status}</Feedback>}
      {!profile && !problem && <Feedback kind="loading" title="載入中…" />}
      {profile && (
        <>
          <section className="own-profile-panel"><h2>{profile.characterName} · {profile.nickname}</h2><p className="own-form-hint">個人資料與服務一起儲存；圖片請在下方另行儲存。</p>
          {dirty && <p role="status">個人資料與服務尚未儲存。</p>}
          <form className="staff-form" onSubmit={edit} key={formRevision} onChangeCapture={() => setDirty(true)}><fieldset disabled={busy}>
            <section className="own-introduction"><h3>介紹與關鍵詞</h3><label>個人介紹<textarea name="introduction" rows={6} maxLength={4000} defaultValue={profile.introduction} /></label>
            <label>個性關鍵詞<input name="keywords" defaultValue={profile.keywords.join("、")} aria-describedby="tag-instructions" /></label>
            <small id="tag-instructions">以頓號分隔標籤。</small></section>
            <ServiceFields offerings={profile.offerings} services={profile.personalServices} onDirty={() => setDirty(true)}/>
            <fieldset>
              <legend>RP 程度</legend>
              {Object.entries(rpNames).map(([level, name]) => (
                <label key={level}><input name="rpLevels" type="checkbox" value={level} defaultChecked={profile.rpLevels.some((selected) => selected === level)} />{name}</label>
              ))}
            </fieldset>
            <button className="portal-primary" disabled={busy}>儲存個人資料</button></fieldset>
          </form></section>
          <section className="own-profile-panel own-image-panel"><StaffImages onDirty={setImageDirty} onBusy={setImageBusy} profile={profile} base="/staff-portal" reload={async () => setProfile(await api<Profile>("/staff-portal/profile"))} /></section>
        </>
      )}
    </div>
  );
}
