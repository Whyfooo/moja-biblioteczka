// Screens of scan.html for pictures of spines. Same rules as js/scanview.js: data and callbacks in, DOM out, text only through textContent.
import { safeColor, spineWidth } from './common.js';
import { actions, button, h, screen, seriesMeta, spine } from './scanview.js';
import { moveCorner } from './spine.js';

const SVG = 'http://www.w3.org/2000/svg';
export const svg = (tag, attributes, ...children) => {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  element.append(...children);
  return element;
};

const titleOf = (series, volume) => `${series.name}, tom ${volume.volNumber}`;
const card = (series, volume) => h('div', { class: 'series-card' }, spine(series),
  h('div', { class: 'choice-text' }, h('strong', {}, titleOf(series, volume)),
    h('span', {}, [seriesMeta(series), volume.spineMm ? `grzbiet ${volume.spineMm}\u00a0mm` : 'grzbiet niezmierzony'].join(' · '))));

/** The volume as the shelf draws it: the picture, or the colored spine when there is none. `alt` describes the picture. */
export function bookSpine({ src, series, volume, alt, ratio }) {
  const box = h('div', { class: 'book-spine' });
  box.style.aspectRatio = `1 / ${ratio ?? 190 / spineWidth(volume.spineMm, series.type)}`;
  box.style.background = safeColor(series.spineColor, '#5c3d22');
  const label = h('span', {}, `${series.shortName || series.name} ${volume.volNumber}`);
  label.style.color = safeColor(series.spineTextColor, '#fff');
  box.append(label);
  if (src) box.append(h('img', { src, alt, on: { error: event => event.target.remove() } }));
  return box;
}

/** Locks the buttons and shows messages in the sticky bar. `element` is the whole screen. */
export const controls = (element, message) => ({
  element,
  setBusy(busy) { for (const control of element.querySelectorAll('button, input')) control.disabled = busy; },
  setMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle('error', isError);
  },
});
export const messageLine = () => h('p', { class: 'form-message', role: 'status' });

/** Something is being read or prepared, or it has failed (`onRetry` given). */
export const waitScreen = ({ text, onBack }) => screen('Zdjęcie grzbietu',
  h('div', { class: 'bar' }, h('span')), h('p', { class: 'status', role: 'status' }, text), actions(button('Wróć', onBack)));
export const failScreen = ({ message, onRetry, onBack }) => screen('Nie udało się',
  h('p', { class: 'note note-error', role: 'alert' }, message),
  actions(button('Wróć', onBack), onRetry && button('Spróbuj ponownie', onRetry, 'btn-main')));

// ---- TAKING A PHOTO ----
/** A hidden input for a photo: from the camera of the phone, or an existing file. A label with `for` opens it. */
export const photoInput = ({ id, isCamera, onPick }) => h('input', {
  type: 'file', accept: 'image/*', capture: isCamera ? 'environment' : null, id, class: 'visually-hidden',
  on: { change: event => { const [picked] = event.target.files; event.target.value = ''; if (picked) onPick(picked); } },
});
/** On a phone: the way to a photo that already exists, beside the main button with the camera. */
export const diskLink = (id, onDisk) => [photoInput({ id, isCamera: false, onPick: onDisk }), h('label', { for: id, class: 'btn btn-link' }, 'Wczytaj zdjęcie z pliku')];
export const DISK_TIP = 'Wczytaj oryginał z telefonu, bez przycinania i edycji. Przenieś go kablem albo przez dysk w chmurze, nie komunikatorem.';

/**
 * The file from the disk does not look like an original. `warnings` come from photoWarnings (js/exif.js), `src` is the photo.
 */
export const checkPhotoScreen = ({ src, warnings, onUse, onOther }) => screen('Sprawdź zdjęcie',
  h('p', { class: 'note' }, 'Ten plik nie wygląda na oryginał z aparatu.'),
  h('img', { class: 'thumb', src, alt: 'Wczytane zdjęcie' }),
  h('ul', { class: 'warnings warnings-list', role: 'alert' }, ...warnings.map(w => h('li', {}, w.text))),
  h('p', { class: 'note' }, 'Z takiego pliku nie da się pewnie zmierzyć grubości. ', h('strong', {}, '„Użyj mimo to” zapisze sam obraz, bez pomiaru grubości (bez spineRatio).'), ' Do pomiaru wybierz oryginał z telefonu.'),
  actions(button('Użyj mimo to', onUse), button('Wybierz inne', onOther, 'btn-main')));

