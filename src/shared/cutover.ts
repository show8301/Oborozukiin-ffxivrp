export const modes=['LEGACY','DRAIN','LIVE','RECOVERY'] as const;
export type Mode=typeof modes[number];
export type Cutover={mode:Mode;revision:number;open:number;waiting:number;unpaid:number;reviews:number};
export const guestEnabled=(mode:Mode)=>mode==='LIVE'||mode==='RECOVERY';
