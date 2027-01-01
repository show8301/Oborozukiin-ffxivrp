import type { LineInput } from './pos';

export type GuestProduct=Omit<LineInput,'quantity'> & {
 name:string;unitLabel:string;unitPrice:number;staffName:string|null;
};
export type BasketLine=GuestProduct & {quantity:number};
export type OrderingMenu={
 schedule:string;operator:string;
 members:{id:string;characterName:string;server:string}[];
 refreshments:GuestProduct[];
 providers:{id:string;nickname:string;status:'READY'|'BUSY'|'PAUSED';items:GuestProduct[]}[];
};
export type DutySlot={
 id:string;businessDate:string;startsAt:number;endsAt:number;
 willing:boolean;started:boolean;accepting:boolean;available:boolean;busy:boolean;version:number;
};
export type SubmissionReceipt={id:string;tickets:{id:string;total:number;service:boolean}[]};

export type BoardScene={id:string;businessDate:string;startsAt:number;stopped:boolean};
export type TicketState='PENDING'|'ACCEPTED'|'REJECTED'|'WITHDRAWN'|'CANCELLED'|'PAID'|'VOIDED';
export type TicketAction='ACCEPT'|'REJECT'|'COLLECT';
export type BoardTicket={
 id:string;state:TicketState;version:number;total:number;submittedAt:number;
 service:boolean;provider:string|null;group:string;consumer:string;operator:string;
 acceptedBy:string|null;collectedBy:string|null;acceptedAt:number|null;collectedAt:number|null;
 receipt:string|null;history:{action:string;reason:string;at:number;by:string}[];
 pending:boolean;canOperate:boolean;reason:string|null;
 lines:{name:string;quantity:number;unitPrice:number;unitLabel?:string}[];
};
export type BoardPage={isAdmin:boolean;tickets:BoardTicket[];hasMore:boolean};
export type Recallable={id:string;version:number;service:boolean;provider:string|null;consumer:string;total:number;submittedAt:number};

export type ClosingScene=BoardScene & {waiting:number;unpaid:number;seats:number};
