import { $, mb, network, expand, suggest, examples, halving } from './signs.js';

function difference(a, b) {
  if (!a.tokens.length || !b.tokens.length) return 'Token IDs unavailable.';
  const token = (r, i) => r.tokens[i] === undefined ? 'end' : r.tokens[i] === 151643 ? 'stop' :
    `${JSON.stringify(r.pieces[i])} (#${r.tokens[i]})`;
  for (let i = 0; i < Math.max(a.tokens.length, b.tokens.length); i++) {
    if (a.tokens[i] !== b.tokens[i]) return `First change at token ${i + 1}: ${token(a, i)} → ${token(b, i)}.`;
  }
  return a.stop === b.stop && a.text === b.text ? 'Same output, token for token.' : 'Same IDs, different text or stop.';
}

// One entry holds a control, one intervention and (optionally) the restoration. Imported
// observations are never used as the local control. The visitor must generate that afresh.
function notebook(paths, revisit) {
  const log = [], book = $('book'), list = $('runs');
  let current;
  function display(entry) {
    current = entry;
    $('page').hidden = !entry;
    if (!entry) return;
    for (const b of list.children) b.setAttribute('aria-pressed', String(log[+b.value] === entry));
    $('thought').value = entry.note;
    const { mask, before, omit, after, restored } = entry;
    $('observation').textContent = [
      `${mask}: ${before.answer}`,
      after && `Without ${omit}: ${after.answer}  ${difference(before, after)}`,
      restored && `Restored: ${restored.answer}  ${difference(before, restored)}`,
    ].filter(Boolean).join('\n');
  }
  function add(entry, imported = false) {
    const b = document.createElement('button');
    b.value = log.push(entry) - 1;
    b.textContent = `${imported ? 'File: ' : ''}${entry.question}  ╱ ${entry.mask}${entry.omit ? ` − ${entry.omit}` : ''}`;
    b.onclick = () => display(entry);
    list.prepend(b);
    list.scrollTop = 0;
    $('book-open').textContent = `My notebook (${log.length})`;
    display(entry);
  }
  $('book-open').onclick = () => {
    display(current);
    $('note-message').textContent = log.length ? '' : 'Your experiments will appear here.';
    book.showModal();
  };
  $('thought').oninput = () => { current.note = $('thought').value; };
  $('revisit').onclick = () => {
    book.close();
    revisit(current);
  };
  $('write-note').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(current, null, 2)], { type: 'application/json' }));
    a.download = `violetto-${current.mask}${current.omit ? '-' + current.omit : ''}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  $('read-note').onclick = () => $('note-file').click();
  $('note-file').onchange = async ({ target }) => {
    const file = target.files[0];
    if (!file) return;
    target.value = '';
    try {
      if (file.size > 100000) throw Error();
      const e = JSON.parse(await file.text()), path = paths.find((p) => p.mask === e.mask);
      const valid = (r) => typeof r?.text === 'string' && typeof r.answer === 'string' && typeof r.stop === 'string' &&
        Array.isArray(r.tokens) && r.tokens.length <= 16 && r.tokens.every(Number.isInteger) &&
        Array.isArray(r.pieces) && r.pieces.length === r.tokens.length && r.pieces.every((p) => typeof p === 'string');
      if (e.format !== 'violetto-route-1' || !path || path.bits !== e.bits || typeof e.question !== 'string' ||
          !e.question.trim() || e.question.length > 500 || typeof e.note !== 'string' || e.note.length > 4000 ||
          !valid(e.before) || (e.restored && !valid(e.restored)) ||
          (e.after || e.omit) && !(valid(e.after) && path.network.includes(e.omit))) throw Error();
      add(e, true);
      $('note-message').textContent = 'Imported observations haven’t been verified here.';
    } catch {
      $('note-message').textContent = 'This file isn’t a note for this version of Violetto.';
    }
  };
  return add;
}

export function explorer({ bank, routes, top, bytes, saved, openScene, caption, key, run, clearSurvey }) {
  const all = bank.groups.flatMap((g) => g.members.map(([id]) => id)),
    shared = all.filter((id) => !network(id)),
    full = { kind: 'whole model', mask: 'FULL', on: bank.order.map(network), also: [] },
    paths = [...routes, full].map((r) => {
      const network = bank.order.filter((_, j) => r.on[j]), title = r.kind[0].toUpperCase() + r.kind.slice(1);
      return { ...r, title, network, packs: [...shared, ...network] };
    }),
    cost = (r) => bytes(r.packs.filter((id) => !saved().has(id))),
    ready = () => paths.filter((r) => r.packs.every((id) => saved().has(id))),
    find = (mask) => paths.find((r) => r.mask === mask),
    question = $('question'), pack = $('pack');
  let selected, control, attempt, replay, previousStone, trial;
  const add = notebook(paths, (entry) => {
    question.value = entry.question;
    propose(entry.question, find(entry.mask), entry);
  });

  function panel(id, local = ready()) {
    $('book-open').hidden = $('explore').hidden = $('routes-open').hidden = false;
    $('routes-open').textContent = local.length ? `Routes (${local.length} ready)` : 'Routes';
    for (const name of ['origin', 'proposal', 'experiment']) $(name).hidden = id !== name;
    openScene().pin(id === 'experiment' ? pack.value : undefined, id === 'experiment' && pack.disabled);
    if (id === 'origin') {
      question.placeholder = control ? 'Ask again' : 'Ask into the dark.';
      hint();
    }
    for (const box of document.querySelectorAll('.entry, .leaf, .action')) box.scrollTop = 0;
  }
  function hint() {
    const draft = question.value.trim(), r = draft && find(suggest(expand(draft)));
    $('test').hidden = !control || !!draft;
    $('retry').hidden = !control || !!draft || !selected.retry || pack.disabled;
    $('example').hidden = !!draft || !!control;
    openScene().walk(paths, paths.indexOf(r));
    if (r) {
      const extra = cost(r);
      $('hint').textContent = `${r.title}: ${extra ? `${mb(extra)} ${saved().size ? 'more' : 'to download'}` : 'No download'}`;
    } else if (draft || !control) $('hint').textContent = '';
    else if (!$('retry').hidden) $('hint').textContent = `${selected.route.title} only`;
    else $('hint').textContent = pack.disabled ? `${selected.route.title} without ${pack.value}` : `${selected.route.title} ready here`;
  }
  function home() {
    control = attempt = replay = null;
    $('answer').hidden = true;
    panel('origin');
    caption('', '', '');
    key('', 'On the map, pale stones are saved here.');
  }

  // Browse by the cost from this device. Keep a draft intact when trying another route.
  function browse(q) {
    $('route-key').textContent = `${$('held').textContent}. ${q ? 'Keep this question and choose a route.' : 'Pick a topic for an example.'} Only missing weights count toward the download.`;
    const ranked = paths.map((r) => [r, cost(r)]).sort((a, b) => a[1] - b[1]);
    $('paths').replaceChildren(...ranked.map(([r, extra]) => {
      const b = document.createElement('button'), label = document.createElement('span'), amount = document.createElement('small');
      b.className = 'choice';
      b.value = r.mask;
      label.textContent = r.title;
      amount.textContent = extra ? `+${mb(extra)}` : 'Ready';
      b.append(label, amount);
      b.onclick = () => {
        $('routes').close();
        if (!$('experiment').hidden) question.value = q;
        if (!q) question.value = examples[r.mask] ?? examples.ADD;
        propose(q || question.value, r);
      };
      return b;
    }));
    $('routes').showModal();
  }
  $('routes-open').onclick = () => browse($('origin').hidden ? selected.q : expand(question.value.trim()));

  function propose(q, route, repeat, error = '') {
    clearSurvey();
    const match = find(suggest(q)), local = ready();
    const r = route ?? match ?? local[0] ?? find('FULL');
    const extra = cost(r), reused = bytes(r.packs) - extra;
    const nearby = local.find((p) => p.also.some(([kind]) => kind === r.kind)) ?? local[0];
    if (trial?.question !== q || trial.retry !== r) trial = null;
    selected = { q, route: r, stage: top };
    replay = repeat;
    control = attempt = null;
    $('status').textContent = error;
    $('answer').hidden = true;
    panel('proposal', local);
    openScene().walk(paths, paths.indexOf(r));
    caption('', r.title, q);
    key('', 'Brighter marks show this route on the map.');
    $('accept').textContent = extra ? `Download ${mb(extra)} & ask` : 'Ask without downloading';
    $('quote').textContent = repeat?.omit && !extra ? `Run the control before lifting ${repeat.omit}.` :
      !match && !route ? 'No topic matched your wording.' : match !== r && r.own ? 'Different topic. Results may vary.' :
      reused ? `${mb(reused)} reused` : '';
    $('storage').textContent = extra ? '670 MB temporary space, up to 19 MB setup.\nText stays local. Downloads may reveal the topic.' : '';
    $('near').hidden = !extra || !nearby;
    if (nearby) $('near').firstElementChild.textContent = nearby.title;
    $('title').dataset.toll = extra ? `+${mb(extra)}` : 'Ready here';
    $('near').onclick = () => askSaved(q, nearby, r);
    $('title').focus({ preventScroll: true });
  }
  function askSaved(q, route, retry) {
    replay = null;
    selected = { q, route, stage: top, retry };
    if (retry) $('retry').textContent = `Add ${retry.title} for ${mb(cost(retry))}`;
    openScene().walk([], -1);
    run(selected);
  }
  $('retry').onclick = () => {
    question.value = selected.q;
    propose(selected.q, selected.retry);
  };
  question.oninput = hint;
  $('example').onclick = () => { question.value = '1 + 1'; $('search').requestSubmit(); };
  $('search').onsubmit = (event) => {
    event.preventDefault();
    const q = expand(question.value.trim());
    if (!q) return question.focus();
    const route = find(suggest(q));
    // Asking already-saved questions shouldn't stop at a download confirmation.
    if (!route || cost(route)) return propose(q);
    askSaved(q, route);
  };
  $('edit').onclick = () => {
    $('status').textContent = '';
    home();
    question.focus({ preventScroll: true });
  };
  $('again').onclick = () => {
    panel('origin');
    question.focus({ preventScroll: true });
  };
  $('test').onclick = () => { panel('experiment'); pack.focus(); };
  pack.onchange = () => {
    openScene().pin(pack.value);
    $('remove').textContent = `Lift ${pack.value} & rerun`;
    $('contrast').textContent = 'Run the same question without this stone.';
    $('comparison').hidden = true;
    $('using').textContent = selected.route.title;
  };
  $('accept').onclick = () => run(selected);
  $('remove').onclick = () => run({ ...selected, omit: pack.value });
  $('restore').onclick = () => run({ ...selected, restore: true });

  function finish(q, result) {
    if (!result) {
      if (!question.value) question.value = q.q;
      return propose(q.q, q.route, replay, $('status').textContent);
    }
    question.value = '';
    const r = q.route;
    const pair = r.mask === 'MUL2' && halving.includes(q.q);
    const entry = { format: 'violetto-route-1', mask: r.mask, bits: r.bits, question: q.q, note: replay?.note ?? '' };
    if (q.omit) {
      previousStone = q.omit;
      attempt = { ...entry, before: control, omit: q.omit, after: result };
      add(attempt);
    } else if (q.restore) {
      attempt.restored = result;
    } else {
      control = result;
      add({ ...entry, before: control });
      pack.replaceChildren(...r.network.map((id) => new Option(`${id}  ${{ a: 'attention', d: 'shared', f: 'channels' }[id[0]]}`, id)));
      const prefer = replay?.omit ?? (pair ? 'a36' : previousStone ?? 'a36');
      if (r.network.includes(prefer)) pack.value = prefer;
    }
    const compare = (answer, label, using) => {
      const other = $('comparison');
      other.hidden = false;
      other.firstElementChild.textContent = answer;
      other.lastElementChild.textContent = label;
      $('using').textContent = using;
    };
    $('using').textContent = q.retry ? `${r.title} only` : r.title;
    if (q.retry) trial = { question: q.q, retry: q.retry, answer: result.answer, title: r.title };
    else if (q.omit) compare(control.answer, `With ${q.omit}`, `Without ${q.omit}`);
    else if (q.restore) compare(attempt.after.answer, `Without ${attempt.omit}`, `Restored ${attempt.omit}`);
    else {
      if (trial?.question === q.q && trial.retry === r) compare(trial.answer, trial.title, r.title);
      trial = null;
    }
    $('remove').textContent = `Lift ${pack.value} & rerun`;
    $('restore').textContent = `Restore ${pack.value} & rerun`;
    const target = q.omit ? (replay?.omit === q.omit && replay.after) : replay?.before;
    $('contrast').textContent = q.omit ? difference(control, result) :
      q.restore ? `Restored ${attempt.omit}. ${difference(control, result)}` :
      replay?.omit ? `Lift ${replay.omit} to repeat the experiment.` :
      pair ? 'Try lifting a36 on both halving questions.' :
      r.own ? `${r.title}: ${r.own.join('/')} in the search, ${r.fresh.join('/')} on new examples.` : 'All network stones are in use.';
    if (target) $('contrast').textContent += ` Compared with note: ${difference(target, result)}`;
    $('restore').hidden = !q.omit;
    $('remove').hidden = pack.disabled = !!q.omit;
    panel(q.omit || q.restore || replay || pair ? 'experiment' : 'origin');
    key('', 'White marks the rows read here.');
    const other = pair ? halving.find((text) => text !== q.q) : r.mask === 'MUL2' ? halving[0] :
      r.also.map(([kind]) => examples[paths.find((p) => p.kind === kind)?.mask]).find((text) => text && text !== q.q);
    $('cross').hidden = !other || !!q.omit;
    if (other) {
      $('cross').textContent = `Same stones: ${other}`;
      $('cross').onclick = () => askSaved(other, r);
    }
  }
  return {
    home, finish,
    canLift: (id) => !!control && !pack.disabled && selected.route.network.includes(id),
    select(id) { pack.value = id; pack.onchange(); $('test').onclick(); },
  };
}
