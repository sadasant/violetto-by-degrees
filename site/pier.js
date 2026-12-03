// A mezzotint coming into the light, not a map of activations. The etched highlights
// appear before the cloud body. Only a change in saved weight bytes moves the reveal.
const canvas = document.querySelector('#elemental');
const ctx = canvas.getContext('2d');
const art = new Image();
let fraction = 0,
  original,
  rank,
  frame,
  pending;
function draw() {
  pending = false;
  if (!original) return;
  for (let i = 0; i < rank.length; i++) {
    const alpha = Math.min(1, Math.max(0, (fraction - rank[i]) * 14));
    frame.data[i * 4 + 3] = original[i * 4 + 3] * alpha;
  }
  ctx.putImageData(frame, 0, 0);
}
art.onload = () => {
  if (!ctx) return;
  const { width: w, height: h } = canvas;
  ctx.drawImage(art, 0, 0, w, h);
  frame = ctx.getImageData(0, 0, w, h);
  original = frame.data.slice();
  rank = new Float32Array(w * h);
  for (let i = 0; i < rank.length; i++) {
    const x = (i % w) / w,
      y = Math.floor(i / w) / h;
    rank[i] = 0.64 * (1 - original[i * 4] / 255) + 0.15 * (1 - x) + 0.12 * y;
  }
  draw();
};
art.src = new URL('./assets/elemental.webp', import.meta.url);
export function reveal(value) {
  if (value === fraction) return;
  fraction = value;
  if (!pending) {
    pending = true;
    requestAnimationFrame(draw);
  }
}

const motion = document.querySelector('#motion');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
function setStill(still) {
  document.body.classList.toggle('still', still);
  motion.setAttribute('aria-pressed', String(still));
  motion.textContent = still ? 'Let the water move' : 'Still the water';
}
setStill(preference.matches);
motion.hidden = false;
preference.addEventListener('change', (e) => setStill(e.matches));
motion.onclick = () => setStill(!document.body.classList.contains('still'));
