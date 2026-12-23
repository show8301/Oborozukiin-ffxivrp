import { Feedback } from '../../components/ui/feedback';
import { POSITION_NAMES } from '../../../shared/payroll';
import { useEffect,useLayoutEffect,useRef,useState,type SyntheticEvent } from 'react';
import { Link,useLocation } from 'react-router';
import { api,message } from '../api';
import type { Profile } from './public-pages';
import { imageUrl,rpNames } from './public-pages';
import { serviceNames } from '../../../shared/services';
import './design-public.css';
import { useScrollProfile } from './use-scroll-profile';
const positions = POSITION_NAMES;
// Public list already contains the complete public profile: one read, no per-person requests.
function useRoster(){
 const [profiles,setProfiles]=useState<Profile[]|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);const location=useLocation();
 useEffect(()=>{const c=new AbortController();setProfiles(null);setError('');api<Record<string,Profile[]>>('/public/staff',{signal:c.signal}).then(data=>{if(!c.signal.aborted)setProfiles(Object.values(data).flat());},e=>{if(!c.signal.aborted)setError(message(e));});return()=>c.abort();},[revision,location.key]);
 return {profiles,error,reload:()=>setRevision(v=>v+1)};
}
// Classify the loaded image without requesting metadata or changing its source.
function setPhotoOrientation(event: SyntheticEvent<HTMLImageElement>) {
 const image = event.currentTarget;
 image.dataset.orientation = image.naturalWidth > image.naturalHeight ? 'landscape' : 'portrait';
}
function Photo({profile,className,hidden=false,eager=false,unavailable=false}:{profile:Profile;className?:string;hidden?:boolean;eager?:boolean;unavailable?:boolean}) {
 const [failed,setFailed]=useState(false);
 const imageRef=useRef<HTMLImageElement>(null);
 useLayoutEffect(()=>{
  const image=imageRef.current;
  if(hidden&&image) delete image.dataset.orientation;
  else if(image?.naturalWidth) image.dataset.orientation=image.naturalWidth>image.naturalHeight?'landscape':'portrait';
 },[hidden]);
 if(!profile.avatarId||failed||unavailable) return hidden?null:<p className={(className??'')+' photo-empty'}>{profile.avatarId&&eager?'形象照暫時無法讀取':'尚無形象照'}</p>;
 return <img ref={imageRef} key={profile.avatarId} hidden={hidden} style={hidden?{display:'none'}:undefined}
  data-portrait-id={profile.id} className={hidden?undefined:className} src={imageUrl(profile.avatarId)}
  alt={profile.nickname+' 的形象照'} loading={eager?'eager':'lazy'} fetchPriority={eager?'high':undefined}
  onLoad={event=>{if(!event.currentTarget.hidden)setPhotoOrientation(event);}} onError={()=>setFailed(true)}/>;
}

