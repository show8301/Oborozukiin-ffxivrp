import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { RECORD_SURFACE_SIZE, separateRecordSurface } from './record-surface';

const RECORD = '/design/song-player/record.webp';
const GRAMOPHONE = '/design/song-player/gramophone.webp';
const NEEDLE = '/design/song-player/needle.webp';
const categoryName = (category: string | null) => category ?? '全部';
const tone = (category: string | null, categories: readonly string[]) => category === null ? 0 : [22, -42, 48, 75, 130][categories.indexOf(category) % 5] ?? 0;

function centerSelectedRecord(track: HTMLDivElement | null) {
  const selected = track?.querySelector<HTMLElement>('[aria-pressed=true]');
  if (!track || !selected) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  track.scrollTo({
    left: selected.offsetLeft + (selected.offsetWidth - track.clientWidth) / 2,
    behavior: reduced ? 'instant' : 'smooth',
  });
}

function CategoryCoverflow({ categories, selection, onSelect }: {
  categories: readonly string[];
  selection: string | null;
  onSelect: (category: string | null) => void;
}) {
  const shelf = useRef<HTMLDivElement>(null);
  const choices = [null, ...categories];
  const selectedIndex = choices.indexOf(selection);

  useLayoutEffect(() => {
    centerSelectedRecord(shelf.current);
  }, [selection]);

  useLayoutEffect(() => {
    const track = shelf.current;
    const buttons = track?.querySelectorAll<HTMLButtonElement>('.song-record-choice');
    if (!track || !buttons?.length) return;
    let centers: number[] = [];
    let width = 1;
    let step = 1;
    let frame = 0;
    const render = () => {
      frame = 0;
      const center = track.scrollLeft + width / 2;
      buttons.forEach((button, index) => {
        const offset = Math.max(-2, Math.min(2, ((centers[index] ?? center) - center) / step));
        button.style.setProperty('--cover-angle', `${-offset * 17}deg`);
        button.style.setProperty('--cover-scale', String(1 - Math.abs(offset) * .09));
        button.style.setProperty('--cover-drop', `${Math.abs(offset) * 7}px`);
        button.style.setProperty('--cover-depth', String(200 - Math.round(Math.abs(offset) * 90)));
      });
    };
    const measure = () => {
      width = track.clientWidth;
      centers = Array.from(buttons, button => button.offsetLeft + button.offsetWidth / 2);
      step = Math.max(1, (centers[1] ?? centers[0] ?? 0) - (centers[0] ?? 0));
      if (frame) cancelAnimationFrame(frame);
      render();
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(render);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    track.addEventListener('scroll', onScroll, { passive: true });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      track.removeEventListener('scroll', onScroll);
    };
  }, [categories]);

  const selectAt = (index: number) => {
    const category = choices[index];
    if (category === selection) centerSelectedRecord(shelf.current);
    else if (category !== undefined) onSelect(category);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.song-record-choice');
    if (!button) return;
    const index = Number(button.dataset.index);
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': next = Math.max(0, index - 1); break;
      case 'ArrowRight': next = Math.min(choices.length - 1, index + 1); break;
      case 'Home': next = 0; break;
      case 'End': next = choices.length - 1; break;
      default: return;
    }
    event.preventDefault();
    shelf.current?.querySelector<HTMLButtonElement>(`[data-index="${next}"]`)?.focus({ preventScroll: true });
    selectAt(next);
  };

  return <div className="song-coverflow" role="group" aria-label="歌曲分類">
    <button type="button" className="song-cover-arrow" aria-label="上一個歌曲分類" aria-disabled={selectedIndex === 0} onClick={() => selectAt(selectedIndex - 1)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7" /></svg>
    </button>
    <div className="song-record-shelf" ref={shelf} onKeyDown={onKeyDown}>
      {choices.map((category, index) => <button key={category === null ? 'all' : 'category-' + category} type="button"
        className="song-record-choice" data-index={index} aria-pressed={selection === category} onClick={() => selectAt(index)}
        style={{ '--record-hue': `${tone(category, categories)}deg` } as CSSProperties}>
        <span className="song-choice-art" aria-hidden="true">
          <span className="song-choice-disc"><img src={RECORD} alt="" width="768" height="768" draggable={false} /><span /></span>
          <img className="song-choice-gramophone" src={GRAMOPHONE} alt="" width="256" height="256" draggable={false} />
        </span>
        <span className="song-choice-name">{categoryName(category)}</span>
      </button>)}
    </div>
    <button type="button" className="song-cover-arrow" aria-label="下一個歌曲分類" aria-disabled={selectedIndex === choices.length - 1} onClick={() => selectAt(selectedIndex + 1)}>
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7" /></svg>
    </button>
  </div>;
}

export function SongRecordPlayer({ categories, current, selection, onSelect }: {
  categories: readonly string[];
  current: string | null;
  selection: string | null;
  onSelect: (category: string | null) => void;
}) {
  const photo = useRef<HTMLImageElement>(null);
  const light = useRef<HTMLCanvasElement>(null);
  const texture = useRef<HTMLCanvasElement>(null);
  const [separated, setSeparated] = useState(false);
  useEffect(() => {
    const image = photo.current;
    if (!image) return;
    const draw = () => {
      if (image.naturalWidth && light.current && texture.current) {
        setSeparated(separateRecordSurface(image, light.current, texture.current));
      }
    };
    if (image.complete) draw();
    else image.addEventListener('load', draw, { once: true });
    return () => image.removeEventListener('load', draw);
  }, []);

  return <div className="song-record-stage">
    <CategoryCoverflow categories={categories} selection={selection} onSelect={onSelect} />
    <div className="song-record-platform">
      <div className="song-record-platter" data-separated={separated} aria-hidden="true">
        <img ref={photo} className="song-record-vinyl" src={RECORD} alt="" width="768" height="768" draggable={false} />
        <canvas ref={light} className="song-record-light" width={RECORD_SURFACE_SIZE} height={RECORD_SURFACE_SIZE} />
        <canvas ref={texture} className="song-record-texture song-record-spin" width={RECORD_SURFACE_SIZE} height={RECORD_SURFACE_SIZE} />
        <div className="song-record-center song-record-spin">
          <div key={current === null ? 'all' : 'category-' + current} className="song-record-paper" style={{ '--record-hue': `${tone(current, categories)}deg` } as CSSProperties}>
            <img src={RECORD} alt="" width="768" height="768" draggable={false} />
            <img className="song-record-seal" src="/favicon.png" alt="" width="24" height="24" draggable={false} />
          </div>
        </div>
        <img className="song-record-needle" data-lifted={selection !== current} src={NEEDLE} alt="" width="640" height="103" draggable={false} />
      </div>
      <p className="song-record-state">{categoryName(current)}</p>
    </div>
  </div>;
}
