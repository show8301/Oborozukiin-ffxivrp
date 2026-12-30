import type { DutyRoster } from '../../../shared/calendar';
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
function Photo({profile,className,hidden=false,eager=false,unavailable=false}:{profile:Pick<Profile,"id"|"nickname"|"avatarId">;className?:string;hidden?:boolean;eager?:boolean;unavailable?:boolean}) {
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
function EmaRail({profiles,person,choose,role,setRole}:{profiles:Profile[];person:Profile;choose:(id:string)=>void;role:Profile["position"];setRole:(role:Profile["position"])=>void}){
 const [leaving,setLeaving]=useState<Profile['position']>();
 const rail=useRef<HTMLDivElement>(null);
 const [edges,setEdges]=useState({left:false,right:false});
 function measure(){
  const el=rail.current;
  if(el)setEdges({left:el.scrollLeft>1,right:el.scrollLeft+el.clientWidth<el.scrollWidth-1});
 }
 useLayoutEffect(()=>{
  if(!rail.current)return;
  const el=rail.current;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastX=el.scrollLeft;
  let lastTime=performance.now();
  let frame=0, angle=0, velocity=0, target=0;
  function swing(now:number){
   const dt=Math.min(32,Math.max(0,now-lastTime))/1000;
   lastTime=now;
   velocity+=((target-angle)*290-velocity*13)*dt;
   angle+=velocity*dt;
   target*=Math.exp(-dt*22);
   if(motion.matches || Math.abs(angle)+Math.abs(velocity)+Math.abs(target)<0.04){
    angle=velocity=target=frame=0;
    el.style.removeProperty('--ema-sway');
    return;
   }
   el.style.setProperty('--ema-sway',angle+'deg');
   frame=requestAnimationFrame(swing);
  }
  function startSwing(){
   if(!frame){
    lastTime=performance.now();
    frame=requestAnimationFrame(swing);
   }
  }
  function followScroll(){
   const delta=el.scrollLeft-lastX;
   lastX=el.scrollLeft;
   if(!delta || motion.matches)return;
   target=Math.max(-7,Math.min(7,target-delta*.35));
   startSwing();
  }
  // One small impulse per gesture, even when the wheel sends inertia events.
  let lastGesture=-Infinity, direction=0;
  function nudge(dx:number,dy:number){
   if(motion.matches || el.scrollWidth>el.clientWidth || Math.abs(dx)<=Math.abs(dy))return;
   const now=performance.now();
   const sign=Math.sign(dx);
   if(now-lastGesture>180 || sign!==direction){
    velocity=-sign*95;
    startSwing();
   }
   direction=sign;
   lastGesture=now;
  }
  function wheel(event:WheelEvent){
   if(event.ctrlKey)return;
   if(event.shiftKey && !event.deltaX)nudge(event.deltaY,0);
   else nudge(event.deltaX,event.deltaY);
  }
  let touch:Touch|undefined;
  function begin(event:TouchEvent){
   touch=event.touches.length===1?event.touches[0]:undefined;
   lastGesture=-Infinity;
  }
  function move(event:TouchEvent){
   if(!touch || event.touches.length!==1)return;
   const current=event.touches[0];
   if(!current)return;
   const dx=touch.clientX-current.clientX,dy=touch.clientY-current.clientY;
   if(Math.max(Math.abs(dx),Math.abs(dy))<8)return;
   nudge(dx,dy);
   touch=undefined;
  }
  el.addEventListener('scroll',followScroll,{passive:true});
  el.addEventListener('wheel',wheel,{passive:true});
  el.addEventListener('touchstart',begin,{passive:true});
  el.addEventListener('touchmove',move,{passive:true});
  const observer=new ResizeObserver(measure);
  observer.observe(el);
  measure();
  return ()=>{
   observer.disconnect();
   el.removeEventListener('scroll',followScroll);
   el.removeEventListener('wheel',wheel);
   el.removeEventListener('touchstart',begin);
   el.removeEventListener('touchmove',move);
   cancelAnimationFrame(frame);
   el.style.removeProperty('--ema-sway');
  };
 },[role,profiles]);
 function change(code:Profile['position']){
  if(code===role)return;
  setLeaving(window.matchMedia('(prefers-reduced-motion: reduce)').matches?undefined:role);
  setRole(code);
 }
 function row(code:Profile['position'],exit:boolean){
  return <div key={code} className={'ema-row'+(exit?' departing':leaving?' arriving':'')}
   ref={exit?undefined:rail} inert={exit} aria-hidden={exit} onScroll={exit?undefined:measure}
   onAnimationEnd={e=>{if(e.animationName==='ema-settle'&&e.target===e.currentTarget.firstElementChild)setLeaving(undefined);}}>
   {profiles.filter(p=>p.position===code).map(p=>
    <button key={p.id} type="button" className="wood-tag" aria-pressed={person.id===p.id} onClick={()=>choose(p.id)}>
     <span>{p.nickname}</span>
    </button>)}
  </div>;
 }
 return <div className="ema-picker">
  <div className="role-strip" role="group" aria-label="職位">
   {[...new Set(profiles.map(p=>p.position))].map(code=>
    <button key={code} type="button" aria-pressed={role===code} onClick={()=>change(code)}>{positions[code]}</button>)}
  </div>
  <div className="ema-line" role="group" aria-label={positions[role]}>
   <div className="ema-window">{leaving&&row(leaving,true)}{row(role,false)}</div>
   {edges.left&&<button type="button" className="rail-prev" aria-label="往左查看店員" onClick={()=>rail.current?.scrollBy({left:-300})}>‹</button>}
   {edges.right&&<button type="button" className="rail-next" aria-label="往右查看店員" onClick={()=>rail.current?.scrollBy({left:300})}>›</button>}
  </div>
 </div>;
}

export function DesignStaffPage(){
 const {profiles,error,reload}=useRoster();const [selected,setSelected]=useState(''),[open,setOpen]=useState(false);const toggle=useRef<HTMLButtonElement>(null);
 const [activeRole,setActiveRole]=useState<Profile["position"]>();
 const person=profiles?.find(p=>p.id===selected)??profiles?.[0];
 const choose=(id:string)=>{setSelected(id);setOpen(false);if(window.matchMedia('(max-width: 767px)').matches)toggle.current?.focus();};
 if(error)return <Feedback kind="error" title="店員資料暫時無法讀取">{error} <button onClick={reload}>重新讀取</button></Feedback>;
 if(!profiles)return <Feedback kind="loading" title="載入店員資料中…" />;
 if(!person)return <Feedback kind="empty" title="目前沒有公開的店員資料">公開介紹準備好後會在此顯示。<button onClick={reload}>重新讀取</button></Feedback>;
 const picker=<EmaRail profiles={profiles} person={person} choose={choose} role={activeRole??person.position} setRole={setActiveRole} />;
 return <div className="staff-layout">
 <div className="desktop-picker">{picker}</div>
 <section className="mobile-picker" aria-label="選擇店員" onKeyDown={e=>{if(e.key==='Escape'){setOpen(false);toggle.current?.focus();}}}>
 <button ref={toggle} className="roll-toggle" aria-expanded={open} aria-controls="mobile-roster" onClick={()=>setOpen(!open)}><span>{open?'收起名單':'選擇店員'}</span></button>
 <div id="mobile-roster" className="roll-list" aria-hidden={!open} inert={!open}><div className="roll-track"><div className="roll-window"><div className="roll-paper">{picker}</div></div></div><div className="moving-roll" aria-hidden="true"/></div></section>
 <StaffProfile person={person} />
</div>;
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
 const {key}=useLocation();
 return <DutyPanel key={key}/>;
}

function DutyPanel(){
 const [roster,setRoster]=useState<DutyRoster>();
 const [selected,select]=useState('');
 const [displayed,display]=useState('');
 const switching=useRef(false);
 const portrait=useRef<HTMLElement>(null);
 const details=useRef<HTMLDivElement>(null);
 const [error,setError]=useState('');
 const [revision,retry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  function load(){
   setError('');
   setRoster(undefined);
   api<DutyRoster>('/public/duty',{signal:controller.signal,cache:'no-store'}).then(data=>{
    if(controller.signal.aborted)return;
    const first=data.people[Math.floor(Math.random()*data.people.length)]?.id??'';
    switching.current=false;
    select(first);
    display(first);
    setRoster(data);
   },e=>{if(!controller.signal.aborted)setError(message(e));});
  }
  function restore(event:PageTransitionEvent){if(event.persisted)retry(v=>v+1);}
  load();
  window.addEventListener('pageshow',restore);
  return ()=>{controller.abort();window.removeEventListener('pageshow',restore);};
 },[revision]);
 // Keep the outgoing profile mounted until both columns have cleared.
 const person=roster?.people.find(p=>p.id===(displayed||selected));
 useLayoutEffect(()=>{
  if(!roster||!switching.current)return;
  const photo=portrait.current?.firstElementChild;
  const copy=details.current;
  if(!photo||!copy||!photo.animate||matchMedia('(prefers-reduced-motion: reduce)').matches){
   switching.current=false;
   if(displayed!==selected)display(selected);
   return;
  }

  const leaving=displayed!==selected;
  const animate=(element:Element,x:number)=>{
   const outside={opacity:0,transform:`translateX(${x}px)`};
   const inside={opacity:1,transform:'translateX(0)'};
   return element.animate(leaving?[inside,outside]:[outside,inside],{
    duration:leaving?280:420,easing:leaving?'ease-in':'ease-out',fill:'both',
   });
  };
  const image=animate(photo,-64);
  const text=animate(copy,64);
  if(leaving)image.onfinish=()=>display(selected);
  else switching.current=false;
  return ()=>{image.onfinish=null;image.cancel();text.cancel();};
 },[roster,selected,displayed]);
 const closed=roster&&!roster.isToday;
 const rail=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const active=rail.current?.querySelector('button[aria-pressed="true"]');
  const list=rail.current;
  if(!list||!active)return;
  const item=active.getBoundingClientRect(), bounds=list.getBoundingClientRect();
  if(item.left<bounds.left+6)list.scrollLeft+=item.left-bounds.left-6;
  else if(item.right>bounds.right-6)list.scrollLeft+=item.right-bounds.right+6;
 },[selected]);

 const [edges,setEdges]=useState({start:true,end:true});
 useLayoutEffect(()=>{
  const list=rail.current;
  if(!list)return;
  const measure=()=>{
   const start=list.scrollLeft<=1, end=list.scrollLeft+list.clientWidth>=list.scrollWidth-1;
   setEdges(old=>old.start===start&&old.end===end?old:{start,end});
  };
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(list);
  list.addEventListener('scroll',measure);
  return ()=>{observer.disconnect();list.removeEventListener('scroll',measure);};
 },[roster]);

 function choose(id:string){
  if(selected===id)return;
  switching.current=true;
  select(id);
 }

 function pageRail(direction:number){
  const list=rail.current;
  if(list)list.scrollBy({left:direction*list.clientWidth*.8,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
 }

 return <section className={'home2-staff'+(!person?' home2-staff-empty':'')} data-home-scene="staff" aria-labelledby="featured-staff-title">
  <div className="duty-heading" data-home-part="staff-title">
   <h2 id="featured-staff-title">{closed?'店員介紹':'今日值班人員'}</h2>
   {closed&&<p>今日店休</p>}
  </div>
  {person&&roster&&<div className="duty-picker" data-home-part="staff-list">
   <button type="button" className="duty-arrow" aria-label="向前捲動店員名單" disabled={edges.start} onClick={()=>pageRail(-1)}>‹</button>
   <div className="duty-rail" ref={rail} role="group" aria-label="選擇店員">
    <div className="duty-track">
    {roster.people.map(p=><button key={p.id} type="button" aria-pressed={selected===p.id} onClick={()=>choose(p.id)}>
     <span className="duty-avatar" aria-hidden="true">
      {p.avatarId&&<img src={imageUrl(p.avatarId)} loading="lazy" alt="" onError={e=>{e.currentTarget.hidden=true;}}/>}
     </span>
     <span className="duty-name">{p.nickname}</span>
    </button>)}
    </div>
   </div>
   <button type="button" className="duty-arrow" aria-label="向後捲動店員名單" disabled={edges.end} onClick={()=>pageRail(1)}>›</button>
  </div>}
  <div className="home2-staff-body">
   <div data-home-part="staff-body">
    {error?<Feedback kind="error" title="值班名單暫時無法讀取" compact>{error} <button onClick={()=>retry(v=>v+1)}>重試</button></Feedback>
     :!roster?<Feedback kind="loading" title="載入值班名單中…" />
     :person?
      <div aria-live="polite" className="duty-details">
       <div ref={details} key={person.id}>
        <h3>{person.nickname}</h3>
        {person.characterName&&<p className="home2-staff-role">{person.characterName}</p>}
        {person.keywords.length>0&&<p><span>個性｜</span>{person.keywords.join('、')}</p>}
       </div>
      </div>
     :<p className="duty-unpublished" role="status">{closed?'目前尚無公開店員':'值班名單尚未公布'}</p>}
   </div>
   <Link data-home-part="staff-link" className="home2-link home2-staff-link" to="/staff"><span>店員介紹</span><span aria-hidden="true">→</span></Link>
  </div>
  {person?<figure ref={portrait} className="home2-staff-portrait" data-home-part="staff-image">
   <Photo key={person.id} profile={person}/>
  </figure>:<div className="duty-window" aria-hidden="true" data-home-part="staff-image"/>}
 </section>;
}
