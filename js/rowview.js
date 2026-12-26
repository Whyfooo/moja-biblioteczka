// Screens of scan.html for the photo of a whole row. Same rules as js/scanview.js: data and callbacks in, DOM out, text only through textContent.
// The rules about lines and volumes are in js/row.js.
import { project, squareToQuad } from './homography.js';
import { DESK_ZOOM, DISK_TIP, IMAGE_ONLY, bookSpine, controls, diskLink, enlarge, fingerStep, keyStep, keysHelp, messageLine, photoInput, svg } from './imageview.js';
import { FORMAT_HINT, ROW_HINT, parseFormatMm, parseRowMm } from './inputs.js';
import { FLAT, MAX_ROW, confirmLine, lineEnds, moveLine, nextLine, placeInRow, rowNeighbours } from './row.js';
import { actions, button, choice, h, screen, seriesMeta, spine } from './scanview.js';
import { volumesWord } from './volumes.js';

// ---- WHICH VOLUMES ----
/** `items` come from seriesToDo, `search(text)` returns the matching ones. */
export function rowSeriesScreen({ items, search, onPick, onBack }) {
  const input = h('input', { type: 'search', autocomplete: 'off', placeholder: 'Szukaj serii', 'aria-label': 'Szukaj serii' });
  const results = h('div');
  const render = () => {
    const found = input.value.trim() ? search(input.value) : items;
    results.replaceChildren(found.length
      ? h('ul', { class: 'choices' }, ...found.map(({ series, left, total }) => choice(() => onPick(series), spine(series), series.name, `${left} z ${total} bez zdjęcia`)))
      : h('p', { class: 'note' }, items.length ? 'Nie ma takiej serii z tomami bez zdjęcia.' : 'Wszystkie tomy mają już zdjęcia.'));
  };
  input.addEventListener('input', render);
  render();
  return screen('Zdjęcie rzędu: która seria?',
    h('p', { class: 'note' }, 'Serie z tomami bez zdjęcia grzbietu, w kolejności z regałów.'),
    h('div', { class: 'search' }, input), results, actions(button('Wróć', onBack)));
}

const REASONS = { spine: 'nie ma grubości', height: 'ma inną wysokość', alone: 'jedyny, który został' };
const VARIANTS = {
  flat: {
    name: 'Leży płasko',
    tips: ['Połóż rząd płasko, grzbietami do góry.', 'Dociśnij tomy do siebie i wyrównaj ich dolne krawędzie.', 'Zrób zdjęcie prosto z góry, bez lampy błyskowej.'],
  },
  shelf: {
    name: 'Prosto z regału',
    tips: [
      'Dosuń grzbiety do przedniej krawędzi półki.', 'Tomy mają stać pionowo, dociśnięte do siebie.',
      'Trzymaj telefon równolegle do grzbietów, na wysokości ich środka.', 'Zrób zdjęcie bez lampy błyskowej.',
      'Prawa krawędź rzędu może być stykiem z następnym tomem serii.',
    ],
  },
};
const LAST_TIP = 'Cały rząd ma być w kadrze. Nie przycinaj zdjęcia w galerii.';

/**
 * `ready` and `single` come from rowCandidates. The first ones are chosen; a tap takes a volume out of the row or puts it in. `queue` is the place of
 * the queue panel or null. `seriesVolumes` are all volumes of the series. `picked` and `setup` (see FLAT) are what was chosen before, if anything.
 * `onFile(file, volumes, setup)`, `onSingle(volume)`. `onDisk`, like `onFile`, is given when a photo can also be read from the disk; on a computer
 * (`desk`) this is the only way. Returns { element, setBusy, setMessage }.
 */