function StaffAlbum({profile,hidden,leaving,waiting}:{profile:Profile;hidden:boolean;leaving:boolean;waiting:boolean}) {
 return <div className="staff-album" hidden={hidden} style={hidden?{display:'none'}:undefined} data-album-id={profile.id} data-leaving={leaving||undefined} aria-busy={leaving}>
  <h3 className="section-heading">相簿</h3>
  {waiting&&<p className="staff-album-wait" role="status">相簿讀取中…</p>}
  <div className="photo-pair" aria-hidden={leaving||undefined}>{profile.photoIds.length?profile.photoIds.map((id,index)=><figure className="album-print" key={id}>
   <img src={imageUrl(id)} alt={profile.nickname+' 的相簿照片 '+(index+1)} loading={hidden?'eager':'lazy'} fetchPriority="low" onLoad={setPhotoOrientation}/>
   <figcaption>{profile.nickname}<span>{String(index+1).padStart(2,'0')}</span></figcaption>
  </figure>):<Feedback kind="empty" title="尚無相簿照片" compact>這位店員目前沒有公開的相簿照片。</Feedback>}</div>
 </div>;
}
export function DesignStaffPage(){
 const {profiles,error,reload}=useRoster();const [selected,setSelected]=useState(''),[open,setOpen]=useState(false);const toggle=useRef<HTMLButtonElement>(null);
 const person=profiles?.find(p=>p.id===selected)??profiles?.[0];
 const choose=(id:string)=>{setSelected(id);setOpen(false);if(window.matchMedia('(max-width: 767px)').matches)toggle.current?.focus();};
 if(error)return <Feedback kind="error" title="店員資料暫時無法讀取">{error} <button onClick={reload}>重新讀取</button></Feedback>;
 if(!profiles)return <Feedback kind="loading" title="載入店員資料中…" />;
 if(!person)return <Feedback kind="empty" title="目前沒有公開的店員資料">公開介紹準備好後會在此顯示。<button onClick={reload}>重新讀取</button></Feedback>;
 function roster(mobile:boolean){return <div className="roster-groups">{[...new Set(profiles!.map(p=>p.position))].map(code=>{const label=positions[code];const group=profiles!.filter(p=>p.position===code);return group.length>0&&<section key={code}><h3>{label}</h3>{group.map(p=><button key={p.id} type="button" className={mobile?'name-plaque':'ema'+(p.nickname.length>10?' ema-long-name':'')} title={p.nickname} aria-pressed={person!.id===p.id} onClick={()=>choose(p.id)}><span>{p.nickname}</span>{person!.id===p.id&&<small className={mobile?'':'sr-only'}>已選取</small>}</button>)}</section>;})}</div>;}
 return <div className="staff-layout">
 <section className="mobile-picker" aria-label="選擇店員" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus();}}}>
 <button ref={toggle} className="roll-toggle" aria-expanded={open} aria-controls="mobile-roster" onClick={()=>setOpen(!open)}><span>{open?'收起名單':'選擇店員'}</span></button>
 <div id="mobile-roster" className="roll-list" aria-hidden={!open} inert={!open}><div className="roll-track"><div className="roll-window"><div className="roll-paper">{roster(true)}</div></div></div><div className="moving-roll" aria-hidden="true"/></div></section>
 <StaffProfile person={person} />
 <aside className="desktop-roster" aria-label="店員名單"><h2>店員名單</h2>{roster(false)}</aside></div>;
}
// Reuse the API-backed profile presentation in local visual fixtures.
export function StaffProfile({person:target}:{person:Profile}){
 const {displayed:person,settled:albumPerson,switching,waitingForPortrait,unavailablePortrait,stage,windowRef,paper}=useScrollProfile(target);
 const portraits=person.id===target.id?[person]:[person,target];
 const albums=albumPerson.id===target.id?[albumPerson]:[albumPerson,target];
 return (<article className="staff-profile" aria-labelledby="person-name"><div ref={stage} className="staff-scroll-stage" aria-busy={switching}><div ref={windowRef} className="staff-scroll-window"><div ref={paper} className="person-top" inert={switching}><span className="staff-paper-watermark" aria-hidden="true"/><figure className="person-portrait">{portraits.map(profile=><Photo key={profile.id+profile.avatarId} profile={profile} className="person-photo" hidden={profile.id!==person.id} eager unavailable={profile.id===person.id&&unavailablePortrait}/>)}</figure><div className="person-copy"><h2 id="person-name">{person.nickname}</h2><p>{person.characterName}</p><p className="person-role">{positions[person.position]}</p>{person.keywords.length>0&&<p className="person-keywords"><span>個性｜</span>{person.keywords.join('、')}</p>}<h3>個人簡介</h3><p style={{whiteSpace:'pre-wrap'}}>{person.introduction||'尚未填寫介紹'}</p></div>
 <section className="staff-scroll-services" aria-labelledby="staff-services-heading"><h3 id="staff-services-heading">服務內容</h3><div className="staff-service-tags">{[...new Set([...person.rpLevels.map(r=>rpNames[r]+' RP'),...(person.offerings??[]).map(code=>serviceNames[code]),...person.services])].map(name=><span key={name}>{name}</span>)}</div>{!person.rpLevels.length&&!person.offerings?.length&&!person.services.length&&<p className="staff-service-empty">尚未填寫服務內容。</p>}
 <h3>個人服務</h3>{person.personalServices?.length?<ul className="staff-service-list">{person.personalServices.map(service=><li key={service.id}><span className="staff-service-name">{service.name}</span><span className="staff-service-price"><span className="staff-service-amount"><strong>{service.price.toLocaleString('zh-TW')}</strong> <small>Gil</small></span><span className="staff-service-unit">／{service.unitLabel}</span></span></li>)}</ul>:<p className="staff-service-empty">目前沒有公開的個人服務。</p>}</section></div><div className="staff-switch-roller" aria-hidden="true"/></div>{waitingForPortrait&&<p className="staff-portrait-wait" role="status">形象照讀取中…</p>}</div>
 {albums.map(profile=><StaffAlbum key={profile.id} profile={profile} hidden={profile.id!==albumPerson.id} leaving={profile.id===albumPerson.id&&profile.id!==target.id} waiting={!switching&&profile.id===albumPerson.id&&profile.id!==target.id}/>)}<p className="sr-only" role="status">{switching?'正在切換店員介紹':`目前顯示${person.nickname}的介紹`}</p></article>);
}
export function FeaturedStaff(){
 const {profiles,error,reload}=useRoster();const [random]=useState(Math.random);const person=profiles?.[Math.floor(random*profiles.length)];
 return <section className={'home2-staff'+(!person?.avatarId?' home2-staff-no-photo':'')} data-home-scene="staff" aria-labelledby="featured-staff-title">
   {person?.avatarId&&<figure className="home2-staff-portrait" data-home-part="staff-image"><Photo key={person.id+person.avatarId} profile={person}/></figure>}
   <div className="home2-staff-copy"><h2 id="featured-staff-title" data-home-part="staff-title">今晚，與誰相伴</h2><div className="home2-staff-body" data-home-part="staff-body">{error?<Feedback kind="error" title="店員資料暫時無法讀取" compact>{error} <button onClick={reload}>重試</button></Feedback>:!profiles?<Feedback kind="loading" title="載入店員資料中…" />:person?<><h3>{person.nickname}</h3><p className="home2-staff-role">{positions[person.position]} · {person.characterName}</p><p className="home2-staff-intro">{person.introduction||'尚未填寫介紹'}</p></>:<Feedback kind="empty" title="目前沒有公開的店員資料" compact />}<Link className="home2-link home2-staff-link" to="/staff"><span>店員介紹</span><span aria-hidden="true">→</span></Link></div></div>
 </section>;
}