/**
 * `current` is the address of the picture the volume has now, or null. `note` is { text, isError } or null. `onRemove` is given when the
 * picture can be removed; it runs only after a second tap, `removeText` says what will happen. `onDisk(file)` is given when a photo can also be
 * read from the disk. `desk`: a computer, so the disk is the only way. Returns { element, setBusy, setMessage }.
 */
export function spinePhotoScreen({ series, volume, current, note, removeText, desk = false, onFile, onDisk, onRemove, onBack }) {
  const file = photoInput({ id: 'spine-file', isCamera: !desk, onPick: desk ? onDisk : onFile });
  const keep = button('Zostaw', () => askRemoval(false));
  const question = h('div', { class: 'confirm', role: 'group', 'aria-label': 'Usuwanie zdjęcia', hidden: true },
    h('p', {}, removeText), h('div', { class: 'row' }, button('Usuń', onRemove, 'btn-danger'), keep));
  const remove = button('Usuń zdjęcie', () => askRemoval(true), 'btn-link');
  function askRemoval(isAsking) {
    question.hidden = !isAsking;
    remove.hidden = isAsking;
    (isAsking ? keep : remove).focus();
  }
  const message = messageLine();
  const element = screen('Zdjęcie grzbietu',
    card(series, volume),
    note && h('p', { class: note.isError ? 'note note-error' : 'note', role: note.isError ? 'alert' : 'status' }, note.text),
    h('div', { class: 'spine-guide' },
      bookSpine({ src: current, series, volume, alt: 'Obecne zdjęcie grzbietu' }),
      h('ul', { class: 'tips' },
        h('li', {}, 'Połóż tom grzbietem do góry, na tle w innym kolorze niż grzbiet.'),
        h('li', {}, 'Zrób zdjęcie prosto z góry, bez lampy błyskowej i odblasków.'),
        h('li', {}, 'Grzbiet ma wypełnić prawie całą długość kadru.'),
        h('li', {}, desk ? DISK_TIP : 'Nie przycinaj i nie poprawiaj zdjęcia w galerii.'))),
    (onRemove || (onDisk && !desk)) && h('div', {}, h('div', { class: 'links' }, ...(onDisk && !desk ? diskLink('spine-disk', onDisk) : []), onRemove && remove), onRemove && question),
    actions(message, button('Wróć', onBack), file, h('label', { for: 'spine-file', class: 'btn btn-main' },
      desk ? 'Wczytaj zdjęcie z dysku' : current ? 'Zrób nowe zdjęcie' : 'Zrób zdjęcie')));
  return controls(element, message);
}

// ---- CORNERS ----
const CORNER_NAMES = ['Lewy górny róg', 'Prawy górny róg', 'Prawy dolny róg', 'Lewy dolny róg'];
/** Handles stand outside the corners: on a thin spine they would cover each other and the edge. */
const HANDLE_OFFSET = 30;
const OUTWARD = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const LOUPE_SIZE = 132;

/** How far to move things after the finger went from `last` to `event`: a slow move is finer than the finger. A mouse is precise, so things follow it. */
export function fingerStep(last, event) {
  const dx = event.clientX - last.clientX, dy = event.clientY - last.clientY;
  if (event.pointerType === 'mouse') return { dx, dy };
  const speed = Math.hypot(dx, dy) / Math.max(1, event.timeStamp - last.timeStamp); // points per millisecond
  const gain = Math.min(1, Math.max(0.2, speed * 4));
  return { dx: dx * gain, dy: dy * gain };
}

/** Pixels of the photo for one press of an arrow. */
export const keyStep = event => (event.shiftKey ? 10 : 1);
/** On a computer the magnifier shows one pixel of the photo as this many points of the screen, so a step of an arrow is visible. */
export const DESK_ZOOM = 4;
export const keysHelp = (...keys) => h('dl', { class: 'keys' }, ...keys.flatMap(([names, text]) => [h('dt', {}, ...names.map(name => h('kbd', {}, name))), h('dd', {}, text)]));

/**
 * The photo with four corners to drag. `photo` is a canvas. The finger moves a corner relatively, so it never hides it, and a slow move is
 * finer than the finger: one point of the screen is several pixels of the photo.
 * `check(corners)` returns an error text or null; with an error "Dalej" is off. The text appears when the finger goes up, so it does not
 * flicker while dragging. Arrows move the chosen corner by pixels of the photo, Tab chooses the next one. `desk`: the layout for a computer, with a big
 * magnifier that is always visible. `hint` replaces the instruction about one volume. `onNext(corners)` and `onTurn(corners)` get the current corners. Returns { element, setMessage }.
 */
