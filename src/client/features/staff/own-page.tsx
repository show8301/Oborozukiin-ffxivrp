import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { AVATAR_EDGE, GALLERY_EDGE, IMAGE_TYPES } from "../../../shared/image-policy";
import { api, jsonRequest, message, RequestError } from "../api";
import type { Session } from "../auth/pages";
import { prepareImage } from "./prepare-image";
import { imageUrl, rpNames } from "./public-pages";
import type { Profile } from "./public-pages";

export function OwnStaffPage() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<Profile>();
  const [signedIn, setSignedIn] = useState(false);
  const [problem, setProblem] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const session = await api<Session>("/auth/me", { signal: controller.signal });
        if (controller.signal.aborted) return;
        setSignedIn(true);
        if (session.mustChangePassword) {
          navigate("/change-password", { replace: true });
          return;
        }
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
      setBusy(false);
    }
  }

  function edit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const tags = (name: string) => String(values.get(name) ?? "").split(/[,、]/).map((tag) => tag.trim()).filter(Boolean);
    void perform(async () => setProfile(await api<Profile>("/staff-portal/profile", jsonRequest("PATCH", {
      introduction: values.get("introduction"), keywords: tags("keywords"), services: tags("services"),
      rpLevels: values.getAll("rpLevels"),
    }))), "個人資料已更新。");
  }

  function upload(event: ChangeEvent<HTMLInputElement>, avatar: boolean) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    void perform(async () => {
      let image: Blob;
      try {
        image = await prepareImage(file, avatar ? AVATAR_EDGE : GALLERY_EDGE);
      } catch (error) {
        throw new RequestError(400, "INVALID_IMAGE", error instanceof Error ? error.message : "無法讀取圖片。");
      }
      await api(avatar ? "/staff-portal/avatar" : "/staff-portal/photos", {
        method: avatar ? "PUT" : "POST", headers: { "Content-Type": image.type, "Idempotency-Key": crypto.randomUUID() }, body: image,
      });
      setProfile(await api<Profile>("/staff-portal/profile"));
    }, "圖片已上傳。");
  }

  function remove(imageId?: string) {
    void perform(async () => {
      const target = imageId ? "/staff-portal/photos/" + encodeURIComponent(imageId) : "/staff-portal/avatar";
      await api(target, { method: "DELETE" });
      setProfile(await api<Profile>("/staff-portal/profile"));
    }, "圖片已撤下。");
  }

  return (
    <>
      <h1>店員專區</h1>
      {problem && <p role="alert">{problem}</p>}
      {status && <p role="status">{status}</p>}
      {!profile && !problem && <p role="status">載入中…</p>}
      {signedIn && (
        <p className="staff-actions">
          <Link to="/change-password">修改密碼</Link>
          <button disabled={busy} onClick={() => void perform(async () => {
            await api("/auth/logout", { method: "POST" });
            navigate("/login", { replace: true });
          }, "")}>登出</button>
        </p>
      )}
      {profile && (
        <>
          <h2>{profile.characterName} · {profile.nickname}</h2>
          <form className="staff-form" onSubmit={edit}>
            <label>個人介紹<textarea name="introduction" rows={6} maxLength={4000} defaultValue={profile.introduction} /></label>
            <label>個性關鍵詞<input name="keywords" defaultValue={profile.keywords.join("、")} aria-describedby="tag-instructions" /></label>
            <label>擅長的服務<input name="services" defaultValue={profile.services.join("、")} aria-describedby="tag-instructions" /></label>
            <small id="tag-instructions">以頓號分隔標籤。</small>
            <fieldset>
              <legend>RP 程度</legend>
              {Object.entries(rpNames).map(([level, name]) => (
                <label key={level}><input name="rpLevels" type="checkbox" value={level} defaultChecked={profile.rpLevels.some((selected) => selected === level)} />{name}</label>
              ))}
            </fieldset>
            <button disabled={busy}>儲存個人資料</button>
          </form>
          <section className="staff-form">
            <h2>形象照與相簿</h2>
            {profile.avatarId && (
              <div>
                <img className="staff-avatar" src={imageUrl(profile.avatarId)} alt="目前的形象照" />
                <button disabled={busy} onClick={() => remove()}>撤下形象照</button>
              </div>
            )}
            <label>上傳形象照<input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy} onChange={(event) => upload(event, true)} /></label>
            <ul className="staff-grid">
              {profile.photoIds.map((id, index) => (
                <li key={id}>
                  <img src={imageUrl(id)} alt={"相簿照片 " + (index + 1)} />
                  <button disabled={busy} onClick={() => remove(id)}>撤下相簿照片 {index + 1}</button>
                </li>
              ))}
            </ul>
            <label>新增相簿照片（{profile.photoIds.length}/5）
              <input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy || profile.photoIds.length >= 5} onChange={(event) => upload(event, false)} />
            </label>
          </section>
        </>
      )}
    </>
  );
}
