import type { PersonalService,ExtraService } from '../../../shared/services';
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, message } from "../api";

export type Profile = {
  version?:number; offerings?:ExtraService[];personalServices?:PersonalService[];
  id: string;
  characterName: string;
  nickname: string;
  position: keyof typeof positionNames;
  introduction: string;
  keywords: string[];
  services: string[];
  rpLevels: (keyof typeof rpNames)[];
  avatarId: string | null;
  photoIds: string[];
};

const positionNames = { MANAGER: "經理", FRONT_DESK: "櫃檯", SERVER: "服務生", APPOINTMENT: "指名人員", PART_TIME: "兼職" };
export const rpNames = { LIGHT: "輕", MEDIUM: "中", HEAVY: "重" };

export function imageUrl(id: string) {
  return "/api/media/" + encodeURIComponent(id);
}

function usePublicData<T>(path: string) {
  const [result, setResult] = useState<{ path: string; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setResult({ path, data }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ path, error: message(error) }); },
    );
    return () => controller.abort();
  }, [path]);
  return result?.path === path ? result : undefined;
}

export function PublicStaffPage() {
  const result = usePublicData<Partial<Record<keyof typeof positionNames, Profile[]>>>("/public/staff");
  const groups = Object.entries(result?.data ?? {}) as [keyof typeof positionNames, Profile[]][];
  return (
    <>
      <h1>店員介紹</h1>
      {!result && <p role="status">載入中…</p>}
      {result?.error && <p role="alert">{result.error}</p>}
      {result?.data && groups.length === 0 && <p>目前沒有公開的店員資料。</p>}
      {groups.map(([position, profiles]) => (
        <section key={position}>
          <h2>{positionNames[position]}</h2>
          <ul className="staff-grid">
            {profiles.map((profile) => (
              <li key={profile.id}>
                {profile.avatarId && <img src={imageUrl(profile.avatarId)} alt="" loading="lazy" />}
                <Link to={"/staff/" + profile.id}>{profile.characterName} · {profile.nickname}</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

export function PublicStaffDetailPage() {
  const { id = "" } = useParams();
  const result = usePublicData<Profile>("/public/staff/" + encodeURIComponent(id));
  if (!result) return <p role="status">載入中…</p>;
  if (!result.data) return <p role="alert">{result.error}</p>;
  const profile = result.data;

  return (
    <article>
      <Link to="/staff">返回店員介紹</Link>
      <h1>{profile.characterName}</h1>
      <p>{profile.nickname} · {positionNames[profile.position]}</p>
      {profile.avatarId && <img className="staff-avatar" src={imageUrl(profile.avatarId)} alt={profile.characterName + " 的形象照"} />}
      <p className="staff-introduction">{profile.introduction}</p>
      {profile.keywords.length > 0 && <p>個性關鍵詞 {profile.keywords.join("、")}</p>}
      <PersonalServices services={profile.personalServices}/>
      {profile.rpLevels.length > 0 && <p>RP 程度 {profile.rpLevels.map((level) => rpNames[level]).join("、")}</p>}
      {profile.photoIds.length > 0 && (
        <ul className="staff-grid">
          {profile.photoIds.map((id) => <li key={id}><img src={imageUrl(id)} alt={profile.characterName + " 的相簿照片"} loading="lazy" /></li>)}
        </ul>
      )}
    </article>
  );
}

export function PersonalServices({services=[]}:{services?:PersonalService[]}){return <section><h3>個人服務</h3>{services.length?<ul>{services.map(s=><li key={s.id}>{s.name} · {s.price.toLocaleString('zh-TW')} Gil／{s.unitLabel}</li>)}</ul>:<p>目前沒有公開的個人服務。</p>}</section>;}
