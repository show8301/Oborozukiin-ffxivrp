import { useRef, useState } from 'react';
import { api, jsonRequest, message } from '../api';
import { Feedback } from '../../components/ui/feedback';

import { generateTemporaryPassword } from './generate-password';
export function CreateAccountForm({children,onBusy,onCreated}:{children:React.ReactNode;onBusy:(busy:boolean)=>void;onCreated:()=>Promise<void>}) {
  const [password,setPassword]=useState(generateTemporaryPassword),[created,setCreated]=useState(false),[busy,setBusy]=useState(false),[problem,setProblem]=useState(''),[notice,setNotice]=useState('');
  const lock=useRef(false),input=useRef<HTMLInputElement>(null);
  return <form className="staff-form" onSubmit={async event=>{
    event.preventDefault();if(lock.current||created)return;lock.current=true;setBusy(true);onBusy(true);setProblem('');
    const data=new FormData(event.currentTarget);
    try {
      await api('/admin/users',jsonRequest('POST',{username:String(data.get('username')??''),password,roles:data.getAll('roles'),staffId:String(data.get('staffId')??'')||null}));
      setCreated(true);setNotice('帳號已建立，請複製本次暫時密碼；關閉後無法讀回。');
      try{await onCreated();}catch{setProblem('帳號已建立，但列表重新讀取失敗；請關閉後重新讀取，勿重複建立。');}
    }catch(error){setProblem(message(error));}finally{lock.current=false;setBusy(false);onBusy(false);}
  }}>
    <fieldset disabled={busy||created}>{children}</fieldset>
    <section className="temporary-password-panel" aria-label="暫時密碼操作"><div className="temporary-password-heading"><h3>交付本人登入</h3><span>{created?'✓ 帳號已建立':'尚未建立'}</span></div><p>{created?'以下是本次建立實際使用的密碼，仍可複製；請於關閉前完成交付。':'自動產生 16 字英數密碼。建立前可重新產生，首次登入須修改。'}</p>
    <label>本次暫時密碼<input ref={input} readOnly value={password} autoComplete="off" spellCheck={false} onFocus={event=>event.currentTarget.select()}/></label>
    <div className="temporary-password-actions"><button type="button" onClick={()=>{void navigator.clipboard?.writeText(password).then(()=>setNotice('已複製暫時密碼。')).catch(()=>{input.current?.focus();input.current?.select();setNotice('複製失敗，請手動複製已選取的暫時密碼。');});if(!navigator.clipboard){input.current?.focus();input.current?.select();setNotice('瀏覽器不支援複製，請手動複製已選取的暫時密碼。');}}}>複製</button> <button type="button" disabled={busy||created} onClick={()=>{setPassword(generateTemporaryPassword());setNotice('已重新產生，尚未建立帳號。');}}>重新產生</button></div>
    <p className="temporary-password-help">關閉視窗即清除，之後無法讀回。複製失敗時可直接選取上方文字。</p></section>
    {!created&&<button className="portal-primary" disabled={busy}>{busy?'建立中…':'建立帳號'}</button>}
    {notice&&<Feedback kind="success">{notice}</Feedback>}{problem&&<Feedback kind="error">{problem}</Feedback>}
  </form>;
}
