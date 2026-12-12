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
  const shifts = cut.map((p, i) => Math.abs(data.full[i] - p));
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
  return { groups, shifts, mean: mean(shifts), example: groups.flatMap((g) => g.tests).sort(largest)[0] };
}

export function legend(p) {
  if (p.cell >= 0)
    return `${p.id} holds 128 channels that transform what layer ${p.layer} has read. The moving lines show their share of this layer’s activity.`;
  if (p.id[0] === 'd')
    return `${p.id} combines all 26 channel groups into one update. Lifting it cuts off their contribution together.`;
  const intro = `${p.id} lets layer ${p.layer} look back at earlier words and digits.`;
  if (p.id === 'a36')
    return `${intro} With the multiplication weights, lifting it broke “half of 26” but fixed “half of 12”.`;
  const { answer, before, after, drop } = p.probe.example;
  return `${intro} Without it, the full model’s chance of answering “${answer}” ${drop ? 'fell' : 'rose'} from ${before} to ${after} on this question:`;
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