export function cornersScreen({ series, volume, photo, corners: start, hint, desk = false, check, onTurn, onNext, onBack }) {
  let corners = start, scale = 1, selected = 0;
  const outline = svg('polygon', { class: 'quad' });
  const leads = corners.map(() => svg('line', { class: 'lead' })); // which corner a handle belongs to
  const overlay = svg('svg', { class: 'quad-layer', 'aria-hidden': 'true' }, ...leads, outline);
  const loupe = h('canvas', { class: desk ? 'lens-big' : 'loupe', width: LOUPE_SIZE * 2, height: LOUPE_SIZE * 2, 'aria-hidden': 'true', hidden: !desk });
  const chosen = h('strong', { role: 'status' });
  const message = messageLine();
  const next = button('Dalej', () => onNext(corners), 'btn-main');
  const setMessage = text => { message.textContent = text; message.classList.add('error'); };
  function validate(isFinal) {
    const error = check(corners);
    next.disabled = Boolean(error);
    if (isFinal || !error) setMessage(error ?? '');
  }

  const set = (index, x, y) => {
    corners = moveCorner(corners, index, x, y, photo.width, photo.height);
    validate(false);
    draw();
  };

  const handles = CORNER_NAMES.map((name, index) => {
    const handle = h('button', { type: 'button', class: 'handle', 'aria-label': `${name}. Strzałki przesuwają.` }, String(index + 1));
    let last = null;
    handle.addEventListener('pointerdown', event => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      handle.focus({ preventScroll: true });
      last = event;
      drawLoupe(index);
    });
    handle.addEventListener('pointermove', event => {
      if (!last) return;
      const { dx, dy } = fingerStep(last, event);
      last = event;
      set(index, corners[index].x + dx / scale, corners[index].y + dy / scale);
      drawLoupe(index);
    });
    const end = () => { last = null; loupe.hidden = !desk; validate(true); };
    handle.addEventListener('focus', () => { selected = index; draw(); });
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('blur', end);
    return handle;
  });
  /** Also works before any corner was touched, when the title has the focus. */
  function onKey(event) {
    const isTitle = event.target.tagName === 'H1';
    if (event.key === 'Tab' && isTitle && !event.shiftKey) { event.preventDefault(); handles[1].focus(); return; } // the first one is already chosen
    const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!move) return;
    event.preventDefault();
    if (handles.includes(event.target)) selected = handles.indexOf(event.target);
    const step = keyStep(event);
    set(selected, corners[selected].x + move[0] * step, corners[selected].y + move[1] * step);
    validate(true);
    drawLoupe(selected);
  }

  photo.classList.add('corner-photo');
  const stage = h('div', { class: 'stage' }, photo, overlay, ...handles, !desk && loupe);

  function draw() {
    const width = photo.clientWidth, height = photo.clientHeight;
    if (!width) return;
    scale = width / photo.width;
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    outline.setAttribute('points', corners.map(p => `${p.x * scale},${p.y * scale}`).join(' '));
    handles.forEach((handle, i) => {
      // Pushed back inside near the edge of the photo, so a handle can always be reached.
      const place = (value, out, limit) => Math.min(limit - 20, Math.max(20, value * scale + out * HANDLE_OFFSET));
      const x = place(corners[i].x, OUTWARD[i][0], width), y = place(corners[i].y, OUTWARD[i][1], height);
      handle.style.left = `${x}px`;
      handle.style.top = `${y}px`;
      for (const [name, value] of Object.entries({ x1: x, y1: y, x2: corners[i].x * scale, y2: corners[i].y * scale })) leads[i].setAttribute(name, value);
      handle.classList.toggle('handle-current', desk && i === selected);
    });
    if (!desk) return;
    chosen.textContent = CORNER_NAMES[selected];
    const ratio = window.devicePixelRatio || 1;
    loupe.width = Math.round(loupe.clientWidth * ratio);
    loupe.height = Math.round(loupe.clientHeight * ratio);
    drawLoupe(selected);
  }

  function drawLoupe(index) {
    const { x, y } = corners[index], { width, height } = loupe;
    const zoom = desk ? DESK_ZOOM * (window.devicePixelRatio || 1) : Math.max(1.5, scale * 8); // on a phone 4 times bigger than on the screen
    const context = loupe.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    context.setTransform(zoom, 0, 0, zoom, width / 2 - x * zoom, height / 2 - y * zoom);
    context.drawImage(photo, 0, 0);
    context.beginPath();
    corners.forEach((p, i) => (i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)));
    context.closePath();
    context.lineWidth = 3 / zoom;
    context.strokeStyle = '#ffd27a';
    context.stroke();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.beginPath();
    context.arc(width / 2, height / 2, 9, 0, 7);
    context.lineWidth = 3;
    context.strokeStyle = '#fff';
    context.stroke();
    if (desk) return;
    // On the other side of the photo than the finger.
    loupe.classList.toggle('loupe-right', x * 2 < photo.width);
    loupe.classList.toggle('loupe-low', y * 2 < photo.height);
    loupe.hidden = false;
  }

  const sizes = new ResizeObserver(draw);
  sizes.observe(photo);
  if (desk) sizes.observe(loupe);
  const text = h('p', { class: 'note' }, hint ?? `${titleOf(series, volume)}. Przeciągnij uchwyty, aż linie staną na krawędziach grzbietu.${desk ? '' : ' Powoli = dokładniej.'}`);
  const links = h('div', { class: 'links' }, button('Obróć zdjęcie', () => onTurn(corners), 'btn-link'), button(desk ? 'Inne zdjęcie' : 'Nowe zdjęcie', onBack, 'btn-link'));
  const element = desk
    ? screen('Ustaw cztery rogi', h('div', { class: 'desk-photo' }, stage),
      h('div', { class: 'desk-side' }, text, loupe, chosen, keysHelp([['←', '→', '↑', '↓'], 'przesuń róg o 1 piksel zdjęcia, z Shift o 10'], [['Tab'], 'następny róg']), links, actions(message, next)))
    : screen('Ustaw cztery rogi', text, stage, links, actions(message, next));
  element.classList.add(desk ? 'screen-desk' : 'screen-fit');
  element.style.setProperty('--ratio', photo.width / photo.height);
  element.addEventListener('keydown', onKey);
  validate(true);
  return { element, setMessage };
}