export function rowPhotoScreen({ series, ready, single = [], seriesVolumes = ready, picked: before, setup = FLAT, note, queue, desk = false, onFile, onDisk, onSingle, onBack }) {
  const chosen = new Set(before ?? ready.slice(0, MAX_ROW));
  const picked = () => ready.filter(v => chosen.has(v));
  let { variant } = setup;
  const box = isChecked => h('input', { type: 'checkbox', checked: isChecked });
  // On the shelf the next volumes of the series usually stand beside the row.
  const seams = { left: box(setup.variant !== 'shelf' || setup.seamLeft), right: box(setup.variant !== 'shelf' || setup.seamRight) };
  const setupNow = () => {
    const { left, right } = rowNeighbours(picked(), seriesVolumes), isShelf = variant === 'shelf';
    return { variant, seamLeft: isShelf && Boolean(left) && seams.left.checked, seamRight: isShelf && Boolean(right) && seams.right.checked };
  };
  const message = messageLine();
  const file = photoInput({ id: 'row-file', isCamera: !desk, onPick: photo => (desk ? onDisk : onFile)(photo, picked(), setupNow()) });
  const disk = onDisk && !desk ? diskLink('row-disk', photo => onDisk(photo, picked(), setupNow())) : null;
  const take = h('label', { for: 'row-file', class: 'btn btn-main' });
  const chips = ready.map(volume => h('button', {
    type: 'button', class: 'chip', on: {
      click: () => {
        message.textContent = '';
        if (chosen.has(volume)) chosen.delete(volume);
        else if (chosen.size < MAX_ROW) chosen.add(volume);
        else message.textContent = `Na jednym zdjęciu zmieści się najwyżej ${MAX_ROW} tomów. Najpierw odznacz inny.`;
        render();
      },
    },
  }, String(volume.volNumber)));
  const tips = h('ul', { class: 'tips' }), beside = h('div', { class: 'beside-row' });
  const tabs = Object.entries(VARIANTS).map(([key, { name }]) => h('button', { type: 'button', class: 'chip', 'data-variant': key, on: { click: () => { variant = key; render(); } } }, name));
  function render() {
    for (const tab of tabs) tab.setAttribute('aria-pressed', tab.dataset.variant === variant);
    tips.replaceChildren(...[...VARIANTS[variant].tips, ...(desk ? ['Cały rząd ma być w kadrze.', DISK_TIP] : [LAST_TIP])].map(text => h('li', {}, text)));
    const { left, right, between } = rowNeighbours(picked(), seriesVolumes), isShelf = variant === 'shelf' && chosen.size > 1;
    const seam = (input, side, volume) => h('label', { class: 'check' }, input, `Z ${side} rząd styka się z tomem ${volume.volNumber}`);
    beside.replaceChildren(...[
      isShelf && between.length > 0 && h('p', { class: 'note note-error' }, `Między nimi na regale: ${between.map(v => v.volNumber).join(', ')}. Wyjmij te tomy na czas zdjęcia.`),
      isShelf && left && seam(seams.left, 'lewej', left), isShelf && right && seam(seams.right, 'prawej', right),
    ].filter(Boolean));
    beside.hidden = !beside.hasChildNodes();
    ready.forEach((volume, i) => chips[i].setAttribute('aria-pressed', chosen.has(volume)));
    file.disabled = chosen.size < 2;
    take.classList.toggle('btn-off', file.disabled);
    if (disk) { disk[0].disabled = file.disabled; disk[1].classList.toggle('btn-off', file.disabled); }
    take.textContent = chosen.size < 2 ? 'Wybierz 2 tomy lub więcej' : `${desk ? 'Wczytaj' : 'Zrób'} zdjęcie (${chosen.size}\u00a0${volumesWord(chosen.size)})`;
  }
  render();
  const element = screen('Zdjęcie rzędu',
    h('div', { class: 'series-card' }, spine(series), h('div', { class: 'choice-text' }, h('strong', {}, series.name), h('span', {}, seriesMeta(series)))),
    note && h('p', { class: note.isError ? 'note note-error' : 'note note-ok', role: note.isError ? 'alert' : 'status' }, note.text),
    queue,
    ready.length > 0 && h('div', {},
      h('h2', {}, 'Na zdjęciu, od lewej do prawej'),
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Tomy na zdjęciu' }, ...chips)),
    ready.length > 0 && h('div', { class: 'variants', role: 'group', 'aria-label': 'Jak stoi rząd' }, ...tabs),
    ready.length > 0 && tips, ready.length > 0 && beside,
    ready.length > 0 && disk && h('div', { class: 'links' }, ...disk),
    single.length > 0 && h('div', {},
      h('h2', {}, 'Te tomy zrób osobno'),
      h('div', { class: 'links' }, ...single.map(({ volume, reason }) => button(`Tom ${volume.volNumber}: ${REASONS[reason]}`, () => onSingle(volume), 'btn-link')))),
    actions(message, button('Inna seria', onBack), ready.length > 0 && file, ready.length > 0 && take));
  return controls(element, message);
}

// ---- DIVIDING LINES ----
/** Part of the photo shown around the row, so thin volumes are as big as the screen allows. */
function regionOf(corners, photo) {
  const xs = corners.map(p => p.x), ys = corners.map(p => p.y);
  const marginX = (Math.max(...xs) - Math.min(...xs)) * 0.05, marginY = (Math.max(...ys) - Math.min(...ys)) * 0.03;
  const x = Math.max(0, Math.min(...xs) - marginX), y = Math.max(0, Math.min(...ys) - marginY);
  return { x, y, width: Math.min(photo.width, Math.max(...xs) + marginX) - x, height: Math.min(photo.height, Math.max(...ys) + marginY) - y };
}

/** A finger closer than this (points of the screen) to the current line keeps it, although thin volumes have another line nearer. */
const KEEP_CURRENT = 40;
/** A shorter move is a tap. */
const TAP = 4;
/** Where the magnifier looks: near both ends of the line. */
const LENS_PLACES = [['góra', 0.07], ['dół', 0.93]];

/**
 * Lines between volumes, one after another. Dragging anywhere near the current line moves it, a tap chooses the nearest one. "Dalej" works when
 * every line was moved or confirmed. Arrows move the current line by pixels of the photo, Tab goes to the next one and from the last one to the buttons.
 * `desk`: the layout for a computer, with bigger magnifiers. `photo` is a canvas, `lines` come from js/row.js. `onNext(lines)`, `onBack(lines)`.
 * Returns { element, setBusy, setMessage }.
 */
export function linesScreen({ series, volumes, photo, corners, lines: start, desk = false, onNext, onBack }) {
  const widths = volumes.map(v => v.spineMm), matrix = squareToQuad(corners), region = regionOf(corners, photo);
  let lines = start, current = nextLine(lines) ?? 0;

  const picture = h('canvas', { class: 'row-photo' });
  const marks = lines.map(() => svg('line', {}));
  const overlay = svg('svg', { class: 'quad-layer', viewBox: `${region.x} ${region.y} ${region.width} ${region.height}`, 'aria-hidden': 'true' },
    svg('polygon', { class: 'quad', points: corners.map(p => `${p.x},${p.y}`).join(' ') }), ...marks);
  const stage = h('div', { class: 'stage row-stage', tabindex: '0', role: 'slider', 'aria-valuemin': '0', 'aria-valuemax': '100' }, picture, overlay);
  const diamonds = lines.map(() => h('i')), numbers = volumes.map(v => h('b', {}, String(v.volNumber)));
  const scale = h('div', { class: 'row-scale', 'aria-hidden': 'true' }, ...diamonds, ...numbers);
  const lenses = LENS_PLACES.map(() => h('canvas'));
  const status = h('p', { role: 'status' }), fits = button('', () => advance());
  const message = messageLine(), next = button('Dalej', () => onNext(lines), 'btn-main');

  function advance() {
    lines = confirmLine(lines, current);
    current = nextLine(lines, current) ?? (current + 1) % lines.length;
    draw();
  }

  const shift = pixels => {
    const { x, y } = project(matrix, lines[current].at, 0.5);
    lines = moveLine(lines, widths, current, placeInRow(corners, { x: x + pixels, y }));
    draw();
  };
  /** From the finger to a line, in points of the screen. */
  const distanceTo = (index, event) => {
    const box = stage.getBoundingClientRect();
    const x = region.x + (event.clientX - box.left) / box.width * region.width, y = region.y + (event.clientY - box.top) / box.height * region.height;
    const [top, bottom] = lineEnds(corners, lines[index].at), along = Math.min(1, Math.max(0, (y - top.y) / (bottom.y - top.y)));
    return Math.abs(x - top.x - (bottom.x - top.x) * along) * box.width / region.width;
  };
  function chooseNearest(event) {
    const distances = lines.map((line, i) => distanceTo(i, event));
    current = distances.indexOf(Math.min(...distances));
    draw();
  }
  let last = null, from = null; // `from`: the finger is down, but has not moved far enough for a drag yet
  stage.addEventListener('pointerdown', event => {
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    stage.focus({ preventScroll: true });
    last = from = event;
    if (distanceTo(current, event) > KEEP_CURRENT) chooseNearest(event);
  });
  stage.addEventListener('pointermove', event => {
    if (!last || (from && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) < TAP)) return;
    const { dx } = fingerStep(last, event);
    from = null;
    last = event;
    if (dx) shift(dx * region.width / stage.clientWidth);
  });
  stage.addEventListener('pointerup', event => { if (from) chooseNearest(event); last = from = null; });
  stage.addEventListener('pointercancel', () => { last = from = null; });
  /** Also works before any line was touched, when the title has the focus. Buttons keep their own Enter and Tab. */
  function onKey(event) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key], isOnLines = event.target === stage || event.target.tagName === 'H1';
    const following = current + (event.shiftKey ? -1 : 1);
    if (direction) shift(direction * keyStep(event));
    else if (event.key === 'Enter' && isOnLines) advance();
    else if (event.key === 'Tab' && isOnLines && lines[following]) {
      current = following;
      draw();
      stage.focus({ preventScroll: true });
    } else return;
    event.preventDefault();
  }

  function draw() {
    const percent = x => `${(x - region.x) / region.width * 100}%`;
    const feet = [corners[3], ...lines.map(line => lineEnds(corners, line.at)[1]), corners[2]];
    lines.forEach((line, i) => {
      const [a, b] = lineEnds(corners, line.at), kind = `${line.state === 'auto' ? 'line-auto' : 'line-set'}${i === current ? ' line-current' : ''}`;
      for (const [name, value] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: kind })) marks[i].setAttribute(name, value);
      diamonds[i].className = kind;
      diamonds[i].style.left = percent(b.x);
    });
    numbers.forEach((number, i) => {
      number.style.left = percent((feet[i].x + feet[i + 1].x) / 2);
      number.className = i === current || i === current + 1 ? 'beside' : '';
    });
    const left = lines.filter(line => line.state === 'auto').length, isSet = lines[current].state !== 'auto';
    const between = `między ${volumes[current].volNumber} a ${volumes[current + 1].volNumber}`;
    status.replaceChildren(h('strong', {}, `Linia ${between}`), h('span', {}, `ustawione ${lines.length - left} z ${lines.length}`));
    stage.setAttribute('aria-label', `Linia ${between}. Strzałki przesuwają, Enter zatwierdza, Tab wybiera następną.`);
    stage.setAttribute('aria-valuenow', Math.round(lines[current].at * 100));
    fits.textContent = isSet ? 'Następna' : 'Pasuje';
    next.disabled = left > 0;
    lenses.forEach((lens, i) => drawLens(lens, ...LENS_PLACES[i]));
  }

  /** The seam has to be visible, so the line has a gap in the middle of the picture. */
  function drawLens(canvas, label, along) {
    if (!canvas.clientWidth) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.width = Math.round(canvas.clientWidth * ratio), height = canvas.height = Math.round(canvas.clientHeight * ratio);
    const { x, y } = project(matrix, lines[current].at, along), [top, bottom] = lineEnds(corners, lines[current].at);
    const rowWidth = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
    const zoom = desk ? DESK_ZOOM * ratio : width / (rowWidth / volumes.length * 1.7);
    const context = canvas.getContext('2d');
    context.setTransform(zoom, 0, 0, zoom, width / 2 - x * zoom, height / 2 - y * zoom);
    context.drawImage(photo, 0, 0);
    context.setTransform(1, 0, 0, 1, width / 2, height / 2);
    const slope = (bottom.x - top.x) / (bottom.y - top.y);
    for (const [color, thickness] of [['#000', 4], ['#ffd27a', 2]]) {
      context.beginPath();
      for (const [a, b] of [[-0.5, -0.2], [0.2, 0.5]]) {
        context.moveTo(a * height * slope, a * height);
        context.lineTo(b * height * slope, b * height);
      }
      context.strokeStyle = color;
      context.lineWidth = thickness * ratio;
      context.stroke();
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.font = "500 12px 'JetBrains Mono', monospace";
    context.lineWidth = 3;
    context.strokeStyle = '#000';
    context.fillStyle = '#fff';
    context.strokeText(label, 6, 16);
    context.fillText(label, 6, 16);
  }

  new ResizeObserver(() => {
    const ratio = window.devicePixelRatio || 1;
    picture.width = Math.round(stage.clientWidth * ratio);
    picture.height = Math.round(stage.clientHeight * ratio);
    const context = picture.getContext('2d');
    context.imageSmoothingQuality = 'high';
    if (picture.width) context.drawImage(photo, region.x, region.y, region.width, region.height, 0, 0, picture.width, picture.height);
    draw();
  }).observe(stage);

  const text = h('p', { class: 'note' }, `${series.name}. Przesuń linię na styk dwóch tomów.`);
  const parts = [h('div', { class: 'lenses', 'aria-hidden': 'true' }, ...lenses), h('div', { class: 'line-bar' }, status, fits)];
  const bar = actions(message, button('Popraw rogi', () => onBack(lines)), next);
  const element = desk
    ? screen('Ustaw linie podziału', h('div', { class: 'desk-photo' }, stage, scale), h('div', { class: 'desk-side' }, text, ...parts,
      keysHelp([['←', '→'], 'przesuń linię o 1 piksel zdjęcia, z Shift o 10'], [['Tab'], 'następna linia, z Shift poprzednia'], [['Enter'], 'zatwierdź i przejdź dalej']), bar))
    : screen('Ustaw linie podziału', text, h('div', {}, stage, scale), ...parts, bar);
  element.classList.add(desk ? 'screen-desk' : 'screen-fit');
  element.style.setProperty('--ratio', region.width / region.height);
  element.addEventListener('keydown', onKey);
  draw();
  return controls(element, message);
}

