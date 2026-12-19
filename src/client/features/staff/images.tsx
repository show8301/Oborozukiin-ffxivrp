import { Feedback } from '../../components/ui/feedback';
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { IMAGE_TYPES } from "../../../shared/image-policy";
import { api, message } from "../api";
import { imageUrl } from "./public-pages";
import type { Profile } from "./public-pages";
import { ImagePreparationError } from "./prepare-image";

import { useImageEditor } from "../media/use-image-editor";

type PendingImage = { id: string; avatar: boolean; blob: Blob; url: string };

export function StaffImages({ profile, base, reload, onBusy, onDirty }: { profile: Profile; base: string; reload: () => Promise<void>; onBusy?:(busy:boolean)=>void; onDirty?:(dirty:boolean)=>void }) {
  const { edit, editor } = useImageEditor();
  const locked = useRef(false);
  const mounted = useRef(true);
  const preparing = useRef<AbortController | undefined>(undefined);
  const queue = useRef<PendingImage[]>([]);
  const currentProfile = useRef(profile); currentProfile.current = profile;
  const [pending, setPending] = useState<PendingImage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const update = (next: PendingImage[]) => { queue.current = next; onDirty?.(next.length>0); if (mounted.current) setPending(next); };
  const discard = (id: string) => {
    const removed = queue.current.find(item => item.id === id);
    if (removed) URL.revokeObjectURL(removed.url);
    update(queue.current.filter(item => item.id !== id));
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false; preparing.current?.abort();
      for (const item of queue.current) URL.revokeObjectURL(item.url);
      queue.current = [];
    };
  }, []);

  function select(event: ChangeEvent<HTMLInputElement>, avatar: boolean) {
    const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
    if (!file || locked.current) return;
    preparing.current?.abort();
    const controller = new AbortController(); preparing.current = controller;
    setProcessing(true); onDirty?.(true); setError(""); setStatus("");
    void (async () => {
      try {
        const blob = await edit(file, controller.signal);
        if (!blob || controller.signal.aborted || !mounted.current) return;
        if (!avatar && currentProfile.current.photoIds.length + queue.current.filter(item => !item.avatar).length >= 5) {
          throw new ImagePreparationError("相簿含待儲存照片最多五張。");
        }
        const item = { id: crypto.randomUUID(), avatar, blob, url: URL.createObjectURL(blob) };
        if (avatar) for (const old of queue.current.filter(item => item.avatar)) discard(old.id);
        update([...queue.current, item]);
        setStatus("圖片已在本機處理，尚未上傳。請按儲存圖片。");
      } catch (error) {
        if (!controller.signal.aborted && mounted.current) setError(error instanceof ImagePreparationError ? error.message : message(error));
      } finally {
        if (preparing.current === controller && mounted.current) { preparing.current = undefined; setProcessing(false); onDirty?.(queue.current.length>0); }
      }
    })();
  }
  function cancel() {
    if (locked.current) return;
    preparing.current?.abort(); preparing.current = undefined; setProcessing(false); onDirty?.(false);
    for (const item of [...queue.current]) discard(item.id);
    setError(""); setStatus("已取消待存圖片，沒有上傳。");
  }
  async function save() {
    if (locked.current || preparing.current || queue.current.length === 0) return;
    locked.current = true; setBusy(true); onBusy?.(true); setError(""); setStatus("");
    let saved = 0;
    try {
      for (const item of [...queue.current]) {
        await api(base + (item.avatar ? "/avatar" : "/photos"), { method: item.avatar ? "PUT" : "POST",
          headers: { "Content-Type": "image/webp", "Idempotency-Key": item.id }, body: item.blob });
        saved++; discard(item.id);
      }
      await reload();
      if (mounted.current) setStatus(`已儲存 ${saved} 張圖片。`);
    } catch (error) {
      // Keep remaining blobs and idempotency keys so a lost response can be retried safely.
      try { await reload(); } catch { /* Published changes are still real; report partial progress. */ }
      if (mounted.current) setError(`已儲存 ${saved} 張，${queue.current.length} 張待確認或儲存，可重試。${message(error)}`);
    } finally { locked.current = false; if (mounted.current) setBusy(false); onBusy?.(false); }
  }
  async function remove(id?: string) {
    if (locked.current || !window.confirm("確認撤下圖片？對外存取會立即停止，物件保留七天後清理。")) return;
    locked.current = true; setBusy(true); onBusy?.(true); setError(""); setStatus("");
    try {
      await api(base + (id ? "/photos/" + encodeURIComponent(id) : "/avatar"), { method: "DELETE" });
      await reload(); if (mounted.current) setStatus("圖片已撤下。");
    } catch (error) { if (mounted.current) setError(message(error)); }
    finally { locked.current = false; if (mounted.current) setBusy(false); onBusy?.(false); }
  }
  const galleryCount = profile.photoIds.length + pending.filter(item => !item.avatar).length;
  return <section className="staff-form">{editor}<h2>形象照與相簿</h2>
    {error && <Feedback kind="error">{error}</Feedback>}{status && <Feedback kind="success">{status}</Feedback>}
    {processing && <Feedback kind="loading" title="正在本機壓縮圖片…" />}
    <p>選圖僅在本機預覽；按儲存圖片後才上傳。</p>
    {profile.avatarId && <div><img className="staff-avatar" src={imageUrl(profile.avatarId)} alt="目前的形象照" /><button className="portal-danger" disabled={busy || processing} onClick={() => void remove()}>撤下形象照</button></div>}
    <label>選擇形象照<input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy} onChange={(e) => select(e, true)} /></label>
    <ul className="staff-grid">{profile.photoIds.map((id, index) => <li key={id}><img src={imageUrl(id)} alt={"相簿照片 " + (index + 1)} /><button className="portal-danger" disabled={busy || processing} onClick={() => void remove(id)}>撤下相簿照片 {index + 1}</button></li>)}</ul>
    <label>新增相簿照片（{galleryCount}/5，含待存）<input type="file" accept={IMAGE_TYPES.join(",")} disabled={busy || galleryCount >= 5} onChange={(e) => select(e, false)} /></label>
    <ul className="staff-grid">{pending.map((item, index) => <li key={item.id}>
      <img className={item.avatar ? "staff-avatar" : undefined} src={item.url} alt={item.avatar ? "待儲存形象照" : "待儲存相簿照片 " + (index + 1)} />
      <span>尚未儲存 · {Math.ceil(item.blob.size / 1024)} KiB</span>
      <button disabled={busy} onClick={() => discard(item.id)}>移除待存圖片 {index + 1}</button>
    </li>)}</ul>
    <button disabled={busy || processing || pending.length === 0} onClick={() => void save()}>{busy ? "儲存圖片中…" : "儲存圖片"}</button>
    <button disabled={busy || (!processing && pending.length === 0)} onClick={cancel}>取消選圖</button>
  </section>;
}
