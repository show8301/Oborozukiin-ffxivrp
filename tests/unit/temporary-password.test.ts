import { expect,it } from 'vitest';
import { generateTemporaryPassword } from '../../src/client/features/admin/generate-password';
it('generates ephemeral 16-character alphanumeric passwords satisfying both classes',()=>{
 const samples=Array.from({length:100},generateTemporaryPassword);
 for(const value of samples){expect(value).toMatch(/^[A-Za-z0-9]{16}$/);expect(value).toMatch(/[A-Za-z]/);expect(value).toMatch(/[0-9]/);}
 expect(new Set(samples).size).toBe(100);
});
