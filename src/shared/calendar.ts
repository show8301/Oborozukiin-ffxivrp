import type { Schedule,ScheduleList } from './schedules';
export type DutyRoster = {
 date: string | null;
 isToday: boolean;
 people: { id:string; nickname:string; characterName:string; avatarId:string|null; keywords:string[] }[];
};
export type CalendarDay={date:string;schedules:Schedule[];legacy:boolean;willing:number};
export type CalendarMonth=ScheduleList&{month:string;days:CalendarDay[]};
export function calendarId(date:string){return `ca1e0000-${date.slice(0,4)}-4${date.slice(5,7)}0-8${date.slice(8,10)}0-000000000000`;}
export function dateFromCalendarId(id:string){
 const m=/^ca1e0000-(\d{4})-4(\d{2})0-8(\d{2})0-000000000000$/.exec(id);
 return m?`${m[1]}-${m[2]}-${m[3]}`:null;
}
export function defaultSchedule(date:string):Schedule {
 const startsAt=Date.parse(date+'T21:00:00+08:00');
 const weekday=new Date(date+'T00:00:00Z').getUTCDay();
 return {id:calendarId(date),businessDate:date,startsAt,endsAt:startsAt+3*3600000,responseDeadline:startsAt,status:weekday===1||weekday===4?'CANCELLED':'CONFIRMED',version:0};
}
export function monthDates(month:string){
 const start=new Date(month+'-01T00:00:00Z'),dates:string[]=[];
 for(let i=0;i<31;i++){const d=new Date(start.getTime()+i*86400000).toISOString().slice(0,10);if(!d.startsWith(month))break;dates.push(d);}
 return dates;
}
