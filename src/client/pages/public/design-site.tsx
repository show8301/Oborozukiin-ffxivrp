import { Feedback } from '../../components/ui/feedback';
import type { StaffRanking } from '../../../shared/rankings';
import { api,message } from '../../features/api';
import { DesignStaffPage,FeaturedStaff } from '../../features/staff/design-public';
import { NextBusinessDate } from '../../features/schedules/pages';
import { PublicMenuPage } from "../../features/menu/pages";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import "./public-fonts.css";
import "./design-site.css";
import { PublicExperience } from './public-experience';
import { SakuraPetals } from './sakura/sakura-petals';
import { BrandMark } from './brand-mark';

const asset = (name: string) => "/design/" + name + ".webp";
const navigation = [
  ["/", "首頁"], ["/about", "關於本院"], ["/staff", "店員介紹"],
  ["/menu", "菜單"], ["/rankings", "排行榜"],
] as const;
function Home() {
  return <>
    <section className="home-hero"><div className="container"><h1>朧月館</h1><p>月色深處，留一席給你</p></div></section>
    <section className="visit-strip container"><div><h2>下次營業</h2><NextBusinessDate /></div><div><h2>遊戲內地址</h2><p>鳳凰 穹頂皓天 7-52</p></div></section>
    <section className="home-story container"><div><h2>關於本院</h2><p>月隱朧夜，燈映歸人；朧月院是以日式風雅為名的高級陪伴型 RP 會所，邀你在喧囂之外卸下俗事。願每一次茶敘、談心與相遇，都能化作屬於你的靜謐美好。</p><Link className="text-link" to="/about">走進朧月館 →</Link></div><img src={asset("tatami")} alt="紙門與榻榻米茶席示意" /></section>
    <section className="container home-announcements"><div className="row-heading"><p className="eyebrow">館內便箋</p><h2>最新公告</h2></div><div><p className="announcement-label">開館消息</p><h3>下一場月下相聚，正在準備中</h3><p>日式風雅陪伴型 RP 會所「朧月院」即將迎來試營運日，誠邀諸位來客踏入靜謐之境。</p></div></section>
    <FeaturedStaff />
  </>;
}
function About() {
  return <div className="container about-content">
    <section id="story" aria-labelledby="about-story-title">
      <h2 id="about-story-title">本院故事</h2>
      <div className="story-row">
        <div className="about-story-copy">
          <p className="about-story-name">🌙朧月院 — おぼろつきいん</p>
          <p className="about-story-motto">「月隱朧夜，燈映歸人。」</p>
          <p>於喧囂之外，尋一處靜謐之所。</p>
          <p>朧月院，一間以日式風雅為名的高級陪伴型 RP 會所。</p>
          <p>在這裡，沒有繁忙的俗事，也不必拘束於日常的煩惱。無論是想尋人談心、品味一段悠閒時光，抑或是在燈火與月色之間，享受片刻的陪伴，都歡迎踏入朧月院。</p>
          <p>我們相信，每一次相遇都值得珍惜，每一段交流都能留下獨特的回憶。</p>
          <p>一盞茶、一席談、一場相遇。</p>
          <p>願諸位來客，都能在朧月院找到屬於自己的片刻美好。</p>
          <p className="about-signature">—— 朧月院 敬上</p>
        </div>
        <img src={asset("tatami")} alt="日式紙門與榻榻米茶席示意" loading="lazy" />
      </div>
    </section>
    <section id="guidelines" aria-labelledby="about-guidelines-title">
      <h2 id="about-guidelines-title">入店須知</h2>
      <div className="about-prose">
        <p>為維護朧月院的接待品質與良好氛圍，敬請各位來客遵守以下規範。</p>
        <div className="about-guideline"><h3>壹、基本禮儀</h3><ul>
          <li>請尊重每位來客及院內工作人員。</li>
          <li>嚴禁人身攻擊、辱罵、騷擾及惡意挑釁。</li>
          <li>請保持良好溝通，避免造成他人困擾。</li>
        </ul></div>
        <div className="about-guideline"><h3>貳、接待規範</h3><ul>
          <li>請依照院內接待流程進行消費與互動。</li>
          <li>請尊重工作人員的個人意願及接待界線。</li>
          <li>未經同意，請勿強迫工作人員進行指定互動。</li>
          <li>如有接待上的問題，請向現場管理人員反映。</li>
        </ul></div>
        <div className="about-guideline"><h3>參、互動與交流</h3><ul>
          <li>請尊重每位來客的遊戲風格與 RP 方式。</li>
          <li>未經當事人同意，請勿擅自公開私人對話或相關資訊。</li>
          <li>請勿將院內互動內容作為騷擾或攻擊他人的理由。</li>
        </ul></div>
        <div className="about-guideline"><h3>肆、Discord 社群規範</h3><ul>
          <li>請勿發布違規、色情、暴力或惡意攻擊內容。</li>
          <li>請勿散播他人個人資料及未經同意的截圖。</li>
          <li>請勿於非指定頻道張貼無關內容或廣告。</li>
          <li>如遇糾紛，請私訊管理人員協助處理。</li>
        </ul></div>
        <div className="about-guideline"><h3>伍、管理與處置</h3><ul>
          <li>管理團隊有權針對違規情況進行提醒及處置。</li>
          <li>情節嚴重或屢勸不聽者，將視情況限制權限或移出社群。</li>
          <li>如對管理處置有疑問，可私訊院內管理人員。</li>
        </ul></div>
      </div>
    </section>
    <section id="notices" aria-labelledby="about-notices-title">
      <h2 id="about-notices-title">院內公告</h2>
      <div className="about-prose">
        <p>營業時間、特別活動、招募與臨時異動，請留意首頁最新公告；來訪前，建議先確認下次營業資訊。</p>
        <p>如有調整，請以最新公告為準。月色常在，雅客常來。</p>
        <Link className="text-link" to="/">查看首頁公告 →</Link>
      </div>
    </section>
  </div>;
}
type RankingEntry = { id?: string; rank: number; name: string; detail: string; value?: string; photo?: string };
export function RankingBoard({ entries, kind }: { entries: RankingEntry[]; kind: "guest" | "staff" }) {
  const unit = "Gil";
  const featured = entries.slice(0,3);
  const remaining = entries.slice(3);
  return <><ol className="ranking-featured" aria-label="榜單前三位">
    {featured.map((row,index) => <li key={row.id ?? row.name+'＠'+row.detail} value={row.rank} className={'podium-place podium-place-'+(index+1)} aria-label={'第'+row.rank+'名'}>
      <div className={'rank-honour rank-'+row.rank}>
        <p className="rank-number"><span>第</span>{row.rank}<span>名</span></p>
        {kind==='staff' && !row.photo && <div className="rank-photo-empty" aria-label="尚無形象照">朧月館</div>}{row.photo && <img src={row.photo} alt={row.name+' 的形象照'} />}
        <h3>{row.name}</h3><p className="rank-detail">{row.detail}</p>{kind==='guest' && <p className="rank-value">{row.value}<small>{unit}</small></p>}
      </div>
    </li>)}
  </ol><ol className="ranking-list" start={remaining[0]?.rank??4} aria-label="其餘名次">
    {remaining.map(row => <li key={row.id ?? row.name+'＠'+row.detail} value={row.rank}><span className="list-rank">{String(row.rank).padStart(2, "0")}</span><div><h3>{row.name}</h3><p>{row.detail}</p></div>{kind==='guest' ? <p className="list-value">{row.value}<small>{unit}</small></p> : row.photo ? <img className="rank-list-photo" src={row.photo} alt={row.name+" 的形象照"} loading="lazy"/> : <span className="rank-list-empty">尚無照片</span>}</li>)}
  </ol></>;
}
function GuestRanking(){
 const [result,setResult]=useState<{month:string;entries:{rank:number;characterName:string;server:string;amount:number}[]}>(),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();api<NonNullable<typeof result>>('/public/rankings',{signal:c.signal}).then(r=>{if(!c.signal.aborted)setResult(r);},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[]);
 if(error)return <Feedback kind="error" title="榜單暫時無法讀取">{error}</Feedback>;
 if(!result)return <Feedback kind="loading" title="載入本月消費榜中…" />;
 return <><h3>{result.month}</h3>{result.entries.length?<RankingBoard entries={result.entries.map(r=>({rank:r.rank,name:r.characterName,detail:r.server,value:r.amount.toLocaleString('zh-TW')}))} kind="guest"/>:<Feedback kind="empty" title="本月尚無可公開的有效消費">有符合條件的消費紀錄後，會在此呈現排名。</Feedback>}</>;
}
function StaffRankingBoard(){
 const [result,setResult]=useState<StaffRanking>(),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();api<StaffRanking>('/public/rankings/staff',{signal:c.signal}).then(r=>{if(!c.signal.aborted)setResult(r);},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[]);
 if(error)return <Feedback kind="error" title="榜單暫時無法讀取">{error}</Feedback>;
 if(!result)return <Feedback kind="loading" title="載入本月店員熱門榜中…" />;
 return <><h3>{result.month}</h3>{result.entries.length?<RankingBoard entries={result.entries.map(r=>({id:r.staffId,rank:r.rank,name:r.nickname,detail:'',photo:r.imageId?'/api/media/'+r.imageId:undefined}))} kind="staff"/>:<Feedback kind="empty" title="本月尚無可公開的店員業績">有符合條件的業績後，會在此呈現排名。</Feedback>}</>;
}
function Rankings() {
 const [kind,setKind]=useState<'guest'|'staff'>('guest');
 return <div className="container ranking-content"><div className="ranking-intro"><p className="eyebrow">月下留名</p><p>謝謝每一份相伴，讓朧月館的燈火更加溫暖。</p></div><div className="ranking-tabs" role="group" aria-label="選擇排行榜"><button aria-pressed={kind==='guest'} onClick={()=>setKind('guest')}>客人消費榜</button><button aria-pressed={kind==='staff'} onClick={()=>setKind('staff')}>店員熱門榜</button></div><section aria-labelledby="ranking-title"><h2 id="ranking-title">{kind==='guest'?'客人消費榜':'店員熱門榜'}</h2>{kind==='guest'?<GuestRanking/>:<StaffRankingBoard/>}</section></div>;
}

