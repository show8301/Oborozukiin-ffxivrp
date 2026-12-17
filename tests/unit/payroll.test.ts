import {expect,it} from 'vitest';
import {calculatePay} from '../../src/shared/payroll';
it('keeps rational precision, ceil only once and never add one to integers',()=>{
 expect(calculatePay(100000,70,1n,0n,3)).toMatchObject({gross:70001,numerator:'21000070',denominator:'300',roundingNumerator:'230'});
 expect(calculatePay(150000,70,300000n,200000n,3).gross).toBe(315000);
 expect(calculatePay(0,60,1n,0n,3)).toMatchObject({gross:1,roundingNumerator:'240'});
 expect(calculatePay(0,60,0n,0n,1).gross).toBe(0);
 expect(()=>calculatePay(Number.MAX_SAFE_INTEGER,70,BigInt(Number.MAX_SAFE_INTEGER),0n,1)).toThrow();
});
