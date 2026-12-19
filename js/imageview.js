// Screens of scan.html for pictures of spines. Same rules as js/scanview.js: data and callbacks in, DOM out, text only through textContent.
import { safeColor, spineWidth } from './common.js';
import { actions, button, h, screen, seriesMeta, spine } from './scanview.js';
import { moveCorner } from './spine.js';

const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag, attributes, ...children) => {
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
function bookSpine({ src, series, volume, alt, ratio }) {
  const box = h('div', { class: 'book-spine' });
  box.style.aspectRatio = `1 / ${ratio ?? 190 / spineWidth(volume.spineMm, series.type)}`;
  box.style.background = safeColor(series.spineColor, '#5c3d22');
  const label = h('span', {}, `${series.shortName || series.name} ${volume.volNumber}`);
  label.style.color = safeColor(series.spineTextColor, '#fff');
  box.append(label);
  if (src) box.append(h('img', { src, alt, on: { error: event => event.target.remove() } }));
  return box;
}

// ---- TAKING A PHOTO ----
/** `current` is the address of the picture the volume has now, or null. `onRemove` is given when it can be removed. */
export function spinePhotoScreen({ series, volume, current, note, onFile, onRemove, onBack }) {
  const file = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment', id: 'spine-file', class: 'visually-hidden',
    on: { change: event => { const [picked] = event.target.files; event.target.value = ''; if (picked) onFile(picked); } },
  });
  return screen('Zdjęcie grzbietu',
    card(series, volume),
    note && h('p', { class: 'note note-error', role: 'alert' }, note),
    h('div', { class: 'spine-guide' },
      bookSpine({ src: current, series, volume, alt: 'Obecne zdjęcie grzbietu' }),
      h('ul', { class: 'tips' },
        h('li', {}, 'Połóż tom grzbietem do góry.'),
        h('li', {}, 'Zrób zdjęcie prosto z góry.'),
        h('li', {}, 'Grzbiet ma wypełnić prawie całą długość kadru.'),
        h('li', {}, 'Nie przycinaj i nie poprawiaj zdjęcia w galerii.'))),
    onRemove && h('div', { class: 'links' }, button('Usuń zdjęcie', onRemove, 'btn-link')),
    actions(button('Wróć', onBack), file, h('label', { for: 'spine-file', class: 'btn btn-main' }, current ? 'Zrób nowe zdjęcie' : 'Zrób zdjęcie')));
}

// ---- CORNERS ----
const CORNER_NAMES = ['Lewy górny róg', 'Prawy górny róg', 'Prawy dolny róg', 'Lewy dolny róg'];
/** Handles stand outside the corners: on a thin spine they would cover each other and the edge. */
const HANDLE_OFFSET = 30;
const OUTWARD = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const LOUPE_SIZE = 132;

/**
 * The photo with four corners to drag. `photo` is a canvas. The finger moves a corner relatively, so it never hides it, and a slow move is
 * finer than the finger: one point of the screen is several pixels of the photo.
 * `onNext(corners)` and `onTurn(corners)` get the current corners. Returns { element, setMessage }.
 */
