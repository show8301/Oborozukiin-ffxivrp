import { POSITION_NAMES } from '../../../shared/payroll';
import { useEffect,useRef,useState } from 'react';
import { Link,useLocation } from 'react-router';
import { api,message } from '../api';
import type { Profile } from './public-pages';
import { imageUrl,rpNames } from './public-pages';
import { serviceNames } from '../../../shared/services';
import './design-public.css';
const positions = POSITION_NAMES;
// Public list already contains the complete public profile: one read, no per-person requests.
function useRoster(){
 const [profiles,setProfiles]=useState<Profile[]|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);const location=useLocation();
 useEffect(()=>{const c=new AbortController();setProfiles(null);setError('');api<Record<string,Profile[]>>('/public/staff',{signal:c.signal}).then(data=>{if(!c.signal.aborted)setProfiles(Object.values(data).flat());},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[revision,location.key]);
 return {profiles,error,reload:()=>setRevision(v=>v+1)};
}
function Photo({profile,className}:{profile:Profile;className?:string}){const [failed,setFailed]=useState(false);return profile.avatarId&&!failed?<img key={profile.avatarId} className={className} src={imageUrl(profile.avatarId)} alt={profile.nickname+' 的形象照'} loading="lazy" onError={()=>setFailed(true)}/>:<p className={className}>尚無形象照</p>;}
export function DesignStaffPage(){
 const {profiles,error,reload}=useRoster();const [selected,setSelected]=useState(''),[open,setOpen]=useState(false);const toggle=useRef<HTMLButtonElement>(null);
 const person=profiles?.find(p=>p.id===selected)??profiles?.[0];
 const choose=(id:string)=>{setSelected(id);setOpen(false);if(window.matchMedia('(max-width: 767px)').matches)toggle.current?.focus();};
 if(error)return <p role="alert">{error} <button onClick={reload}>重新讀取</button></p>;
 if(!profiles)return <p role="status">載入店員資料中…</p>;
 if(!person)return <p>目前沒有公開的店員資料。<button onClick={reload}>重新讀取</button></p>;
 function roster(mobile:boolean){return <div className="roster-groups">{[...new Set(profiles!.map(p=>p.position))].map(code=>{const label=positions[code];const group=profiles!.filter(p=>p.position===code);return group.length>0&&<section key={code}><h3>{label}</h3>{group.map(p=><button key={p.id} type="button" className={mobile?'name-plaque':'ema'} aria-pressed={person!.id===p.id} onClick={()=>choose(p.id)}><span>{p.nickname}</span>{person!.id===p.id&&<small className={mobile?'':'sr-only'}>已選取</small>}</button>)}</section>;})}</div>;}
 return <div className="staff-layout">
 <section className="mobile-picker" aria-label="選擇店員" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus();}}}>
 <button ref={toggle} className="roll-toggle" aria-expanded={open} aria-controls="mobile-roster" onClick={()=>setOpen(!open)}><span>{open?'收起名單':'選擇店員'}</span></button>
 <div id="mobile-roster" className="roll-list" aria-hidden={!open} inert={!open}><div className="roll-track"><div className="roll-window"><div className="roll-paper">{roster(true)}</div></div></div><div className="moving-roll" aria-hidden="true"/></div></section>
 <article className="staff-profile" aria-labelledby="person-name"><div className="person-top"><figure><Photo key={person.id+person.avatarId} profile={person} className="person-photo"/></figure><div><h2 id="person-name">{person.nickname}</h2><p>{person.characterName}</p><p className="person-role">{positions[person.position]}</p><h3>個人簡介</h3><p style={{whiteSpace:'pre-wrap'}}>{person.introduction||'尚未填寫介紹'}</p><p>{person.keywords.join('、')}</p>
 <section className="staff-scroll-services" aria-labelledby="staff-services-heading"><h3 id="staff-services-heading">服務內容</h3><div className="staff-service-tags">{[...new Set([...person.rpLevels.map(r=>rpNames[r]+' RP'),...(person.offerings??[]).map(code=>serviceNames[code]),...person.services])].map(name=><span key={name}>{name}</span>)}</div>{!person.rpLevels.length&&!person.offerings?.length&&!person.services.length&&<p className="staff-service-empty">尚未填寫服務內容。</p>}
 <h3>個人服務</h3>{person.personalServices?.length?<ul className="staff-service-list">{person.personalServices.map(service=><li key={service.id}><span>{service.name}</span><span className="staff-service-price"><strong>{service.price.toLocaleString('zh-TW')}</strong> <small>Gil</small><span className="staff-service-unit">／{service.unitLabel}</span></span></li>)}</ul>:<p className="staff-service-empty">目前沒有公開的個人服務。</p>}</section></div></div>
 <h3 className="section-heading">相簿</h3><div className="photo-pair">{person.photoIds.length?person.photoIds.map((id,index)=><figure className="album-print" key={id}><img src={imageUrl(id)} alt={person.nickname+' 的相簿照片 '+(index+1)} loading="lazy"/><figcaption>{person.nickname}<span>{String(index+1).padStart(2,'0')}</span></figcaption></figure>):<p>尚無相簿照片</p>}</div><p className="sr-only" role="status">目前顯示{person.nickname}的介紹</p></article>
 <aside className="desktop-roster" aria-label="店員名單"><h2>店員名單</h2>{roster(false)}</aside></div>;
}
export function FeaturedStaff(){
 const {profiles,error,reload}=useRoster();const [random]=useState(Math.random);const person=profiles?.[Math.floor(random*profiles.length)];
 return <section className="container home-staff" aria-labelledby="featured-staff-title"><div className="featured-person">{person&&<Photo key={person.id+person.avatarId} profile={person}/>}<div><p className="eyebrow" id="featured-staff-title">今夜，與誰相遇</p>{error?<p role="alert">{error} <button onClick={reload}>重試</button></p>:!profiles?<p role="status">載入店員資料中…</p>:person?<><h2>{person.nickname}</h2><p>{positions[person.position]} · {person.characterName}</p><p>{person.introduction}</p></>:<p>目前沒有公開的店員資料。</p>}</div></div><Link className="paper-button" to="/staff">店員介紹 →</Link></section>;
}