// ---- BEFORE AND AFTER ----
export const IMAGE_ONLY = 'Zapiszę sam obraz, bez pomiaru grubości (bez spineRatio), bo plik nie wygląda na oryginał z aparatu.';
/** `before` is the address of the current picture or null, `after` the new one. `planned` (trial mode) is shown as text. `isMeasured`: false when only the
 * picture will be stored, because the file is not an original. Returns { element, setBusy, setMessage }. */
export function compareScreen({ series, volume, before, after, ratio, bytes, isMeasured = true, planned, onFix, onQueue }) {
  const side = (title, book) => h('figure', {}, book, h('figcaption', {}, title));
  const message = messageLine();
  const element = screen(before ? 'Podmienić zdjęcie?' : 'Sprawdź grzbiet',
    card(series, volume),
    h('div', { class: 'compare' },
      side('było', bookSpine({ src: before, series, volume, alt: 'Obecny grzbiet', ratio })),
      side('będzie', bookSpine({ src: after, series, volume, alt: 'Nowy grzbiet', ratio }))),
    h('p', { class: 'note' }, `Plik ${Math.max(1, Math.round(bytes / 1024))} KB. Napisy mają być proste, a brzegi bez tła.`),
    !isMeasured && h('p', { class: 'note note-error' }, IMAGE_ONLY),
    planned && h('pre', {}, JSON.stringify(planned, null, 2)),
    actions(message, button('Popraw rogi', onFix), button(before ? 'Podmień' : 'Do kolejki', onQueue, 'btn-main')));
  return controls(element, message);
}

/** After a photo went to the queue, when the owner came from another page. `queue` is the place of the queue panel. */
export const queuedScreen = ({ series, volume, queue, back }) => screen('Zdjęcie w kolejce',
  card(series, volume), queue,
  h('p', { class: 'note' }, 'Zdjęcia wysyłają się tylko przy otwartym skanerze: po minucie, po „Wyślij” albo przy następnym otwarciu.'),
  actions(h('a', { class: 'btn btn-main', href: back.href }, back.text)));

// ---- QUEUE ----
const PLURAL = new Intl.PluralRules('pl');
const photosWord = count => ({ one: 'zdjęcie', few: 'zdjęcia' }[PLURAL.select(count)] ?? 'zdjęć');
const conflictsWord = count => ({ one: 'konflikt', few: 'konflikty' }[PLURAL.select(count)] ?? 'konfliktów');

