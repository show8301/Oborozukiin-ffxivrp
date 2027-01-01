import type { PersonalService, ExtraService } from './services';
import type { ManagedMenu } from './menu';
export const SERVERS = ['伊弗利特','利維坦','迦樓羅','泰坦','鳳凰','巴哈姆特','澳丁'] as const;
export type Server = typeof SERVERS[number];
export type Customer = {id:string;characterName:string;server:Server;hideRanking:boolean;version:number};
export type LineInput = {menuItemId:string|null;personalServiceId?:string|null;staffId:string|null;quantity:number};
export type OrderLine = LineInput & {name:string;unitPrice:number;isAppointment:boolean;unitMinutes:number|null;unitLabel?:string;staffName:string|null};
export type OrderStatus = 'OPEN'|'COMPLETED'|'CANCELLED'|'VOIDED';
export const SEAT_FEE = 30_000;
export type ChargeKind = 'SEAT' | 'MINIMUM';
export function chargeLabel(kind?:ChargeKind){return kind==='SEAT'?'席料':'補低消差額';}
export function canCheckout(order:Order){
  return order.lines.length>0 || (order.chargeKind==='SEAT' && order.minimumCharge===SEAT_FEE);
}
export type VoidRequest = {
  id:string; reason:string; requestedAt:number;
  decision:'APPROVED'|'REJECTED'|null; reviewReason:string|null; reviewedAt:number|null;
};
export type Order = {voidRequests?:VoidRequest[];id:string;customerId:string;customer:Pick<Customer,'characterName'|'server'>;scheduleId:string;schedule:{businessDate:string;startsAt:number;endsAt:number};status:OrderStatus;lines:OrderLine[];note:string;total:number;chargeKind?:ChargeKind;minimumCharge?:number;version:number;createdAt:number;completedAt:number|null;createdBy:string;completedBy:string|null;voidReason:string|null};
export type PosCatalog = ManagedMenu & {serviceCategoryId?:string|null;staff:{id:string;nickname:string;position:string;version?:number;rpLevels?:string[];offerings?:ExtraService[];personalServices?:(PersonalService&{version?:number})[]}[];schedules:{id:string;businessDate:string;startsAt:number;endsAt:number}[];orderSchedules:{id:string;businessDate:string;startsAt:number;endsAt:number}[];currentScheduleId:string|null};
export type CheckoutCheck = {order:Order;changes:{menuItemId:string|null;personalServiceId?:string|null;name:string;oldPrice:number;newPrice:number|null;reason:string}[];token:string;updatedLines:OrderLine[];updatedTotal:number};
export function lineKey(line:Omit<LineInput,'quantity'>){return (line.personalServiceId?'PERSONAL:'+line.personalServiceId:'MENU:'+line.menuItemId)+':'+(line.staffId??'');}
export function safeTotal(lines:{quantity:number;unitPrice:number}[]) {
  let total=0;
  for(const l of lines){const amount=l.quantity*l.unitPrice;if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(total+amount))throw new RangeError('金額超過安全整數範圍');total+=amount;}
  return total;
}
export function checkoutText(order:Order){return [`朧月館 ${order.id}`,`${order.customer.characterName}＠${order.customer.server}`,...order.lines.map(l=>`${l.name}${l.staffName?'／'+l.staffName:''} ×${l.quantity}：${(l.quantity*l.unitPrice).toLocaleString('zh-TW')} Gil`),...(order.minimumCharge?[`${chargeLabel(order.chargeKind)}：${order.minimumCharge.toLocaleString('zh-TW')} Gil`]:[]),`合計 ${order.total.toLocaleString('zh-TW')} Gil`,...(order.note?[`備註：${order.note}`]:[])].join('\n');}

export type OrderSummary = Pick<Order,'id'|'customer'|'scheduleId'|'schedule'|'status'|'total'>;
export type OrderList = {orders:OrderSummary[];hasMore:boolean};
