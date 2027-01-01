import { lineKey } from '../../../shared/pos';
import type {BasketLine,GuestProduct,OrderingMenu} from '../../../shared/guest-order';

export type Draft={id:string;lines:BasketLine[]};
export const fresh=(lines:BasketLine[]=[]):Draft=>({id:crypto.randomUUID(),lines});
export function draftKey(menu:OrderingMenu,consumer:string){
 return ['guest-cart',menu.schedule,menu.operator,consumer].join(':');
}
export function restore(key:string):Draft{
 const stored=localStorage.getItem(key);
 if(!stored)return fresh();
 const data=JSON.parse(stored) as Draft;
 if(typeof data.id!=='string'||!/^[a-f0-9-]{36}$/.test(data.id)||!Array.isArray(data.lines)||data.lines.some(l=>!l||typeof l.name!=='string'||
  !Number.isSafeInteger(l.quantity)||l.quantity<1||!Number.isSafeInteger(l.unitPrice)||l.unitPrice<0))
  throw new Error('invalid draft');
 return data;
}
export function check(menu:OrderingMenu,line:BasketLine){
 const provider=menu.providers.find(s=>s.id===line.staffId);
 const items=line.staffId?provider?.items:menu.refreshments;
 const current=items?.find(item=>lineKey(item)===lineKey(line));
 if(!current)return {reason:'品項已下架或無法提供',current:null};
 if(provider&&provider.status!=='READY')return {reason:provider.status==='BUSY'?'店員已被預約':'店員已暫停接單',current:null};
 if(current.unitPrice!==line.unitPrice||current.name!==line.name||current.staffName!==line.staffName||current.unitLabel!==line.unitLabel)
  return {reason:'內容已調整，現價 '+current.unitPrice.toLocaleString('en-US')+' Gil／'+current.unitLabel,current};
 return null;
}
export function adjust(lines:BasketLine[],product:GuestProduct,quantity:number){
 const selected=lineKey(product);
 const other=lines.filter(l=>lineKey(l)!==selected);
 if(!quantity)return other;
 if(other.length===lines.length)return [...lines,{...product,quantity}];
 return lines.map(l=>lineKey(l)===selected?{...product,quantity}:l);
}