export function cornersScreen({ series, volume, photo, corners: start, onTurn, onNext, onBack }) {
  let corners = start, scale = 1;
  const outline = svg('polygon', { class: 'quad' });
  const overlay = svg('svg', { class: 'quad-layer', 'aria-hidden': 'true' }, outline);
  const loupe = h('canvas', { class: 'loupe', width: LOUPE_SIZE * 2, height: LOUPE_SIZE * 2, 'aria-hidden': 'true', hidden: true });
  const message = h('p', { class: 'form-message', role: 'status' });

  const set = (index, x, y) => {
    corners = moveCorner(corners, index, x, y, photo.width, photo.height);
    message.textContent = '';
    draw();
  };

  const handles = CORNER_NAMES.map((name, index) => {
    const handle = h('button', { type: 'button', class: 'handle', 'aria-label': `${name}. Strzałki przesuwają.` }, String(index + 1));
    let last = null;
    handle.addEventListener('pointerdown', event => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      handle.focus({ preventScroll: true });
      last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
      drawLoupe(index);
    });
    handle.addEventListener('pointermove', event => {
      if (!last) return;
      const dx = event.clientX - last.x, dy = event.clientY - last.y;
      const speed = Math.hypot(dx, dy) / Math.max(1, event.timeStamp - last.time); // points per millisecond
      const gain = Math.min(1, Math.max(0.2, speed * 4));
      last = { x: event.clientX, y: event.clientY, time: event.timeStamp };
      set(index, corners[index].x + dx * gain / scale, corners[index].y + dy * gain / scale);
      drawLoupe(index);
    });
    const end = () => { last = null; loupe.hidden = true; };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    handle.addEventListener('blur', end);
    handle.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
      if (!move) return;
      event.preventDefault();
      const step = event.shiftKey ? 20 : 2;
      set(index, corners[index].x + move[0] * step, corners[index].y + move[1] * step);
      drawLoupe(index);
    });
    return handle;
  });

  photo.classList.add('corner-photo');
  const stage = h('div', { class: 'stage' }, photo, overlay, ...handles, loupe);
  stage.style.setProperty('--ratio', photo.width / photo.height);

  function draw() {
    const width = photo.clientWidth, height = photo.clientHeight;
    if (!width) return;
    scale = width / photo.width;
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`);
    outline.setAttribute('points', corners.map(p => `${p.x * scale},${p.y * scale}`).join(' '));
    handles.forEach((handle, i) => {
      // Pushed back inside near the edge of the photo, so a handle can always be reached.
      const place = (value, out, limit) => Math.min(limit - 20, Math.max(20, value * scale + out * HANDLE_OFFSET));
      handle.style.left = `${place(corners[i].x, OUTWARD[i][0], width)}px`;
      handle.style.top = `${place(corners[i].y, OUTWARD[i][1], height)}px`;
    });
  }

  function drawLoupe(index) {
    const { x, y } = corners[index], size = loupe.width, half = size / 2;
    const zoom = Math.max(1.5, scale * 8); // 4 times bigger than on the screen
    const context = loupe.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#000';
    context.fillRect(0, 0, size, size);
    context.setTransform(zoom, 0, 0, zoom, half - x * zoom, half - y * zoom);
    context.drawImage(photo, 0, 0);
    context.beginPath();
    corners.forEach((p, i) => (i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y)));
    context.closePath();
    context.lineWidth = 3 / zoom;
    context.strokeStyle = '#ffd27a';
    context.stroke();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.beginPath();
    context.arc(half, half, 9, 0, 7);
    context.lineWidth = 3;
    context.strokeStyle = '#fff';
    context.stroke();
    // On the other side of the photo than the finger.
    loupe.classList.toggle('loupe-right', x * 2 < photo.width);
    loupe.classList.toggle('loupe-low', y * 2 < photo.height);
    loupe.hidden = false;
  }

  new ResizeObserver(draw).observe(photo);
  const element = screen('Ustaw cztery rogi',
    h('p', { class: 'note' }, `${titleOf(series, volume)}. Przeciągnij uchwyty, aż linie staną na krawędziach grzbietu. Powoli = dokładniej.`),
    stage,
    h('div', { class: 'links' }, button('Obróć zdjęcie', () => onTurn(corners), 'btn-link'), button('Nowe zdjęcie', onBack, 'btn-link')),
    actions(message, button('Dalej', () => onNext(corners), 'btn-main')));
  element.classList.add('screen-fit');
  return {
    element,
    setMessage(text) { message.textContent = text; message.classList.add('error'); },
  };
}

// ---- BEFORE AND AFTER ----
/** `before` is the address of the current picture or null, `after` the new one. `planned` (trial mode) is shown as text. */
export function compareScreen({ series, volume, before, after, ratio, bytes, planned, onFix, onQueue }) {
  const side = (title, book) => h('figure', {}, book, h('figcaption', {}, title));
  return screen(before ? 'Podmienić zdjęcie?' : 'Sprawdź grzbiet',
    card(series, volume),
    h('div', { class: 'compare' },
      side('było', bookSpine({ src: before, series, volume, alt: 'Obecny grzbiet', ratio })),
      side('będzie', bookSpine({ src: after, series, volume, alt: 'Nowy grzbiet', ratio }))),
    h('p', { class: 'note' }, `Plik ${Math.max(1, Math.round(bytes / 1024))} KB. Napisy mają być proste, a brzegi bez tła.`),
    planned && h('pre', {}, JSON.stringify(planned, null, 2)),
    actions(button('Popraw rogi', onFix), button(before ? 'Podmień' : 'Do kolejki', onQueue, 'btn-main')));
}

// ---- QUEUE ----
const PLURAL = new Intl.PluralRules('pl');
const photosWord = count => ({ one: 'zdjęcie', few: 'zdjęcia' }[PLURAL.select(count)] ?? 'zdjęć');

/**
 * The picture queue, shown wherever a volume can be scanned. `counts` come from summary() in js/queueflow.js. `persistent`: true, false, or null
 * when nobody has asked yet. `status` is { text, isError } or null. `conflicts` are { id, label, before, after } (addresses, may be null).
 * `onSend` is missing while a batch is on its way. Returns null when there is nothing to show.
 */
export function queuePanel({ counts, persistent, status, conflicts = [], actionsUrl, onSend, onKeep, onDrop }) {
  if (!counts.queued && !counts.sent && !counts.conflict && !status) return null;
  const row = (kind, text, extra) => h('div', { class: `queue-row queue-${kind}` }, h('span', {}, text), extra);
  const picture = (src, title) => h('figure', {},
    src ? h('img', { src, alt: title }) : h('span', { class: 'no-picture' }, 'brak'), h('figcaption', {}, title));
  return h('section', { class: 'queue', 'aria-label': 'Kolejka zdjęć' },
    counts.queued > 0 && row('waiting', `${counts.queued} ${photosWord(counts.queued)} w kolejce`,
      onSend && button(status?.isError ? 'Ponów' : 'Wyślij', onSend)),
    counts.sent > 0 && row('sent', `${counts.sent} wysłane, czekają na publikację`),
    counts.late && h('p', { class: 'note' }, 'Publikacja trwa dłużej niż zwykle. ',
      h('a', { href: actionsUrl, target: '_blank', rel: 'noopener' }, 'Sprawdź na GitHubie')),
    status && h('p', { class: status.isError ? 'note note-error' : 'note', role: 'status' }, status.text),
    ...conflicts.map(c => h('div', { class: 'conflict' },
      h('p', { class: 'note note-error' }, `${c.label}: w międzyczasie tom dostał inne zdjęcie.`),
      h('div', { class: 'conflict-choice' }, picture(c.before, 'w bazie'), picture(c.after, 'Twoje nowe'),
        h('div', { class: 'conflict-buttons' },
          button('Zostaw w bazie', () => onDrop(c.id)), button('Podmień na nowe', () => onKeep(c.id)))))),
    counts.queued > 0 && persistent !== null && h('p', { class: 'storage' }, persistent
      ? 'Pamięć trwała: zdjęcia poczekają po zamknięciu strony.'
      : 'Pamięć może zostać wyczyszczona przez przeglądarkę. Wyślij zdjęcia przed zamknięciem strony.'));
}
