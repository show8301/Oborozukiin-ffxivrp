import { Feedback } from '../../components/ui/feedback';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { MenuDialog } from '../../features/menu/menu-dialog';
import './schedule-picker.css';

type ScheduleOption = { id:string; businessDate:string; startsAt:number; endsAt:number; settlementId?:string|null };
const time = (timestamp:number) => new Date(timestamp).toLocaleString('zh-TW', { timeZone:'Asia/Taipei', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false });

// Filters the already-authorized options locally; choosing commits the same ID as the old select.
export function SchedulePicker({ schedules,value,onChange,disabled=false,label='營業場次',footer }: {
  schedules:ScheduleOption[]; value:string; onChange:(id:string)=>void; disabled?:boolean; label?:string; footer?:ReactNode;
}) {
  const [open,setOpen] = useState(false), [month,setMonth] = useState(''), [search,setSearch] = useState('');
  const current = schedules.find(schedule => schedule.id === value);
  const labelId = useId(), valueId = useId();
  const matches = schedules.filter(schedule => (!month || schedule.businessDate.startsWith(month)) &&
    `${schedule.businessDate} ${time(schedule.startsAt)} ${time(schedule.endsAt)}`.includes(search.trim()));
  return <div className="schedule-choice" onKeyDown={event => {
    // The POS picker lives inside the order-search form. Filtering must not submit it.
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault();
  }}>
    <span className="schedule-choice-label" id={labelId}>{label}</span>
    <button type="button" className="schedule-choice-trigger" disabled={disabled} aria-labelledby={`${labelId} ${valueId}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => {setMonth('');setSearch('');setOpen(true);}}>
      <span id={valueId}>{current ? <><strong>{current.businessDate}</strong><small>{time(current.startsAt)} ～ {time(current.endsAt)}{current.settlementId ? ' · 已結算' : ''}</small></> : <strong>請選擇場次</strong>}</span>
      <span className="schedule-choice-action">選擇場次</span>
    </button>
    {open && <MenuDialog title="選擇營業場次" busy={disabled} close={() => setOpen(false)} hasUnsavedChanges={false} className="schedule-choice-dialog" initialFocus="input[type=search]">
      <p className="schedule-choice-help">按月份或日期尋找場次，點選後即可查看。</p>
      <div className="schedule-choice-filters"><label>月份<input type="month" value={month} disabled={disabled} onChange={event => setMonth(event.target.value)}/></label><label>搜尋日期／時間<input type="search" placeholder="例如 2026-12 或 20:00" value={search} disabled={disabled} onChange={event => setSearch(event.target.value)}/></label><button type="button" disabled={disabled || !month && !search} onClick={() => {setMonth('');setSearch('');}}>清除篩選</button></div>
      <p className="schedule-choice-count" role="status">已載入 {schedules.length} 場 · 符合 {matches.length} 場</p>
      <ul className="schedule-choice-list" aria-label="可選營業場次">{matches.map(schedule => <li key={schedule.id}><button type="button" data-schedule-id={schedule.id} disabled={disabled} aria-pressed={schedule.id === value} onClick={() => {onChange(schedule.id);setOpen(false);}}><span><strong>{schedule.businessDate}</strong><small>{time(schedule.startsAt)} ～ {time(schedule.endsAt)}</small></span><span className="schedule-choice-state">{schedule.id === value ? '目前選取' : '選擇'}{schedule.settlementId ? ' · 已結算' : ''}</span></button></li>)}</ul>
      {!matches.length && <Feedback kind="empty" title={schedules.length ? '沒有符合的場次' : '目前沒有可選的場次'} compact>{schedules.length ? '請調整月份或日期／時間篩選條件。' : '可關閉選單，稍後再查看。'}</Feedback>}
      {footer && <div className="schedule-choice-footer"><p>找不到較早的日期？可繼續載入後再篩選。</p>{footer}</div>}
    </MenuDialog>}
  </div>;
}
