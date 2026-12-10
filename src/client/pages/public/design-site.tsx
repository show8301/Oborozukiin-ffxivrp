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
] as const;
const menu = [
  { category: "飲品", name: "焙茶", price: 300, description: "茶香溫潤", photo: "tea", label: "" },
  { category: "飲品", name: "櫻花茶", price: 350, description: "淡雅花香", photo: "sakura-tea", label: "推薦" },
  { category: "茶點", name: "和菓子", price: 450, description: "細緻豆沙", photo: "sweet", label: "限定" },
  { category: "茶點", name: "迎客茶點", price: 0, description: "一口小點", photo: "snack", label: "" },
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
            <span>{member.name}</span>{selected === index && <small>已選取</small>}
          </button>)}
        {role === "兼職" && <p className="muted">名單待提供</p>}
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
        <figure><img className="person-photo" src={asset(person.photo)} alt={person.name + " 的形象照"} /><figcaption>設計示意</figcaption></figure>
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
  return <>
    <section className="home-hero"><div className="container"><h1>朧月館</h1><p>月色深處，留一席給你</p><small>標語與主視覺為設計示意</small></div></section>
    <section className="visit-strip container"><div><h2>下次營業</h2><p>營業日期籌備中</p></div><div><h2>遊戲內地址</h2><p>地址待提供</p></div></section>
    <section className="home-story container"><div><h2>關於本院</h2><p>朧月館是《Final Fantasy XIV》的角色扮演店。</p><Link className="text-link" to="/about">走進朧月館 →</Link></div><img src={asset("tatami")} alt="紙門與榻榻米茶席示意" /></section>
    <div className="container home-links"><Link className="text-link" to="/staff">店員介紹 →</Link><section><h2>最新公告</h2><p>公告內容待提供</p></section></div>
  </>;
}
function About() {
  return <div className="container about-content">
    <section id="story"><h2>本院故事</h2><div className="story-row"><div><p>朧月館是《Final Fantasy XIV》的角色扮演店。</p><p className="muted">世界觀文案待提供</p></div><img src={asset("tatami")} alt="環境設計示意" /></div></section>
    <section><h2>入店須知</h2><p>內容待提供</p></section>
    <section><h2>服務流程</h2><p>內容待提供</p></section>
    <section><h2>遊戲內地址</h2><p>地址待提供</p></section>
  </div>;
}
function Menu() {
  return <div className="container menu-content"><nav className="category-links" aria-label="菜單分類"><a href="#drinks">飲品</a><a href="#sweets">茶點</a></nav>
    {["飲品", "茶點"].map((category, index) => <section key={category} id={index === 0 ? "drinks" : "sweets"}><h2 className="section-heading">{category}</h2><div className="menu-grid">
      {menu.filter(item => item.category === category).map(item => <article className="menu-item" key={item.name}>
        <img src={asset(item.photo)} alt={item.name + " 示意"} loading="lazy" /><div><h3>{item.name} {item.label && <small className="menu-label">{item.label}</small>}</h3><p className="price">{item.price.toLocaleString()} Gil</p><p>{item.description}</p></div>
      </article>)}</div></section>)}
  </div>;
}
function Rankings() {
  const rows = [["1", "青井 月白", "A", "12,800"], ["2", "藤原 遙", "B", "9,400"], ["2", "白川 澄", "A", "9,400"], ["4", "水無瀨 風", "C", "7,650"]];
  return <div className="container ranking-content"><h2>本月消費榜</h2><p className="muted">本月前十名・以下為設計示意資料</p><table><thead><tr><th>名次</th><th>角色／伺服器</th><th>累計消費</th></tr></thead><tbody>
    {rows.map(row => <tr key={row[1]}><td>{row[0]}</td><td><strong>{row[1]}</strong><span>伺服器示意 {row[2]}</span></td><td>{row[3]} Gil</td></tr>)}
  </tbody></table></div>;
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
