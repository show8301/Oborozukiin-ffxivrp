import { Link } from 'react-router';
import { FeaturedStaff } from '../../features/staff/design-public';
import { NextBusinessDate } from '../../features/schedules/pages';
import './homepage.css';

type BusinessHoursMode = 'trial' | 'auto';
const businessHoursMode: BusinessHoursMode = 'trial';

function HomeBusinessHours({ mode }: { mode: BusinessHoursMode }) {
  if (mode === 'auto') return <NextBusinessDate />;
  return <>
    試營運規劃中
    <span className="home2-trial-detail">正式營業時間請留意最新公告</span>
  </>;
}

export function HomePage() {
  return <>
    <section className="home2-hero" data-home-scene="hero" aria-labelledby="home-title">
      <div className="home2-garden" data-home-part="hero-image" role="img" aria-label="紅燈籠照亮木廊與窗邊的榻榻米座席" />
      <div className="home2-hero-content" data-home-part="hero-copy">
        <h1 id="home-title" className="home2-emblem"><img className="home2-emblem-circle" src="/brand/ozi-logo.png" alt="" width="256" height="256" /><img className="home2-vertical" src="/brand/ozi-brand-vertical.png" alt="朧月館" width="500" height="1000" /></h1>
        <div className="home2-visit"><p className="home2-slogan">月色深處，留一席給你</p><dl><div><dt>營業時間</dt><dd><HomeBusinessHours mode={businessHoursMode} /></dd></div><div><dt>地址</dt><dd>鳳凰 穹頂皓天<br />7-52</dd></div></dl></div>
      </div>
    </section>
    <div className="home2-reading-space">
    <section className="home2-about" data-home-scene="about" aria-labelledby="home-about-title">
      <figure className="home2-room" data-home-part="about-image"><img src="/design/home-round-window.webp" alt="朱牆圓窗映出綠意，木桌上點著櫻花紋紅燈籠" loading="lazy" /></figure>
      <div className="home2-about-copy"><h2 id="home-about-title" data-home-part="about-title">關於本院</h2><div data-home-part="about-body"><p>月隱朧夜，燈映歸人；朧月院是以日式風雅為名的高級陪伴型 RP 會所，邀你在喧囂之外卸下俗事。願每一次茶敘、談心與相遇，都能化作屬於你的靜謐美好。</p><Link className="home2-link" to="/about"><span>走進朧月館</span><span aria-hidden="true">→</span></Link></div></div>
    </section>
    <section className="home2-news" data-home-scene="news" aria-labelledby="home-news-title">
      <div data-home-part="news-title"><h2 id="home-news-title" data-home-ink>最新公告</h2></div>
      <div className="home2-news-copy" data-home-part="news-body"><div data-home-ink><h3>下一場月下相聚，正在準備中</h3><p>日式風雅陪伴型 RP 會所「朧月院」即將迎來試營運日，誠邀諸位來客踏入靜謐之境。</p></div></div>
    </section>
    <FeaturedStaff />
    </div>
  </>;
}
