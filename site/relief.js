import { X, Z } from './geology.js';
import { delta } from './world.js';

// Interpolate a continuous relief from 24 observations around each landing.
// Each family occupies a fixed sixth of a circle. Adjacent samples merge,
// including across the two joins in the walking map.
export function relief(rooms) {
  const grid = new Float32Array(X * Z);
  for (const room of rooms) {
    room.shifts.forEach((value, j) => {
      const a = (Math.PI * 2 * j) / room.shifts.length;
      const x = room.x + Math.cos(a) * 12,
        z = room.z + Math.sin(a) * 12;
      const amplitude = Math.log1p(32 * value);
      for (let v = Math.floor(z) - 27; v <= z + 27; v++)
        for (let u = Math.floor(x) - 27; u <= x + 27; u++) {
          const d = (x - u) ** 2 + (z - v) ** 2;
          grid[((v + Z) % Z) * X + ((u + X) % X)] += amplitude * Math.exp(-d / 145);
        }
    });
  }
  const paper = document.createElement('canvas');
  paper.width = X * 4;
  paper.height = Z * 4;
  const c = paper.getContext('2d');
  c.scale(4, 4);
  const step = 1.45;
  for (let h = step; h < 40; h += step) {
    c.beginPath();
    for (let v = 0; v < Z; v++)
      for (let u = 0; u < X; u++) {
        const x = (u + 1) % X,
          z = (v + 1) % Z;
        const a = grid[v * X + u],
          b = grid[v * X + x],
          e = grid[z * X + x],
          f = grid[z * X + u];
        let start = true;
        function crossing(i, j) {
          if (start) c.moveTo(i, j);
          else c.lineTo(i, j);
          start = !start;
        }
        if (a > h !== b > h) crossing(u + (h - a) / (b - a), v);
        if (b > h !== e > h) crossing(u + 1, v + (h - b) / (e - b));
        if (e > h !== f > h) crossing(u + (h - f) / (e - f), v + 1);
        if (f > h !== a > h) crossing(u, v + (h - a) / (f - a));
      }
    const major = Math.round(h / step) % 4 === 1;
    c.strokeStyle = major ? '#979797' : '#656565';
    c.lineWidth = major ? 0.48 : 0.26;
    c.stroke();
  }
  return (ctx, x, z, kx, ky, angle, local) => {
    ctx.save();
    ctx.scale(kx, -ky);
    ctx.rotate(angle);
    const ox = delta(x - X / 2, X) + X / 2,
      oz = delta(z - Z / 2, Z) + Z / 2;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const u = X * i - ox,
          v = Z * j - oz;
        if (local && (u > 95 || v > 95 || u + X < -95 || v + Z < -95)) continue;
        ctx.drawImage(paper, u, v, X, Z);
      }
    ctx.restore();
  };
}
