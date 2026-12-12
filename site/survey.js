const kinds = {
  ADD: 'Sums',
  MUL2: 'Products',
  ZERO: 'Adding zero',
  SLf: 'Comparisons',
  SEQ: 'Sequences',
  HD2: 'Halves & doubles',
};
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const largest = (a, b) => b.shift - a.shift;
const percent = (value) => `${(100 * value).toFixed(1)}%`;
export const points = (value) => `${(100 * value).toFixed(1)} points`;

export function survey(data, cut) {
  const change = cut.map((p, i) => p - data.full[i]);
  const shifts = change.map(Math.abs);
  let j = 0;
  const groups = Object.entries(data.questions)
    .map(([key, list]) => {
      const tests = list.map(([question, answer]) => {
        const i = j++;
        return {
          question,
          answer,
          before: percent(data.full[i]),
          after: percent(cut[i]),
          shift: shifts[i],
          drop: data.full[i] > cut[i],
        };
      });
      return { key, title: kinds[key], shift: mean(tests.map((t) => t.shift)), tests };
    })
    .sort(largest);
  return { groups, change, shifts, mean: mean(shifts), example: groups.flatMap((g) => g.tests).sort(largest)[0] };
}

// Compare the signed effect of a cut on corresponding questions, not just the two means.
export function distance(a, b) {
  return mean(a.change.map((v, i) => Math.abs(v - b.change[i])));
}

export function legend(p) {
  if (p.cell >= 0)
    return `${p.id} holds 128 channels that transform what layer ${p.layer} has read. The moving lines show their share of this layer’s activity.`;
  const intro = p.id[0] === 'd'
    ? `${p.id} holds the scales that the 26 channel groups share. Lifting it silences their combined output.`
    : `${p.id} lets layer ${p.layer} look back at earlier words and digits.`;
  if (p.id === 'a36')
    return `${intro} Try lifting it with the multiplication weights. Does it help with both “half of 26” and “half of 12”?`;
  const { answer, before, after, drop } = p.probe.example;
  return `${intro} Without it, the full model’s chance of answering “${answer}” ${drop ? 'fell' : 'rose'} from ${before} to ${after} on this question:`;
}

// The same profile runs across the stone. Above the datum: the score rose without it.
export function profile(container, probe) {
  const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chart.setAttribute('viewBox', '0 0 480 106');
  chart.setAttribute('aria-hidden', 'true');
  const trace = probe.change.map((v, i) => `${i * 20 + 10},${42 - 39 * Math.sign(v) * Math.sqrt(Math.abs(v))}`);
  const labels = ['Sums', 'Products', '+ zero', 'Compare', 'Series', '½ & 2×'];
  chart.innerHTML = `<path d="M0 42H480" stroke="#777" stroke-dasharray="3 4"/>
    ${labels.map((s, i) => `<text x="${40 + 80 * i}" y="100" text-anchor="middle" fill="#ccc" font-size="16">${s}</text>`).join('')}
    <polyline points="${trace.join(' ')}" fill="none" stroke="#ccc"/>
    ${trace.map((p) => `<circle transform="translate(${p})" r="2.2" fill="white"/>`).join('')}`;
  container.append(chart);
}

export function readings(container, probe) {
  for (const g of probe.groups) {
    const fold = document.createElement('details'),
      head = document.createElement('summary');
    head.textContent = g.title;
    head.style.setProperty('--shift', percent(g.shift));
    const scale = document.createElement('small');
    scale.textContent = points(g.shift);
    head.append(scale);
    fold.append(head);
    for (const t of g.tests) {
      const entry = document.createElement('p');
      entry.textContent = `${t.question}\nP(“${t.answer}”)   ${t.before} with   /   ${t.after} without`;
      fold.append(entry);
    }
    container.append(fold);
  }
}