// ---- CUT SPINES ----
const decimal = (value, digits) => (value === null ? '–' : value.toFixed(digits).replace('.', ','));
const signed = value => (value === null ? '–' : Math.abs(value) < 0.05 ? '0,0' : `${value > 0 ? '+' : ''}${decimal(value, 1)}`);

const BASES = { shelf: 'miejsce na półce', spine: 'po grzbiecie lub szacunek' };
/** What the thicknesses from the database mean. When both kinds are in the row, the table marks the first one with a star. */
function basisText(rows) {
  const shelf = rows.filter(r => r.basis === 'shelf').length, rest = rows.length - shelf;
  return shelf && rest ? `* ${BASES.shelf} (${shelf}\u00a0${volumesWord(shelf)}), pozostałe ${BASES.spine} (${rest}\u00a0${volumesWord(rest)})` : BASES[shelf ? 'shelf' : 'spine'];
}
const isMixed = rows => new Set(rows.map(r => r.basis)).size > 1;
const focalText = focal35 => (focal35 ? `${decimal(focal35, 1).replace(',0', '')} mm, ze zdjęcia` : '26 mm, założona, bo zdjęcie jej nie podaje');

const PLACES = { inner: 'środkowy', seam: 'skrajny przy styku', edge: 'skrajny' };
const setupText = ({ variant, seamLeft, seamRight }) => [`Wariant: ${VARIANTS[variant].name.toLowerCase()}`,
  seamLeft && 'lewa krawędź to styk', seamRight && 'prawa krawędź to styk'].filter(Boolean).join(', ');