export function DesignSite() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const title = navigation.find(([path]) => path === pathname)?.[1];
  const pages: Record<string, React.ReactNode> = { "/": <Home />, "/about": <About />, "/staff": <div className="container"><DesignStaffPage /></div>, "/menu": <PublicMenuPage />, "/rankings": <Rankings /> };
  return <>{title && <SakuraPetals />}<PublicExperience key={pathname}><div className="design-site">
    <header className="site-header"><div className="container header-inner"><Link className="site-brand" to="/" aria-label="朧月館首頁"><BrandMark /></Link>
      <button type="button" className="site-menu-toggle" aria-expanded={menuOpen} aria-controls="site-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "收起選單" : "選單"}</button>
      <nav id="site-nav" className={menuOpen ? "site-nav is-open" : "site-nav"} aria-label="網站導覽">{navigation.map(([path, label]) =>
        <NavLink key={path} to={path} end onClick={() => setMenuOpen(false)}>{label}</NavLink>)}</nav>
    </div></header>
    <main tabIndex={-1}>{pathname !== "/" && <section className={"page-banner " + (pathname === "/menu" ? "tea-banner" : "")}><div className="container"><h1>{title ?? "找不到此頁"}</h1></div></section>}
      {pages[pathname] ?? <div className="container"><Link to="/">返回首頁</Link></div>}
    </main>
    <footer className="site-footer"><div className="container"><p className="footer-brand">朧月館</p><p className="footer-address">鳳凰 穹頂皓天 7-52</p><p className="footer-holiday">每週一、四固定店休</p><Link to="/staff-portal">店員專區</Link></div></footer>
  </div></PublicExperience></>;
}
