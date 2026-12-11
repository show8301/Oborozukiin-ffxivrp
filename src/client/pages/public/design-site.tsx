import { useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import "./design-site.css";

const asset = (name: string) => "/design/" + name + ".webp";
const navigation = [
  ["/", "首頁"], ["/about", "關於本院"], ["/staff", "店員介紹"],
  ["/menu", "菜單"], ["/rankings", "消費榜"],
] as const;
const staff = [
  { name: "角色示意 A", role: "經理", photo: "staff-a", bio: "喜歡在紙門邊留一盞燈，等來客慢慢入座。", service: "迎賓接待", rp: "輕 RP" },
  { name: "角色示意 B", role: "服務生", photo: "staff-b", bio: "喜歡茶香與閒談，常在和室為來客介紹當晚的茶點。", service: "茶席介紹", rp: "中 RP" },
  { name: "角色示意 C", role: "指名人員", photo: "staff-c", bio: "最熟悉月下的庭院，也喜歡聽旅人說路上的故事。", service: "庭院導覽", rp: "輕 RP" },
  { name: "角色示意 D", role: "兼職", photo: "staff-a", bio: "喜歡整理旅途中的見聞，願以一盞茶陪你交換今晚的故事。", service: "旅途相談", rp: "輕 RP" },
  { name: "角色示意 E", role: "兼職", photo: "staff-b", bio: "總在茶席留一份甜點，也為初次來訪的旅人留一個輕鬆的話題。", service: "茶席陪伴", rp: "輕 RP" },
  { name: "角色示意 F", role: "兼職", photo: "staff-c", bio: "熟悉庭院裡每一處月光，喜歡帶來客尋找適合留影的角落。", service: "合照留念", rp: "中 RP" },
  { name: "角色示意 G", role: "兼職", photo: "staff-a", bio: "偏愛雨後安靜的木廊，願意耐心聽你說完一段未完的冒險。", service: "閒談陪伴", rp: "中 RP" },
  { name: "角色示意 H", role: "兼職", photo: "staff-b", bio: "帶著季節的小故事而來，期待與你在朧月下寫下新的相遇。", service: "故事互動", rp: "輕 RP" },
] as const;
const menu = [
  { category: "飲品", name: "焙茶", price: 10000, description: "慢火烘焙的溫潤茶香，為月夜添上一點暖意。", photo: "tea", label: "" },
  { category: "飲品", name: "櫻花茶", price: 10000, description: "清透茶湯裡浮起淡淡櫻香，像春夜的一場輕聲問候。", photo: "sakura-tea", label: "推薦" },
  { category: "茶點", name: "和菓子", price: 10000, description: "細緻豆沙與柔軟外皮，將季節的色彩收進一口甜。", photo: "sweet", label: "限定" },
  { category: "茶點", name: "迎客茶點", price: 10000, description: "一份輕巧的茶席小點，陪你慢慢展開今晚的故事。", photo: "snack", label: "" },
];

function StaffPage() {
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const person = staff[selected] ?? staff[0];
  function choose(index: number) {
    setSelected(index);
    setOpen(false);
    if (window.matchMedia("(max-width: 767px)").matches) toggle.current?.focus();
  }
  function roster(mobile: boolean) {
    return <div className="roster-groups">{["經理", "服務生", "指名人員", "兼職"].map(role =>
      <section key={role}>
        <h3>{role}</h3>
        {staff.map((member, index) => member.role === role &&
          <button key={member.name} type="button" className={mobile ? "name-plaque" : "ema"} aria-pressed={selected === index} onClick={() => choose(index)}>
            <span>{member.name}</span>{selected === index && <small className={mobile ? "" : "sr-only"}>已選取</small>}
          </button>)}
        
      </section>)}</div>;
  }
  return <div className="staff-layout">
    <section className="mobile-picker" aria-label="選擇店員" onKeyDown={event => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    }}>
      <button ref={toggle} className="roll-toggle" type="button" aria-expanded={open} aria-controls="mobile-roster" onClick={() => setOpen(!open)}>
        <span>{open ? "收起名單" : "選擇店員"}</span>
      </button>
      <div id="mobile-roster" className="roll-list" aria-hidden={!open} inert={!open}>
        <div className="roll-track"><div className="roll-window"><div className="roll-paper">{roster(true)}</div></div></div>
        <div className="moving-roll" aria-hidden="true" />
      </div>
    </section>
    <article className="staff-profile" aria-labelledby="person-name">
      <div className="person-top">
        <figure><img className="person-photo" src={asset(person.photo)} alt={person.name + " 的形象照"} /><figcaption className="sr-only">設計示意</figcaption></figure>
        <div><h2 id="person-name">{person.name}</h2><p className="person-role">{person.role}</p>
          <h3>個人簡介</h3><p>{person.bio}</p><h3>擅長服務</h3><p>{person.service}</p><p className="rp-label">{person.rp}</p>
        </div>
      </div>
      <h3 className="section-heading">相簿</h3><div className="photo-pair">
        <img src={asset("lantern")} alt="木廊上的紙燈示意" loading="lazy" />
        <img src={asset("tatami")} alt="月下茶席示意" loading="lazy" />
      </div>
      <p className="sr-only" role="status">目前顯示{person.name}的介紹</p>
    </article>
    <aside className="desktop-roster" aria-label="店員名單"><h2>店員名單</h2>{roster(false)}</aside>
  </div>;
}