/** Text of the report for the clipboard, with columns divided by tabs. */
export function reportText(label, report) {
  return [label, setupText(report.setup), ...(report.warnings?.length ? [`uwagi do zdjęcia: ${report.warnings.map(w => w.text).join(' ')}`] : []),
    `ogniskowa: ${focalText(report.focal35)}`,
    `${report.isTyped ? 'wysokość wpisana w raporcie, nie z bazy' : 'wysokość z linijki'}: ${decimal(report.heightMm, 1)} mm`, 'tom\tmiejsce\tlinie\tspineRatio\tze zdjęcia mm\tw bazie mm\tpodstawa w bazie\tróżnica mm',
    ...report.rows.map(r => [r.volNumber, PLACES[r.place], r.isMeasured ? 'ręcznie' : 'Pasuje', decimal(r.ratio, 3),
      decimal(r.photoMm, 2), decimal(r.storedMm, 1), BASES[r.basis], decimal(r.diffMm, 2)].join('\t')),
    ...[['środkowe, ręcznie', report.inner], ['skrajne przy styku, ręcznie', report.seam], ['skrajne, ręcznie', report.edge], ['„Pasuje”', report.confirmed]]
      .map(([name, { count, diffMm }]) => `${name}: średnia różnica\t${decimal(diffMm, 2)}\ttomów: ${count}`),
    `przesunięcie po „Pasuje”: średnio, najwięcej\t${decimal(report.refined.meanMm, 2)}\t${decimal(report.refined.maxMm, 2)}\tlinii: ${report.refined.count}`,
    `cały rząd: zdjęcie, w bazie, różnica\t${decimal(report.whole.photoMm, 1)}\t${decimal(report.whole.storedMm, 1)}\t${decimal(report.whole.diffMm, 2)}`,
    ...(report.tape ? [`cały rząd: zdjęcie, miarka, różnica\t${decimal(report.whole.photoMm, 1)}\t${decimal(report.tape.mm, 1)}\t${decimal(report.tape.diffMm, 2)}\t${signed(report.tape.percent)}%`] : []),
    `wysokość z grubości w bazie, środkowe tomy\t${decimal(report.photoHeightMm, 1)}`].join('\n');
}

