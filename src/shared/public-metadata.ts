const site = '朧月館';
const pages = new Map<string, readonly [string, string]>([
  ['/', [site, '月隱朧夜，燈映歸人。走進日式風雅的 RP 會所，在朧月館品茶、談心，享受月下相伴的時光。']],
  ['/about', ['關於本院｜朧月館', '讀一讀朧月館的故事，了解入店須知與院內公告，為初次到訪做好準備。']],
  ['/staff', ['店員介紹｜朧月館', '翻開店員的個人掛軸，看看每位店員的個性、相簿與服務，尋找今晚想相伴的人。']],
  ['/menu', ['菜單｜朧月館', '翻閱朧月館的飲品、茶點與服務項目，為月下茶敘挑選一份心意。']],
  ['/menu/songs', ['歌單｜朧月館', '依分類瀏覽或搜尋樂團範例歌單。有現場樂團的營業日，也歡迎向樂手詢問歌單外的曲目。']],
  ['/rankings', ['排行榜｜朧月館', '月下留名。翻閱客人消費榜與店員熱門榜，感謝每一位讓朧月館燈火更加溫暖的人。']],
]);

export function publicMetadata({ pathname, origin }: URL) {
  const page = pages.get(pathname);
  if (!page) return;
  const [title, description] = page;
  const url = origin + pathname;
  const image = origin + '/brand/og-moon.jpg';
  const alt = '櫻花與紙燈籠環繞的本院正門前，置有朧月館圓形窗格標誌及字標';
  return {
    title, url,
    property: {
      'og:title': title, 'og:description': description, 'og:type': 'website',
      'og:url': url, 'og:site_name': site, 'og:locale': 'zh_TW',
      'og:image': image, 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': alt,
    },
    name: {
      description, 'twitter:card': 'summary_large_image', 'twitter:title': title,
      'twitter:description': description, 'twitter:image': image, 'twitter:image:alt': alt,
    },
  };
}
