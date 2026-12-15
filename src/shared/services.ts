export const SERVICE_CODES=['RP_LIGHT','RP_MEDIUM','RP_HEAVY','PHOTO_UNSIGNED','PHOTO_SIGNED','OUTING'] as const;
export type ServiceCode=typeof SERVICE_CODES[number];
export const serviceNames:Record<ServiceCode,string>={RP_LIGHT:'輕 RP',RP_MEDIUM:'中 RP',RP_HEAVY:'重 RP',PHOTO_UNSIGNED:'拍照（無簽）',PHOTO_SIGNED:'拍照（有簽）',OUTING:'帶出場'};
export const EXTRA_SERVICES=['PHOTO_UNSIGNED','PHOTO_SIGNED','OUTING'] as const;
export type ExtraService=typeof EXTRA_SERVICES[number];
export type PersonalService={id:string;name:string;price:number;unitLabel:string};
export function canProvide(code:ServiceCode|null|undefined,rp:string[],offerings:string[]){return !!code&&(code.startsWith('RP_')?rp.includes(code.slice(3)):offerings.includes(code));}
