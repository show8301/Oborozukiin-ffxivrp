import { useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { AVATAR_EDGE, GALLERY_EDGE, IMAGE_TYPES } from "../../../shared/image-policy";
import { api, message } from "../api";
import { imageUrl } from "./public-pages";
import type { Profile } from "./public-pages";
import { prepareImage } from "./prepare-image";

export function StaffImages({ profile, base, reload }: { profile: Profile; base: string; reload: () => Promise<void> }) {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  async function perform(work: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(""); setStatus("");
    try { await work(); await reload(); setStatus("圖片已更新。"); }
    catch (error) { setError(message(error)); }
    finally { locked.current = false; setBusy(false); }
  }
  function upload(event: ChangeEvent<HTMLInputElement>, avatar: boolean) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
    if (!file) return;
    void perform(async () => {
      const image = await prepareImage(file, avatar ? AVATAR_EDGE : GALLERY_EDGE);
      await api(base + (avatar ? "/avatar" : "/photos"), { method: avatar ? "PUT" : "POST",
        headers: { "Content-Type": image.type, "Idempotency-Key": crypto.randomUUID() }, body: image });
    });
  }
  function remove(id?: string) {
    if (!window.confirm("確認撤下圖片？對外存取會立即停止，物件保留七天後清理。")) return;
    void perform(async () => { await api(base + (id ? "/photos/" + encodeURIComponent(id) : "/avatar"), { method: "DELETE" }); });
  }
  return <section className="staff-form"><h2>形象照與相簿</h2>
    {error && <p role="alert">{error}</p>}{status && <p role="status">{status}</p>}
    {profile.avatarId && <div><img className="staff-avatar" src={imageUrl(profile.avatarId)} alt="目前的形象照" /><button disabled={busy} onClick={() => remove()}>撤下形象照</button></div>}
    <label>上傳形象照<input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy} onChange={(e) => upload(e, true)} /></label>
    <ul className="staff-grid">{profile.photoIds.map((id, index) => <li key={id}><img src={imageUrl(id)} alt={"相簿照片 " + (index + 1)} /><button disabled={busy} onClick={() => remove(id)}>撤下相簿照片 {index + 1}</button></li>)}</ul>
    <label>新增相簿照片（{profile.photoIds.length}/5）<input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy || profile.photoIds.length >= 5} onChange={(e) => upload(e, false)} /></label>
  </section>;
}