/**
 * Values typed only for this report: the height, when the database has none from a ruler, and the width of the row to compare with.
 * `onTyped({ heightMm, widthMm })` counts everything again, null = left empty.
 */
function typedFields(report, onTyped) {
  const one = ({ id, label, value, placeholder, parse, hint }) => {
    const input = h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder, 'aria-describedby': `${id}-error` });
    if (value) input.value = decimal(value, 1).replace(',0', '');
    const error = h('span', { id: `${id}-error`, class: 'error', role: 'alert' });
    return {
      element: h('div', { class: 'field' }, h('label', { for: id }, label), input, error),
      read() { const mm = parse(input.value); error.textContent = mm === undefined ? `Zła wartość: ${hint}.` : ''; return mm; },
    };
  };
  const height = (report.isTyped || report.heightMm === null) && one({
    id: 'report-height', label: 'Wysokość serii z linijki (mm)', value: report.isTyped && report.heightMm, placeholder: 'np. 209', parse: parseFormatMm, hint: FORMAT_HINT,
  });
  const width = one({ id: 'report-width', label: 'Szerokość rzędu z miarki (mm)', value: report.tape?.mm, placeholder: 'np. 185', parse: parseRowMm, hint: ROW_HINT });
  const submit = event => {
    event.preventDefault();
    const heightMm = height ? height.read() : null, widthMm = width.read();
    if (heightMm !== undefined && widthMm !== undefined) onTyped({ heightMm, widthMm });
  };
  return h('form', { class: 'typed', novalidate: true, on: { submit } }, height && height.element, width.element,
    h('button', { type: 'submit', id: 'report-count', class: 'btn' }, 'Policz'),
    h('p', { class: 'hint' }, `${height ? 'Obie wartości służą' : 'Szerokość służy'} tylko do tego raportu. Nie zapiszę ${height ? 'ich' : 'jej'} w bazie.`));
}

