export const POSITION_NAMES = { OWNER:'店長', DEPUTY:'副店長', MANAGER:'現場經理', FRONT_DESK:'櫃檯接待', SERVER:'服務人員', APPOINTMENT:'指名人員', PART_TIME:'兼職' } as const;
export const POSITIONS = Object.keys(POSITION_NAMES) as (keyof typeof POSITION_NAMES)[];
export type Position = keyof typeof POSITION_NAMES;
export const BASES:Record<Position,number>={OWNER:150000,DEPUTY:150000,MANAGER:100000,FRONT_DESK:90000,SERVER:80000,APPOINTMENT:70000,PART_TIME:0};
export const MANAGEMENT_POSITIONS = ['OWNER','DEPUTY','MANAGER'] as const;
export function isPayrollManager(position:string){return MANAGEMENT_POSITIONS.some(p=>p===position);}
export function safeGil(n:bigint){if(n<0n||n>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError('金額超過安全整數範圍');return Number(n);}
export function calculatePay(base:number,percent:number,publicAmount:bigint,personalAmount:bigint,count:number){
 if(!Number.isSafeInteger(base)||base<0||![60,70].includes(percent)||count<1||!Number.isSafeInteger(count)||publicAmount<0n||personalAmount<0n)throw new RangeError('薪資資料無效');
 const n=BigInt(count),den=100n*n,num=((BigInt(base)+personalAmount)*n+publicAmount)*BigInt(percent),rounded=(num+den-1n)/den;
 return {base,percent,publicAmount:publicAmount.toString(),personalAmount:personalAmount.toString(),count,numerator:num.toString(),denominator:den.toString(),gross:safeGil(rounded),roundingNumerator:(rounded*den-num).toString()};
}
export type PayCalculation=ReturnType<typeof calculatePay>;
export type PayRow=PayCalculation&{staffId:string;nickname:string;position:Position;deduction:number;net:number};
export type PayrollPreview={schedule:{id:string;businessDate:string;startsAt:number;endsAt:number;status:string};token:string;attendance:string[];attendanceConfirmed:boolean;staff:{id:string;nickname:string;position:Position;employmentStatus?:string}[];rows:PayRow[];blockers:string[];openOrders:number;unassignedStaff:string[];publicAmount:string;orders:{id:string;version:number;status:string;total:number;lines:unknown[];chargeKind?:import('./pos').ChargeKind;minimumCharge:number}[];settled:boolean};
export type PayrollEntry={settlementId:string;scheduleId:string;businessDate:string;staffId:string;nickname:string;gross:number;deduction:number;net:number;paid:number;paidAt:number|null;snapshot:PayRow};
export type PayrollQuery={manager:boolean;entries:PayrollEntry[];earned:string;deducted:string;payable:string;paid:string;unpaid:string;complete:boolean;debts:{id:string;staffId:string;nickname:string;orderId:string;amount:number;remaining:number}[]};