/** The whole picture over the page. A tap anywhere or Escape closes it. Outside the panel, because the panel is drawn again at any time. */
export function enlarge(src, title) {
  const dialog = h('dialog', { class: 'zoom', 'aria-label': title, on: { click: () => dialog.close(), close: () => dialog.remove() } },
    h('img', { src, alt: title }), h('p', {}, title), button('Zamknij', () => {}));
  document.body.append(dialog);
  dialog.showModal();
}

/** The volume got another picture in the meantime: { id, label, before, after }, addresses or null. */
function conflictCard({ id, label, before, after }, { onKeep, onDrop }) {
  const picture = (src, title) => h('figure', {},
    src ? h('button', { type: 'button', class: 'enlarge', 'aria-label': `Powiększ: ${title}`, on: { click: () => enlarge(src, `${label}: ${title}`) } }, h('img', { src, alt: '' }))
      : h('span', { class: 'no-picture' }, 'brak'),
    h('figcaption', {}, title));
  return h('div', { class: 'conflict' },
    h('p', { class: 'note note-error' }, `${label}: w międzyczasie zmieniło się zdjęcie w bazie.`),
    h('div', { class: 'conflict-choice' }, picture(before, 'w bazie'), picture(after, 'Twoje nowe'),
      h('div', { class: 'conflict-buttons' },
        button('Zostaw w bazie', () => onDrop(id)), button('Podmień na nowe', () => onKeep(id)))));
}

/** All conflicts one under another, opened from the panel. */
export const conflictsScreen = ({ conflicts, onKeep, onDrop, onBack }) => screen(`${conflicts.length} ${conflictsWord(conflicts.length)}`,
  h('p', { class: 'note' }, 'Stuknij obraz, żeby go powiększyć.'),
  ...conflicts.map(c => conflictCard(c, { onKeep, onDrop })),
  actions(button('Wróć', onBack, 'btn-main')));

/**
 * The picture queue, shown wherever a volume can be scanned. `counts` come from summary() in js/queueflow.js. `persistent`: true, false, or null
 * when nobody has asked yet. `status` is { text, isError, link: { href, text } } or null. `conflicts` see conflictCard: one is shown here,
 * more only as a number with `onConflicts`. `rejected` are { id, label } of photos that the server will never accept.
 * `planned` (trial mode) is shown as text. `onSend` is missing while a batch is on its way. Returns null when there is nothing to show.
 */
export function queuePanel({ counts, persistent, status, conflicts = [], rejected = [], planned, actionsUrl, onSend, onKeep, onDrop, onConflicts }) {
  if (!counts.queued && !counts.sent && !conflicts.length && !rejected.length && !status) return null;
  const row = (kind, text, extra) => h('div', { class: `queue-row queue-${kind}` }, h('span', {}, text), extra);
  const link = ({ href, text }) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
  return h('section', { class: 'queue', 'aria-label': 'Kolejka zdjęć' },
    counts.queued > 0 && row('waiting', `${counts.queued} ${photosWord(counts.queued)} w kolejce`,
      onSend && button(status?.isError ? 'Ponów' : 'Wyślij', onSend)),
    counts.sent > 0 && row('sent', `${counts.sent} wysłane, ${counts.sent === 1 ? 'czeka' : 'czekają'} na publikację`),
    counts.late && h('p', { class: 'note' }, 'Publikacja trwa dłużej niż zwykle. ', link({ href: actionsUrl, text: 'Sprawdź na GitHubie' })),
    status && h('p', { class: status.isError ? 'note note-error' : 'note', role: 'status' }, status.text, status.link && ' ', status.link && link(status.link)),
    planned && h('pre', {}, JSON.stringify(planned, null, 2)),
    ...rejected.map(r => row('rejected', `${r.label}: serwer nie przyjął tego zdjęcia. Zrób je jeszcze raz.`, button('Usuń z kolejki', () => onDrop(r.id)))),
    conflicts.length === 1 && conflictCard(conflicts[0], { onKeep, onDrop }),
    conflicts.length > 1 && row('conflicts', `${conflicts.length} ${conflictsWord(conflicts.length)}`, button('Zobacz', onConflicts)),
    counts.queued > 0 && persistent !== null && h('p', { class: 'storage' }, persistent
      ? 'Pamięć trwała: zdjęcia poczekają po zamknięciu strony.'
      : 'Pamięć może zostać wyczyszczona przez przeglądarkę. Wyślij zdjęcia przed zamknięciem strony.'));
}