function reportTable(label, report, onTyped) {
  const row = (...cells) => h('tr', {}, ...cells.map((cell, i) => h(i ? 'td' : 'th', i ? {} : { scope: 'row' }, cell)));
  const summary = (name, value) => h('div', { class: 'kept' }, h('dt', {}, name), h('dd', {}, value));
  const group = ({ count, diffMm }) => (count ? `średnio ${signed(diffMm)} mm (${count} ${volumesWord(count)})` : 'brak pomiarów');
  const copied = h('span', { class: 'hint', role: 'status' });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(label, report));
      copied.textContent = 'Skopiowano.';
    } catch { copied.textContent = 'Nie udało się skopiować.'; }
  };
  return h('section', { class: 'report', 'aria-label': 'Pomiary ze zdjęcia' },
    h('h2', {}, 'Tryb próbny: pomiary ze zdjęcia'),
    h('p', { class: 'note' }, `${setupText(report.setup)}. Ogniskowa: ${focalText(report.focal35)}.`),
    report.warnings?.length > 0 && h('p', { class: 'note note-error' }, `Te pomiary są niepewne i ich nie zapiszę. ${report.warnings.map(w => w.text).join(' ')}`),
    onTyped && typedFields(report, onTyped),
    h('p', { class: 'note' }, `W bazie: ${basisText(report.rows)}.`),
    h('table', {},
      h('thead', {}, h('tr', {}, ...['Tom', 'spineRatio', 'zdjęcie', 'w bazie', 'różnica'].map(name => h('th', { scope: 'col' }, name)))),
      h('tbody', {}, ...report.rows.map(r =>
        row(`${r.volNumber}${r.place === 'edge' ? ' ▪' : r.place === 'seam' ? ' ▫' : ''}${r.isMeasured ? '' : ' P'}`, decimal(r.ratio, 2), decimal(r.photoMm, 1), `${isMixed(report.rows) && r.basis === 'shelf' ? '* ' : ''}${decimal(r.storedMm, 1)}`, signed(r.diffMm))))),
    h('p', { class: 'hint' }, 'Grubości w mm. ▪ skrajny tom, ▫ skrajny przy styku z następnym, P obok linii z „Pasuje” (tego spineRatio nie zapiszę).'),
    h('p', { class: 'hint' }, `Różnica to zdjęcie minus wartość w bazie.${report.rows.some(r => r.basis === 'spine') ? ' Pomiar po grzbiecie pomija zaokrąglenie okładek, więc przy nim różnica na plus nie jest błędem zdjęcia.' : ''}`),
    report.heightMm === null
      ? h('p', { class: 'note note-error' }, `Seria nie ma wysokości z linijki, więc nie policzę milimetrów. ${onTyped ? 'Wpisz ją wyżej.' : 'Wpisz ją w panelu i powtórz zdjęcie.'}`)
      : h('dl', { class: 'kept-list' },
        h('div', { class: 'report-group' }, 'Linie przesunięte ręcznie'),
        summary('Środkowe tomy', group(report.inner)), report.seam.count > 0 && summary('Skrajne przy styku', group(report.seam)), summary('Skrajne tomy', group(report.edge)),
        h('div', { class: 'report-group' }, 'Linie zatwierdzone „Pasuje”'),
        summary('Tomy obok nich', group(report.confirmed)),
        summary('Poprawka po „Pasuje”', report.refined.count ? `średnio ${decimal(report.refined.meanMm, 1)}, do ${decimal(report.refined.maxMm, 1)} mm (linii: ${report.refined.count})` : 'nie sprawdzono'),
        h('p', { class: 'hint' }, '„Pasuje” zostawia linię tam, gdzie wskazała grubość z bazy, więc różnica jest mała z założenia. Żeby sprawdzić te linie, wróć do nich i przesuń je dokładnie na styk: poprawka pokaże ich błąd.'),
        h('div', { class: 'report-group' }, 'Całość'),
        summary('Cały rząd', `${decimal(report.whole.photoMm, 1)} mm, w bazie ${decimal(report.whole.storedMm, 1)}`),
        report.tape && summary('Miarka', `${decimal(report.tape.mm, 1)} mm, zdjęcie ${signed(report.tape.diffMm)} mm (${signed(report.tape.percent)}%)`),
        summary('Wysokość z grubości w bazie', `${decimal(report.photoHeightMm, 1)} mm, linijka ${decimal(report.heightMm, 1)}`)),
    h('div', { class: 'links' }, button('Kopiuj wyniki', copy, 'btn-link'), copied));
}

