import { describe,expect,it } from 'vitest';
import { describeRecordEvent } from '../../src/client/features/pos/record-event-details';

describe('historic record presentation',()=>{
  it('reads the real order event envelope without inventing an updated total',()=>{
    const event=describeRecordEvent({action:'VOID',actor:'合成管理者',occurred_at:Date.UTC(2026,11,20),detail_json:JSON.stringify({requestId:'trace',detail:{reason:'重開正確訂單',previous:{total:0}}})});
    expect(event.title).toBe('整筆作廢');
    expect(event.changes).toEqual(['異動前總額：0 Gil','原因：重開正確訂單']);
  });
  it('normalizes SQLite flags and shows changed customer fields',()=>{
    const event=describeRecordEvent({detail_json:JSON.stringify({before:{characterName:'舊名',hideRanking:0},after:{characterName:'新名',hideRanking:false}})},true);
    expect(event.changes).toEqual(['角色名稱：舊名 → 新名']);
    expect(describeRecordEvent({detail_json:JSON.stringify({before:{hideRanking:0},after:{hideRanking:true}})},true).changes).toEqual(['消費榜公開狀態：公開 → 不公開']);
  });
  it('keeps malformed and unknown history readable without throwing',()=>{
    expect(describeRecordEvent({action:'LEGACY',detail_json:'{'}).title).toBe('其他訂單異動');
    expect(describeRecordEvent(null).changes).toEqual([]);
  });
});
