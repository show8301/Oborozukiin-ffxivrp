import { describe, expect, it } from 'vitest';
import { rotatedBounds, validEdit } from '../../src/client/features/media/geometry';
describe('edited image effective bounds', () => {
  it('accepts unchanged, free-ratio and rotated crops while rejecting blank corners', () => {
    expect(validEdit(800,600,{left:0,top:0,width:800,height:600,angle:0})).toBe(true);
    for (const angle of [-180,-37,23,180]) {
      const b=rotatedBounds(800,600,angle);
      expect(validEdit(800,600,{left:b.width/2-80,top:b.height/2-30,width:160,height:60,angle})).toBe(true);
    }
    const b=rotatedBounds(800,600,23);
    expect(validEdit(800,600,{left:0,top:0,...b,angle:23})).toBe(false);
    expect(validEdit(800,600,{left:0,top:0,width:NaN,height:5,angle:0})).toBe(false);
    expect(validEdit(800,600,{left:0,top:0,width:10,height:10,angle:181})).toBe(false);
  });
});