/**
 * `cuts` are { src, ratio, isMeasured } in the order of `volumes`. A tap enlarges a spine, the box under it leaves it out. `report` (trial mode) comes
 * from rowReport, with `focal35` and `warnings` of the file. `recount({ heightMm, widthMm })` returns a new one for the typed values. `isOriginal`: false
 * when the file is not an original, so only the pictures will be stored. `onQueue(indexes)`. Returns { element, setBusy, setMessage }.
 */
export function cutsScreen({ series, volumes, cuts, isOriginal = true, report, recount, onBack, onQueue }) {
  const message = messageLine(), chosen = new Set(volumes.keys());
  const queue = button('', () => onQueue([...chosen].sort((a, b) => a - b)), 'btn-main');
  const render = () => { queue.textContent = `Do kolejki (${chosen.size})`; queue.disabled = !chosen.size; };
  const figures = volumes.map((volume, i) => {
    const box = h('input', { type: 'checkbox', checked: true, 'aria-label': `Zapisz zdjęcie: tom ${volume.volNumber}` });
    const figure = h('div', { class: 'cut' },
      h('button', {
        type: 'button', class: 'enlarge', 'aria-label': `Powiększ: tom ${volume.volNumber}`,
        on: { click: () => enlarge(cuts[i].src, `${series.name}, tom ${volume.volNumber}`) },
      }, bookSpine({ src: cuts[i].src, series, volume, alt: '', ratio: cuts[i].ratio })),
      h('label', {}, box, h('span', {}, String(volume.volNumber))));
    box.addEventListener('change', () => {
      if (box.checked) chosen.add(i); else chosen.delete(i);
      figure.classList.toggle('cut-out', !box.checked);
      render();
    });
    return figure;
  });
  const measured = cuts.filter(c => c.isMeasured).length;
  render();
  const place = h('div');
  const showReport = current => place.replaceChildren(reportTable(`${series.name}, tomy ${volumes.map(v => v.volNumber).join(', ')}`, current, recount && (values => {
    const { id } = document.activeElement; // the field or the button
    showReport(recount(values));
    place.querySelector(`#${id || 'report-count'}`)?.focus({ preventScroll: true });
  })));
  if (report) showReport(report);
  const element = screen('Sprawdź grzbiety',
    h('p', { class: 'note' }, 'Stuknij grzbiet, żeby go powiększyć. Odznacz ten, który się nie udał: zostanie na liście do zrobienia.'),
    h('div', { class: 'cuts' }, ...figures),
    !isOriginal ? h('p', { class: 'note note-error' }, IMAGE_ONLY) : h('p', { class: 'note' }, measured === cuts.length ? 'Proporcje zapiszę dla wszystkich tomów.'
      : `Proporcje zapiszę dla ${measured} z ${cuts.length} tomów. Pozostałe mają obok linię, której nie przesunięto.`),
    report && place,
    actions(message, button('Popraw linie', onBack), queue));
  return controls(element, message);
}
