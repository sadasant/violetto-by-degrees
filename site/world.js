export const clamp = (x) => Math.max(0, Math.min(1, x));
export const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const mix = (a, b, t) => a + (b - a) * t;
export const delta = (v, period) => v - period * Math.floor(v / period + 0.5);
export function exits(room, dir) {
  return room.edges.filter((e) => e.dir === dir).sort((a, b) => a.side - b.side);
}

// Water follows total bytes. Each stone fills only when its own pack is saved.
export function memory({ sizes, all }, state) {
  const total = [...sizes.values()].reduce((a, b) => a + b, 0);
  let first = true,
    target = 0,
    value = 0;
  function refresh() {
    let bytes = 0;
    for (const id of state.saved) bytes += sizes.get(id);
    target = bytes / total;
    for (const p of all) {
      p.here = state.saved.has(p.id);
      if (first) p.value = Number(p.here);
    }
    if (first) value = target;
    first = false;
  }
  function animate(dt) {
    let moving = false;
    const speed = 1 - Math.exp(-dt * 2.55);
    function tick(v, t) {
      if (Math.abs(v - t) < 0.0003) return t;
      moving = true;
      return mix(v, t, speed);
    }
    value = tick(value, target);
    for (const p of all) p.value = tick(p.value, Number(p.here));
    return moving;
  }
  return {
    refresh,
    animate,
    get fraction() {
      return value;
    },
  };
}
