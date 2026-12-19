export type ImageEdit = { left: number; top: number; width: number; height: number; angle: number; basisWidth?: number; basisHeight?: number };
export function rotatedBounds(width: number, height: number, angle: number) {
  const a = angle * Math.PI / 180;
  return { width: Math.abs(width * Math.cos(a)) + Math.abs(height * Math.sin(a)), height: Math.abs(width * Math.sin(a)) + Math.abs(height * Math.cos(a)) };
}
export function validEdit(width: number, height: number, edit: ImageEdit) {
  if (!Object.values(edit).every(Number.isFinite) || edit.width < 1 || edit.height < 1 || Math.abs(edit.angle) > 180) return false;
  const b = rotatedBounds(width, height, edit.angle), a = edit.angle * Math.PI / 180;
  return [edit.left, edit.left + edit.width].every(x => [edit.top, edit.top + edit.height].every(y => {
    const dx = x - b.width / 2, dy = y - b.height / 2;
    const sx = dx * Math.cos(a) + dy * Math.sin(a) + width / 2;
    const sy = -dx * Math.sin(a) + dy * Math.cos(a) + height / 2;
    return sx >= -0.001 && sy >= -0.001 && sx <= width + 0.001 && sy <= height + 0.001;
  }));
}
