import { useLayoutEffect, useRef, useState } from 'react';
import { Feedback } from '../../components/ui/feedback';
import { PublicMenuLayout, SongMenuLink } from './public-menu-layout';
import { publicSongs, type PublicSong } from './public-songs';
import { SongRecordPlayer } from './song-record-player';
import { useSongScroll } from './use-song-scroll';

const categories = [...new Set(publicSongs.map(song => song.category))];
const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

type ScrollTail = { songs: readonly PublicSong[]; offset: number; viewportHeight: number };

function SongRows({ songs, onReset }: { songs: readonly PublicSong[]; onReset: () => void }) {
  return <>
    {songs.length > 0 ? <ul className="song-list" aria-label="歌曲清單">
      {songs.map(song => <li key={song.id} className="song-row">
        <span className="song-title">{song.title}</span><span className="song-artist">{song.credit}</span>
      </li>)}
    </ul> : <Feedback kind="empty" title={publicSongs.length ? '找不到符合條件的曲目' : '歌單準備中'}>
      {publicSongs.length > 0 && <button type="button" className="song-reset" onClick={onReset}>清除搜尋與分類</button>}
    </Feedback>}
  </>;
}

export function PublicSongsPage() {
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const outgoing = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [recordCategory, setRecordCategory] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [tail, setTail] = useState<ScrollTail | null>(null);

  useLayoutEffect(() => {
    const list = scroll.current;
    const old = outgoing.current;
    if (!list) return;
    if (!tail || !old) {
      list.scrollTop = 0;
      setRecordCategory(category);
      return;
    }
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finish = () => {
      setTail(null);
      setRecordCategory(category);
    };
    if (motion.matches) {
      finish();
      return;
    }
    // Preserve the old first visible row while prepending the new catalogue.
    list.scrollTo({ top: old.offsetTop + tail.offset, behavior: 'instant' });
    let idle = window.setTimeout(finish, 1000);
    const onScroll = () => {
      window.clearTimeout(idle);
      idle = window.setTimeout(finish, 120);
    };
    const onScrollEnd = () => {
      if (list.scrollTop <= 1) finish();
    };
    list.addEventListener('scroll', onScroll, { passive: true });
    list.addEventListener('scrollend', onScrollEnd);
    list.scrollTo({ top: 0, behavior: 'smooth' });
    const lowerNeedle = window.setTimeout(() => setRecordCategory(category), 200);
    const reduce = () => {
      if (!motion.matches) return;
      finish();
    };
    motion.addEventListener('change', reduce);
    return () => {
      window.clearTimeout(idle);
      window.clearTimeout(lowerNeedle);
      list.removeEventListener('scroll', onScroll);
      list.removeEventListener('scrollend', onScrollEnd);
      motion.removeEventListener('change', reduce);
    };
  }, [category, search, tail]);
  useSongScroll(root, scroll, category, search, tail !== null);
  const terms = normalize(search).trim().split(/\s+/).filter(Boolean);
  const filterSongs = (selected: string | null) => publicSongs.filter(song => {
    if (selected !== null && song.category !== selected) return false;
    const searchable = normalize(`${song.title} ${song.credit} ${song.category}`);
    return terms.every(term => searchable.includes(term));
  });
  const songs = filterSongs(category);
  const updateSearch = (value: string) => {
    setTail(null);
    setSearch(value);
  };
  const clearSearch = () => {
    searchInput.current?.focus({ preventScroll: true });
    updateSearch('');
  };
  const selectCategory = (next: string | null) => {
    if (next === category) return;
    const list = scroll.current;
    const rows = Array.from(list?.querySelectorAll<HTMLElement>('.song-row') ?? []);
    const position = list?.scrollTop ?? 0;
    const index = rows.findIndex(row => row.offsetTop + row.offsetHeight > position);
    const first = rows[index];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const oldSongs = tail ? [...songs, ...tail.songs] : songs;
    const afterVisible = rows.findIndex(row => row.offsetTop >= position + (list?.clientHeight ?? 0));
    setTail(list && first && !reduced ? {
      songs: oldSongs.slice(index, afterVisible < 0 ? undefined : afterVisible),
      offset: position - first.offsetTop,
      viewportHeight: list.clientHeight,
    } : null);
    setCategory(next);
  };
  const resetSongs = () => { clearSearch(); setCategory(null); };

  return <PublicMenuLayout title="歌單" action={<SongMenuLink returning />} className="menu-songs" rootRef={root}>
    <p className="song-request-note" data-menu-reveal>此為樂團範例歌單；僅限有現場樂團的營業日可點歌，亦可向樂手詢問歌單外曲目。</p>
    <div className="song-player">
      <SongRecordPlayer categories={categories} current={recordCategory} selection={category} onSelect={selectCategory} />
      <section className="song-catalog" aria-label="曲目清單">
        <div className="song-search">
          <label className="song-search-label" htmlFor="song-search">搜尋曲目</label>
          <div className="song-search-field">
            <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>
            <input ref={searchInput} id="song-search" type="search" value={search} placeholder="輸入歌名、演唱者或作品" onChange={event => updateSearch(event.target.value)} />
            <button type="button" onClick={clearSearch} disabled={!search}>清除</button>
          </div>
        </div>
        <div className="song-list-window">
          <div className="song-list-viewport" data-rolling={tail !== null}>
            <div className="song-list-scroll" ref={scroll} tabIndex={0} role="region" aria-label="可捲動的曲目列表">
              <div className="song-groups">
                <SongRows songs={songs} onReset={resetSongs} />
                {tail && <div ref={outgoing} className="song-list-tail" style={{ minHeight: tail.viewportHeight + Math.max(0, tail.offset) }} aria-hidden="true" inert>
                  <SongRows songs={tail.songs} onReset={resetSongs} />
                </div>}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  </PublicMenuLayout>;
}
