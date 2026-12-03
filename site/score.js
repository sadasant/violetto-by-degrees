// Orthographic ridge plot. The slope between two groups is a guide for the eye, not a neural edge.
const canvas = document.querySelector('#score'),
  ctx = canvas.getContext('2d');
let activity,
  blocks = new Map();
export function plate(frame, weights) {
  activity = frame;
  blocks = weights || new Map();
  draw();
}
function draw() {
  if (!ctx) return;
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    dpr = Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.scale(dpr, dpr);
  const point = (l, g, height = 0) => [
    w * (0.22 + (0.73 * g) / 25 - (0.166 * l) / 47),
    h * (0.38 + (0.46 * l) / 47 - (0.095 * g) / 25 - 0.34 * height),
  ];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (let l = 0; l < 48; l++) {
    const points = Array.from({ length: 26 }, (_, g) =>
      point(l, g, activity ? activity[26 * l + g] / 255 : 0),
    );
    ctx.beginPath();
    points.forEach(([x, y], g) => (g ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (activity) {
      ctx.lineTo(...point(l, 25));
      ctx.lineTo(...point(l, 0));
      ctx.closePath();
      ctx.fillStyle = '#121410';
      ctx.fill();
    }
    ctx.beginPath();
    points.forEach(([x, y], g) => (g ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = activity ? '#5a5c53' : '#42453d';
    ctx.lineWidth = 0.65;
    ctx.stroke();
    for (let g = 0; g < 26; g++) {
      const [x, y] = points[g];
      if (activity && g < 25) {
        const amp = Math.max(activity[26 * l + g], activity[26 * l + g + 1]) / 255;
        if (amp > 0) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(...points[g + 1]);
          ctx.lineWidth = 0.65 + amp * 0.85;
          ctx.strokeStyle = `rgba(233,231,223,${0.25 + 0.75 * amp})`;
          ctx.stroke();
        }
      } else if (!activity && blocks.has(`f${l}-${g}`)) {
        ctx.strokeStyle = blocks.get(`f${l}-${g}`) ? '#e9e7df' : '#92968a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 1.5, y);
        ctx.lineTo(x + 1.5, y);
        ctx.stroke();
      }
      if (activity?.[26 * l + g] > 0 && blocks.has(`f${l}-${g}`)) {
        const fresh = blocks.get(`f${l}-${g}`);
        ctx.fillStyle = fresh ? '#e9e7df' : '#92968a';
        ctx.beginPath();
        ctx.arc(x, y, fresh ? 1.65 : 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.font = '9px monospace';
  ctx.fillStyle = '#a09f96';
  ctx.textAlign = 'right';
  for (const l of [0, 23, 47]) {
    const [, y] = point(l, 0);
    ctx.fillText(String(l + 1).padStart(2, '0'), w * 0.05 - 3, y + 3);
  }
  ctx.textAlign = 'center';
  ctx.fillText('CHANNEL GROUP   01 — 26', w * 0.44, h * 0.94);
}
new ResizeObserver(draw).observe(canvas);