function Home() {
  const [featured] = useState(() => staff[Math.floor(Math.random() * staff.length)] ?? staff[0]);
  return <>
    <section className="home-hero"><div className="container"><h1>朧月館</h1><p>月色深處，留一席給你</p><small>標語與主視覺為設計示意</small></div></section>
    <section className="visit-strip container"><div><h2>下次營業</h2><p>營業日期籌備中</p></div><div><h2>遊戲內地址</h2><p>地址待提供</p></div></section>
    <section className="home-story container"><div><h2>關於本院</h2><p>朧月館是《Final Fantasy XIV》的角色扮演店。</p><Link className="text-link" to="/about">走進朧月館 →</Link></div><img src={asset("tatami")} alt="紙門與榻榻米茶席示意" /></section>
    <section className="container home-announcements"><div className="row-heading"><p className="eyebrow">館內便箋</p><h2>最新公告</h2></div><div><p className="announcement-label">開館消息</p><h3>下一場月下相聚，正在準備中</h3><p>營業日期與活動內容確認後，將在此公告。期待與你在紙門另一側相見。</p><p className="muted">公告文案為設計示意</p></div></section>
    <section className="container home-staff" aria-labelledby="featured-staff-title"><div className="featured-person"><img src={asset(featured.photo)} alt={featured.name + " 的形象照"} loading="lazy" /><div><p className="eyebrow" id="featured-staff-title">今夜，與誰相遇</p><h2>{featured.name}</h2><p>{featured.bio}</p></div></div><Link className="paper-button" to="/staff">店員介紹 →</Link></section>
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
const serviceGroups = [
  { title: "角色互動", items: [
    { name: "輕 R", price: "200,000", unit: "1 節", note: "" },
    { name: "中 R", price: "350,000", unit: "1 節", note: "" },
    { name: "重 R", price: "500,000", unit: "1 節", note: "" },
  ] },
  { title: "拍攝留念", items: [
    { name: "拍攝（無簽繪）", price: "200,000", unit: "3 張", note: "" },
    { name: "拍攝（有簽繪）", price: "350,000", unit: "1 張", note: "製作時間：2–3 個工作天" },
  ] },
  { title: "帶出場", items: [
    { name: "帶出場", price: "350,000", unit: "1 節", note: "" },
  ] },
];
function Menu() {
  return <div className="container menu-content"><nav className="category-links" aria-label="菜單分類"><a href="#drinks"><span>飲品茶點</span></a><a href="#services"><span>服務項目</span></a></nav>
    <section id="drinks"><h2 className="section-heading">飲品茶點</h2><p className="menu-section-note">後續各類餐酒水，單點 10,000 Gil。</p><div className="menu-grid">
      {menu.map(item => <article className="menu-item" key={item.name}>
        <img src={asset(item.photo)} alt={item.name + " 示意"} loading="lazy" /><div><h3>{item.name} {item.label && <small className="menu-label">{item.label}</small>}</h3><p className="price">{item.price.toLocaleString()} Gil</p><p>{item.description}</p></div>
      </article>)}</div></section>
    <section id="services" className="services-section" aria-labelledby="services-title"><h2 id="services-title" className="section-heading">服務項目</h2>
      <div className="minimum-spend"><div><p className="eyebrow">入席低消</p><p className="minimum-price">50,000 <small>Gil</small></p></div><div><h3>將一席月夜，留給相伴的時光</h3><p>低消 5 萬 Gil 可折抵店內其他服務項目；使用折抵時，不另收取低消。</p></div></div>
      <div className="service-groups">{serviceGroups.map(group => <section className="service-group" key={group.title}><h3>{group.title}</h3><dl>{group.items.map(item => <div className="service-row" key={item.name}><dt>{item.name}{item.note && <small>{item.note}</small>}</dt><dd><span>{item.price} <small>Gil</small></span><small>／ {item.unit}</small></dd></div>)}</dl></section>)}</div>
    </section>
  </div>;
}
type RankingEntry = { rank: number; name: string; detail: string; value: string; photo?: string };
const guestRankings: RankingEntry[] = [
  { rank: 1, name: "青井 月白", detail: "伺服器示意 A", value: "12,800" },
  { rank: 2, name: "藤原 遙", detail: "伺服器示意 B", value: "9,400" },
  { rank: 2, name: "白川 澄", detail: "伺服器示意 A", value: "9,400" },
  ...["水無瀨 風", "花見 千景", "望月 紗夜", "朝霧 凜", "雨宮 透", "小鳥遊 葵", "橘 星乃"].map((name, i) => ({ rank: i + 4, name, detail: "伺服器示意 C", value: (7650 - i * 650).toLocaleString() })),
];
const staffRankings: RankingEntry[] = [
  { rank: 1, name: "角色示意 B", detail: "服務生", value: "98", photo: "staff-b" },
  { rank: 2, name: "角色示意 A", detail: "經理", value: "86", photo: "staff-a" },
  { rank: 3, name: "角色示意 C", detail: "指名人員", value: "72", photo: "staff-c" },
  ...["角色示意 D", "角色示意 E", "角色示意 F", "角色示意 G", "角色示意 H", "角色示意 I", "角色示意 J"].map((name, i) => ({ rank: i + 4, name, detail: "店員資料示意", value: String(65 - i * 7) })),
];
function RankingBoard({ entries, kind }: { entries: RankingEntry[]; kind: "guest" | "staff" }) {
  const unit = kind === "guest" ? "Gil" : "人氣示意值";
  return <><ol className="ranking-featured" aria-label="前三名">
    {entries.filter(row => row.rank <= 3).map(row => <li key={row.name} className={"rank-honour rank-" + row.rank}>
      <p className="rank-number"><span>第</span>{row.rank}<span>名</span></p>
      {row.photo && <img src={asset(row.photo)} alt={row.name + " 的形象照"} />}
      <h3>{row.name}</h3><p className="rank-detail">{row.detail}</p><p className="rank-value">{row.value}<small>{unit}</small></p>
    </li>)}
  </ol><ol className="ranking-list" start={4} aria-label="第四至十名">
    {entries.filter(row => row.rank >= 4).map(row => <li key={row.name} value={row.rank}><span className="list-rank">{String(row.rank).padStart(2, "0")}</span><div><h3>{row.name}</h3><p>{row.detail}</p></div><p className="list-value">{row.value}<small>{unit}</small></p></li>)}
  </ol></>;
}
function Rankings() {
  const [kind, setKind] = useState<"guest" | "staff">("guest");
  return <div className="container ranking-content"><div className="ranking-intro"><p className="eyebrow">月下留名</p><h2>2026 年 12 月</h2><p>謝謝每一份相伴，讓朧月館的燈火更加溫暖。</p></div>
    <div className="ranking-tabs" role="group" aria-label="選擇排行榜"><button type="button" aria-pressed={kind === "guest"} onClick={() => setKind("guest")}>客人消費榜</button><button type="button" aria-pressed={kind === "staff"} onClick={() => setKind("staff")}>店員熱門榜</button></div>
    <section aria-labelledby="ranking-title"><div className="ranking-title-row"><h2 id="ranking-title">{kind === "guest" ? "客人消費榜" : "店員熱門榜"}</h2><p className="muted">本月前十名・設計示意</p></div>
      <RankingBoard entries={kind === "guest" ? guestRankings : staffRankings} kind={kind} />
      <p className="ranking-note">{kind === "guest" ? "同額並列，名次依序跳號。角色名稱、伺服器與金額皆為示意資料。" : "本頁人物與人氣值皆為示意；熱門榜的統計依據與公開欄位待店方確認。"}</p>
    </section></div>;
}

export function DesignSite() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const title = navigation.find(([path]) => path === pathname)?.[1];
  const pages: Record<string, React.ReactNode> = { "/": <Home />, "/about": <About />, "/staff": <div className="container"><StaffPage /></div>, "/menu": <Menu />, "/rankings": <Rankings /> };
  return <div className="design-site">
    <header className="site-header"><div className="container header-inner"><Link to="/" aria-label="朧月館首頁"><img className="wordmark" src={asset("brand")} alt="朧月館" /></Link>
      <button type="button" className="site-menu-toggle" aria-expanded={menuOpen} aria-controls="site-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? "收起選單" : "選單"}</button>
      <nav id="site-nav" className={menuOpen ? "site-nav is-open" : "site-nav"} aria-label="網站導覽">{navigation.map(([path, label]) =>
        <NavLink key={path} to={path} end onClick={() => setMenuOpen(false)}>{label}</NavLink>)}</nav>
    </div></header>
    <main>{pathname !== "/" && <section className={"page-banner " + (pathname === "/menu" ? "tea-banner" : "")}><div className="container"><h1>{title ?? "找不到此頁"}</h1></div></section>}
      {pages[pathname] ?? <div className="container"><Link to="/">返回首頁</Link></div>}
    </main>
    <footer className="site-footer"><div className="container"><p>朧月館</p><p>測試環境・設計示意，人物、餐點與消費資料供版面預覽。</p><Link to="/staff-portal">店員專區</Link></div></footer>
  </div>;
}
