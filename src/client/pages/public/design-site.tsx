import { Feedback } from '../../components/ui/feedback';
import type { StaffRanking } from '../../../shared/rankings';
import { api,message } from '../../features/api';
import { DesignStaffPage,FeaturedStaff } from '../../features/staff/design-public';
import { NextBusinessDate } from '../../features/schedules/pages';
import { PublicMenuPage } from "../../features/menu/pages";
import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import "./design-site.css";
import { PublicExperience } from './public-experience';

const asset = (name: string) => "/design/" + name + ".webp";
const navigation = [
  ["/", "首頁"], ["/about", "關於本院"], ["/staff", "店員介紹"],
  ["/menu", "菜單"], ["/rankings", "消費榜"],
] as const;
function Home() {
  return <>
    <section className="home-hero"><div className="container"><h1>朧月館</h1><p>月色深處，留一席給你</p><small>標語與主視覺為設計示意</small></div></section>
    <section className="visit-strip container"><div><h2>下次營業</h2><NextBusinessDate /></div><div><h2>遊戲內地址</h2><p>地址待提供</p></div></section>
    <section className="home-story container"><div><h2>關於本院</h2><p>朧月館是《Final Fantasy XIV》的角色扮演店。</p><Link className="text-link" to="/about">走進朧月館 →</Link></div><img src={asset("tatami")} alt="紙門與榻榻米茶席示意" /></section>
    <section className="container home-announcements"><div className="row-heading"><p className="eyebrow">館內便箋</p><h2>最新公告</h2></div><div><p className="announcement-label">開館消息</p><h3>下一場月下相聚，正在準備中</h3><p>營業日期與活動內容確認後，將在此公告。期待與你在紙門另一側相見。</p><p className="muted">公告文案為設計示意</p></div></section>
    <FeaturedStaff />
  </>;
}
function About() {
  return <div className="container about-content">
    <section id="story"><h2>本院故事</h2><div className="story-row"><div><p>月色隔著薄雲落下，紙門內的燈還亮著。朧月館想成為旅途中可以稍作停留的一席，讓遠道而來的你，暫時放慢腳步。</p><p>這裡是《Final Fantasy XIV》中的角色扮演店。我們以茶香、閒談與角色間的相遇，串起屬於當晚的故事。你可以分享冒險中的小事，也可以靜靜坐著，聽庭院裡的風聲。</p><p>不論是初次來訪，或循著記憶再度推開紙門，都願這一盞燈，為你留下一段柔和的月夜。</p><p className="muted">以上為故事文案示意，正式世界觀待店方確認。</p></div><img src={asset("tatami")} alt="環境設計示意" /></div></section>
    <section><h2>入店須知</h2><div className="about-prose"><p>推開紙門後，請先讓接待店員知道你的來訪，並依引導入座。第一次接觸角色扮演也無妨，可以在開場時告訴店員你偏好的互動方式，我們會陪你慢慢熟悉當晚的氣氛。</p><p>每位來客都有不同的角色設定與界線。互動前不妨先詢問彼此的意願，合照、公開截圖或加入其他人的對話時，也請保留一份體貼。如有不舒服的情況，隨時向現場店員反映。</p><p>營業時間、活動安排與餐點資訊，請以當次公告及現場說明為準。願每一段相遇，都從彼此尊重開始。</p><p className="muted">入店須知為排版示意，尚非正式店規。</p></div></section>
    <section><h2>服務流程</h2><div className="about-prose"><h3>一、迎賓入座</h3><p>抵達後由接待店員引導入席，簡單介紹館內空間與當晚安排。若有同行旅伴、想坐的位置或互動上的偏好，也可以在此時告訴我們。</p><h3>二、選茶與相談</h3><p>翻閱菜單，選一份喜歡的飲品或茶點。店員會依現場情況說明服務內容；你可以從旅途見聞聊起，也可以讓一杯熱茶替今晚慢慢揭開序幕。</p><h3>三、結帳與道別</h3><p>準備離席時，請向店員確認消費明細，依遊戲內說明完成結帳。若還有想分享的話，留待下回月色再好時，讓我們再續一席。</p><p className="muted">流程文字為情境示意，實際服務安排待店方確認。</p></div></section>
    <section><h2>遊戲內地址</h2><div className="about-prose"><p>循著庭院的燈火，找到月色深處的紙門。正式伺服器、住宅區、區號與門牌將在開館資訊確認後補上，來訪前也可回到首頁查看下次營業消息。</p><p className="address-placeholder">地址待提供</p><p className="muted">環境圖片為設計示意，後續可替換為遊戲內實景。</p></div></section>
  </div>;
}
type RankingEntry = { id?: string; rank: number; name: string; detail: string; value?: string; photo?: string };
function RankingBoard({ entries, kind }: { entries: RankingEntry[]; kind: "guest" | "staff" }) {
  const unit = "Gil";
  return <><ol className="ranking-featured" aria-label="前三名">
    {entries.filter(row => row.rank <= 3).map(row => <li key={row.id ?? row.name+'＠'+row.detail} className={"rank-honour rank-" + row.rank}>
      <p className="rank-number"><span>第</span>{row.rank}<span>名</span></p>
      {kind==='staff' && !row.photo && <div className="rank-photo-empty" aria-label="尚無形象照">朧月館</div>}{row.photo && <img src={row.photo} alt={row.name + " 的形象照"} />}
      <h3>{row.name}</h3><p className="rank-detail">{row.detail}</p>{kind==='guest' && <p className="rank-value">{row.value}<small>{unit}</small></p>}
    </li>)}
  </ol><ol className="ranking-list" start={4} aria-label="第四至十名">
    {entries.filter(row => row.rank >= 4).map(row => <li key={row.id ?? row.name+'＠'+row.detail} value={row.rank}><span className="list-rank">{String(row.rank).padStart(2, "0")}</span><div><h3>{row.name}</h3><p>{row.detail}</p></div>{kind==='guest' ? <p className="list-value">{row.value}<small>{unit}</small></p> : row.photo ? <img className="rank-list-photo" src={row.photo} alt={row.name+" 的形象照"} loading="lazy"/> : <span className="rank-list-empty">尚無照片</span>}</li>)}
  </ol></>;
}
function GuestRanking(){
 const [result,setResult]=useState<{month:string;entries:{rank:number;characterName:string;server:string;amount:number}[]}>(),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();api<NonNullable<typeof result>>('/public/rankings',{signal:c.signal}).then(r=>{if(!c.signal.aborted)setResult(r);},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[]);
 if(error)return <Feedback kind="error" title="榜單暫時無法讀取">{error}</Feedback>;
 if(!result)return <Feedback kind="loading" title="載入本月消費榜中…" />;
 return <><h3>{result.month}（Asia/Taipei）</h3>{result.entries.length?<RankingBoard entries={result.entries.map(r=>({rank:r.rank,name:r.characterName,detail:r.server,value:r.amount.toLocaleString('zh-TW')}))} kind="guest"/>:<Feedback kind="empty" title="本月尚無可公開的有效消費">有符合條件的消費紀錄後，會在此呈現排名。</Feedback>}<p className="ranking-note">同額並列、名次跳號；第十名並列全列，僅計本月有效消費。資料最多快取五分鐘。</p></>;
}
function StaffRankingBoard(){
 const [result,setResult]=useState<StaffRanking>(),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();api<StaffRanking>('/public/rankings/staff',{signal:c.signal}).then(r=>{if(!c.signal.aborted)setResult(r);},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[]);
 if(error)return <Feedback kind="error" title="榜單暫時無法讀取">{error}</Feedback>;
 if(!result)return <Feedback kind="loading" title="載入本月店員熱門榜中…" />;
 return <><h3>{result.month}（Asia/Taipei）</h3>{result.entries.length?<RankingBoard entries={result.entries.map(r=>({id:r.staffId,rank:r.rank,name:r.nickname,detail:'',photo:r.imageId?'/api/media/'+r.imageId:undefined}))} kind="staff"/>:<Feedback kind="empty" title="本月尚無可公開的店員業績">有符合條件的業績後，會在此呈現排名。</Feedback>}<p className="ranking-note">依本月個人服務成交金額排名，僅顯示名次；同額並列，第十名並列全列。資料最多快取五分鐘。</p></>;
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
  return <PublicExperience key={pathname}><div className="design-site">
    <header className="site-header"><div className="container header-inner"><Link to="/" aria-label="朧月館首頁"><img className="wordmark" src={asset("brand")} alt="朧月館" /></Link>
      <button type="button" className="site-menu-toggle" aria-expanded={menuOpen} aria-controls="site-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "收起選單" : "選單"}</button>
      <nav id="site-nav" className={menuOpen ? "site-nav is-open" : "site-nav"} aria-label="網站導覽">{navigation.map(([path, label]) =>
        <NavLink key={path} to={path} end onClick={() => setMenuOpen(false)}>{label}</NavLink>)}</nav>
    </div></header>
    <main tabIndex={-1}>{pathname !== "/" && <section className={"page-banner " + (pathname === "/menu" ? "tea-banner" : "")}><div className="container"><h1>{title ?? "找不到此頁"}</h1></div></section>}
      {pages[pathname] ?? <div className="container"><Link to="/">返回首頁</Link></div>}
    </main>
    <footer className="site-footer"><div className="container"><p>朧月館</p><p>測試環境・設計示意，人物、餐點與消費資料供版面預覽。</p><Link to="/staff-portal">店員專區</Link></div></footer>
  </div></PublicExperience>;
}
