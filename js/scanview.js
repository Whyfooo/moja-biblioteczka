// Screens of scan.html. Every screen is a function: data and callbacks in, DOM element out. No network and no Firestore.
// Text goes in only through textContent and form values, never innerHTML, because it comes from the model and the catalogues.
import { safeColor } from './common.js';

/** Creates an element. `on` holds listeners, everything else is set as an attribute (true = without a value, false/null = skipped). */
export function h(tag, { on = {}, ...attributes } = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  for (const [event, listener] of Object.entries(on)) element.addEventListener(event, listener);
  element.append(...children.filter(child => child !== null && child !== undefined && child !== false));
  return element;
}

export const button = (text, onClick, kind = '') => h('button', { type: 'button', class: `btn ${kind}`, on: { click: onClick } }, text);
export const actions = (...children) => h('div', { class: 'actions' }, ...children);
export const screen = (title, ...children) => h('section', { class: 'screen' }, h('h1', { tabindex: '-1' }, title), ...children);

const TYPES = { manga: 'Manga', 'light novel': 'Light novel', manhwa: 'Manhwa', special: 'Wydanie specjalne' };
const LANGS = { PL: 'PL', EN: 'EN' };
export const SOURCES = { bn: 'z Biblioteki Narodowej', openlibrary: 'z Open Library', photo: 'ze zdjęcia' };

/** A small book spine in the colors of the series, so it looks the same as on the shelf. */
export function spine(series) {
  const element = h('span', { class: 'spine', 'aria-hidden': 'true' });
  element.style.background = safeColor(series?.spineColor, '#5c3d22');
  element.style.borderColor = safeColor(series?.spineTextColor, '#c8a96e');
  return element;
}

export const seriesMeta = s => [TYPES[s.type] ?? s.type, s.lang, s.publisher].filter(Boolean).join(' · ');

// ---- PHOTO ----
/** What happened to the previous volume: { text, count } or null. Shown above the next photo, so scanning goes on without a tap. */
const lastSaved = saved => saved && h('p', { class: 'saved', role: 'status' }, h('strong', {}, saved.text),
  saved.count > 0 && h('span', {}, `W tej sesji: ${saved.count}`));

/**
 * Back or front cover. `note` explains why the owner sees this screen. `saved` is about the previous volume.
 * `onNumber` is given when only the volume number is missing, so it can be typed instead of photographed.
 */
export function photoScreen({ side, note, saved, live, onFile, onLive, onIsbn, onNumber, onBackAgain, onManual }) {
  const file = h('input', {
    type: 'file', accept: 'image/*', capture: 'environment', id: 'photo-file', class: 'visually-hidden',
    on: { change: event => { const [picked] = event.target.files; event.target.value = ''; if (picked) onFile(picked); } },
  });
  const back = side === 'back';
  return screen(back ? 'Tył okładki' : 'Przód okładki',
    lastSaved(saved),
    note && h('p', { class: 'note', role: 'status' }, note),
    onNumber && oneField({ id: 'typed-number', label: 'Numer tomu', inputmode: 'decimal', action: 'Dalej', onSubmit: onNumber }),
    h('div', { class: 'frame', 'data-side': side },
      h('span', { class: 'frame-hint' }, back ? 'Kod kreskowy i numer ISBN ostro i z bliska' : 'Cały przód: tytuł i\u00a0numer tomu')),
    isbnEntry(onIsbn),
    h('div', { class: 'links' },
      onBackAgain && button('Jeszcze raz tył', onBackAgain, 'btn-link'), button('Wypełnij ręcznie', onManual, 'btn-link')),
    actions(
      live && button('Podgląd na żywo', onLive),
      file, h('label', { for: 'photo-file', class: 'btn btn-main' }, 'Zrób zdjęcie'),
    ));
}

function isbnEntry(onIsbn) {
  return h('details', { class: 'isbn-entry' },
    h('summary', {}, 'Wpisz ISBN'),
    oneField({ id: 'typed-isbn', label: 'ISBN spod kodu kreskowego', inputmode: 'numeric', placeholder: '978…', action: 'Szukaj', onSubmit: onIsbn }));
}

/** One field with its own button. `onSubmit(text)` returns an error text, or nothing when it is fine. */
function oneField({ id, label, action, onSubmit, ...attributes }) {
  const input = h('input', { id, type: 'text', autocomplete: 'off', ...attributes });
  const error = h('p', { class: 'error', role: 'alert' });
  const submit = event => { event.preventDefault(); error.textContent = onSubmit(input.value) ?? ''; };
  return h('form', { novalidate: true, on: { submit } },
    h('label', { for: id }, label),
    h('div', { class: 'row' }, input, h('button', { type: 'submit', class: 'btn' }, action)),
    error);
}

/**
 * Live preview. `video` is an element that already plays the camera stream. `auto`: barcodes are read without a tap.
 * The target is only a hint about the distance: the photo is always the whole picture.
 * Returns { element, setHint }.
 */
export function liveScreen({ side, video, saved, auto = false, onSnap, onStop }) {
  const back = side === 'back';
  const status = h('p', { class: 'live-hint', role: 'status' }, '');
  const box = h('div', { class: 'video-box' }, video, back && h('div', { class: 'target', 'aria-hidden': 'true' }, h('span', {}, 'tu ustaw kod kreskowy')));
  // The box has exactly the shape of the picture, so the target is sized in parts of the picture on every phone.
  const fit = () => {
    const { videoWidth: width, videoHeight: height } = video;
    if (!width || !height) return;
    box.style.setProperty('--ratio', width / height);
    box.style.setProperty('--target', `${45 * Math.min(1, height / width)}%`);
  };
  video.addEventListener('resize', fit); // also when the phone is turned
  video.addEventListener('loadedmetadata', fit);
  fit();
  const element = screen(back ? 'Tył okładki' : 'Przód okładki',
    lastSaved(saved),
    h('div', { class: 'frame frame-live', 'data-side': side }, box, status),
    actions(button('Wyłącz podgląd', onStop), button('Pstryk', onSnap, 'btn-main')));
  const usual = !back ? '' : auto ? 'Kod odczyta się sam. Jeśli nie, użyj „Pstryk”.' : 'Ta przeglądarka nie czyta kodów sama. Użyj „Pstryk”.';
  // Called for every picture, and a changed text is read aloud, so it changes only when it has to.
  const setHint = (text = usual) => { if (status.textContent !== text) status.textContent = text; };
  setHint();
  return { element, setHint };
}

// ---- PROGRESS AND ERRORS ----
export function busyScreen({ photoUrl, text, onCancel }) {
  const status = h('p', { class: 'status', role: 'status' }, text);
  const element = screen('Rozpoznaję tom',
    photoUrl && h('img', { class: 'thumb', src: photoUrl, alt: 'Zrobione zdjęcie' }),
    h('div', { class: 'bar' }, h('span')), status,
    actions(button('Anuluj', onCancel)));
  return { element, setText: value => { status.textContent = value; } };
}

export function errorScreen({ message, retryText = 'Spróbuj ponownie', manualText = 'Wypełnij ręcznie', onRetry, onRestart, onManual }) {
  return screen('Nie udało się',
    h('p', { class: 'note note-error', role: 'alert' }, message),
    h('div', { class: 'links' }, button('Nowe zdjęcie', onRestart, 'btn-link'), button(manualText, onManual, 'btn-link')),
    actions(button(retryText, onRetry, 'btn-main')));
}

// ---- CHOICES ----
export const choice = (onClick, lead, title, meta) => h('li', {},
  h('button', { type: 'button', class: 'choice', on: { click: onClick } }, lead,
    h('span', { class: 'choice-text' }, h('strong', {}, title), meta && h('span', {}, meta))));

export function pickScreen({ drafts, onPick, onNone }) {
  return screen('Który to tom?',
    h('p', { class: 'note' }, 'Na zdjęciu jest kilka numerów ISBN. Wybierz właściwą książkę.'),
    h('ul', { class: 'choices' }, ...drafts.map(d => choice(() => onPick(d), null,
      [d.title ?? 'Bez tytułu', d.volume === null ? null : `tom\u00a0${d.volume}`].filter(Boolean).join(', '),
      [d.isbn, d.volumeTitle, d.publishers[0]].filter(Boolean).join(' · ')))),
    actions(button('Żaden z nich', onNone)));
}

/** `search(text)` returns the matching series. Suggestions are shown only until something is typed. */
export function seriesScreen({ title, suggested, search, onPick, onNew, onCancel }) {
  const input = h('input', { id: 'series-search', type: 'search', autocomplete: 'off', placeholder: 'Szukaj w swoich seriach', 'aria-label': 'Szukaj serii' });
  const results = h('div');
  const item = s => choice(() => onPick(s), spine(s), s.name, seriesMeta(s));
  const render = () => {
    const found = search(input.value);
    const hints = input.value.trim() ? [] : suggested;
    const rest = found.filter(s => !hints.includes(s));
    results.replaceChildren(...[
      hints.length && h('h2', {}, 'Najbardziej podobne'),
      hints.length && h('ul', { class: 'choices choices-hint' }, ...hints.map(item)),
      hints.length && h('h2', {}, 'Wszystkie serie'),
      rest.length ? h('ul', { class: 'choices' }, ...rest.map(item)) : h('p', { class: 'note' }, 'Nie masz takiej serii. Dodaj nową.'),
    ].filter(Boolean));
  };
  input.addEventListener('input', render);
  render();
  return screen('Która to seria?',
    title && h('p', { class: 'note' }, 'Na okładce: ', h('strong', {}, title)),
    h('div', { class: 'search' }, input), results,
    actions(button('Anuluj', onCancel), button('Nowa seria', onNew, 'btn-main')));
}

/** The owner picked a series that the catalogue calls something else. `title` and `source` come from the draft. */
export function mismatchScreen({ title, source, series, onConfirm, onBack }) {
  return screen('Czy to ta seria?',
    h('p', { class: 'note note-error', role: 'alert' }, 'Katalog podaje serię ', h('strong', {}, title), ', wybrałeś ', h('strong', {}, series.name), '. Na pewno?'),
    h('dl', { class: 'kept-list' },
      h('div', { class: 'kept' }, h('dt', {}, `Tytuł ${SOURCES[source]}`), h('dd', {}, title)),
      h('div', { class: 'kept' }, h('dt', {}, 'Twój wybór'), h('dd', {}, series.name, h('span', { class: 'hint' }, seriesMeta(series))))),
    h('p', { class: 'note' }, 'Jeśli potwierdzisz, do zamknięcia strony będę pamiętać, że ten tytuł to ta seria.'),
    actions(button('Tak, to ta seria', onConfirm), button('Wybierz inną', onBack, 'btn-main')));
}

// ---- FORM ----
export function field({ id, label, hint, value = '', wide = false, ...attributes }) {
  const input = h('input', { id, type: 'text', autocomplete: 'off', 'aria-describedby': `${id}-info`, ...attributes });
  if (attributes.type === 'checkbox') input.checked = value === true; else input.value = value ?? '';
  return wrap({ id, label, hint, wide }, input);
}

function select({ id, label, options, value = '' }) {
  const input = h('select', { id, autocomplete: 'off', 'aria-describedby': `${id}-info` },
    h('option', { value: '' }, 'Wybierz'), ...Object.entries(options).map(([key, text]) => h('option', { value: key }, text)));
  input.value = value;
  return wrap({ id, label }, input);
}

function wrap({ id, label, hint, wide }, input) {
  const info = h('span', { id: `${id}-info` }, h('span', { class: 'hint' }, hint ?? ''), h('span', { class: 'error', role: 'alert' }));
  return { input, info, element: h('div', { class: wide ? 'field wide' : 'field' }, h('label', { for: id }, label), input, info) };
}

export const checkbox = (id, label, checked) => {
  const input = h('input', { id, type: 'checkbox' });
  input.checked = checked;
  return { input, element: h('label', { class: 'check', for: id }, input, h('span', {}, label)) };
};

/**
 * Last check before saving. `texts` are the field texts (kept when the series is changed), `series` is null for a new one.
 * `matched`: the series was recognised by its ISBN. `rememberIsbns`: series ISBNs that can be stored, possibly none.
 * `findSimilar(name)` returns stored series with a similar name, for a new one; `onUseSeries(series, texts)` picks one of them.
 * `onNumber(texts)`: the owner has changed the volume number.
 * `onSubmit(texts, shown)`: `shown` are the warnings visible while saving, so the owner has already accepted them.
 * Returns { element, read, setErrors, setWarnings, setBusy, setMessage }.
 */
export function formScreen({ draft, series, matched, texts, rememberIsbns, findSimilar, onUseSeries, onNumber, onChangeSeries, onSubmit, onCancel }) {
  const isNew = !series;
  const from = source => (source ? SOURCES[source] : '');
  const check = draft.volumeSource === 'bn' ? from('bn') : draft.volumeSource ? `${from(draft.volumeSource)}, sprawdź` : '';
  const fields = {
    volNumber: field({ id: 'f-volume', label: 'Numer tomu', inputmode: 'decimal', value: texts.volNumber, hint: check }),
    spineMm: field({ id: 'f-spine', label: 'Grubość grzbietu (mm)', inputmode: 'decimal', value: texts.spineMm, hint: 'puste = nieznana' }),
    isbn: field({ id: 'f-isbn', label: 'ISBN', inputmode: 'numeric', value: texts.isbn, wide: true }),
    pages: field({ id: 'f-pages', label: 'Liczba stron', inputmode: 'numeric', value: texts.pages, hint: draft.pages === null ? '' : from(draft.source) }),
  };
  const height = value => field({
    id: 'f-height', label: 'Wysokość serii (mm)', inputmode: 'decimal', value,
    wide: isNew, hint: draft.heightMm === null ? 'puste = nieznana' : `${from(draft.source)}, w przybliżeniu`,
  });
  const knownHeight = series?.heightMm ?? null;
  if (knownHeight === null) fields.heightMm = height(texts.heightMm);

  if (isNew) {
    Object.assign(fields, {
      name: field({ id: 'f-name', label: 'Pełna nazwa', value: texts.name, wide: true }),
      shortName: field({ id: 'f-short', label: 'Skrócona nazwa (grzbiet)', value: texts.shortName, hint: 'puste = pełna nazwa', wide: true }),
      type: select({ id: 'f-type', label: 'Typ', options: TYPES, value: texts.type }),
      lang: select({ id: 'f-lang', label: 'Język', options: LANGS, value: texts.lang }),
      publisher: field({ id: 'f-publisher', label: 'Wydawnictwo', value: texts.publisher, wide: true }),
      spineColor: field({ id: 'f-color', label: 'Kolor grzbietu', type: 'color', value: texts.spineColor }),
      spineTextColor: field({ id: 'f-text-color', label: 'Kolor tekstu', type: 'color', value: texts.spineTextColor }),
    });
  }
  const read = checkbox('f-read', 'Przeczytany', texts.read);
  const remember = rememberIsbns.length
    ? checkbox('f-remember', `Zapamiętaj ISBN serii ${rememberIsbns.join(', ')}. Kolejne tomy rozpoznam od razu.`, texts.remember) : null;

  const warnings = h('div', { class: 'warnings', role: 'alert' });
  const message = h('p', { class: 'form-message', role: 'status' });
  const save = h('button', { type: 'submit', class: 'btn btn-main' }, 'Zapisz');
  const cancel = button('Anuluj', onCancel);
  const pick = names => names.filter(name => fields[name]).map(name => fields[name].element);

  const readTexts = () => ({
    ...texts, // new series texts stay remembered while an existing series is chosen, and the other way round
    ...Object.fromEntries(Object.entries(fields).map(([name, f]) => [name, f.input.value])),
    read: read.input.checked,
    ...(remember && { remember: remember.input.checked }),
  });
  const setWarnings = list => {
    warnings.replaceChildren(...list.map(text => h('p', {}, text)));
    save.textContent = list.length ? 'Dodaj nową' : 'Zapisz';
  };
  fields.volNumber.input.addEventListener('change', () => onNumber?.(readTexts()));

  const similar = h('div', { class: 'similar wide', role: 'status' });
  if (isNew && findSimilar) {
    const render = () => {
      const found = findSimilar(fields.name.input.value);
      similar.replaceChildren(...(found.length ? [h('p', {}, 'Masz już podobną serię. Jeśli to ta sama, wybierz ją:'),
        h('ul', { class: 'choices' }, ...found.map(s => choice(() => onUseSeries(s, readTexts()), spine(s), s.name, seriesMeta(s))))] : []));
    };
    // A warning is about the name it was shown for.
    fields.name.input.addEventListener('input', () => { setWarnings([]); render(); });
    render();
  }

  const element = h('section', { class: 'screen' },
    h('h1', { tabindex: '-1' }, 'Sprawdź i zapisz'),
    h('form', { novalidate: true, on: { submit: event => { event.preventDefault(); onSubmit(readTexts(), [...warnings.children].map(p => p.textContent)); } } },
      h('div', { class: 'series-card' }, spine(isNew ? texts : series),
        h('div', { class: 'choice-text' },
          h('strong', {}, isNew ? 'Nowa seria' : series.name),
          h('span', {}, isNew ? 'Uzupełnij dane poniżej' : seriesMeta(series)),
          matched && h('span', { class: 'matched' }, 'Rozpoznana po ISBN-ie serii')),
        button('Zmień', () => onChangeSeries(readTexts()))),
      isNew && h('fieldset', {}, h('legend', {}, 'Seria'),
        ...pick(['name']), similar, ...pick(['shortName', 'type', 'lang', 'publisher', 'heightMm', 'spineColor', 'spineTextColor'])),
      h('fieldset', {}, h('legend', {}, 'Tom'),
        draft.volumeTitle && h('p', { class: 'hint wide' }, `Tytuł tomu: ${draft.volumeTitle}`),
        ...pick(['volNumber', 'spineMm', 'isbn', 'pages']), !isNew && fields.heightMm?.element,
        knownHeight !== null && draft.heightMm !== null && draft.heightMm !== knownHeight
          && h('p', { class: 'hint wide' }, `Wysokość serii to ${knownHeight} mm i tak zostaje. Katalog podaje ${draft.heightMm} mm.`)),
      read.element, remember?.element,
      // Inside the sticky bar, so a warning is never hidden below the buttons.
      actions(warnings, message, cancel, save)));

  return {
    element,
    read: readTexts,
    setWarnings,
    setErrors(errors) {
      for (const [name, f] of Object.entries(fields)) {
        f.info.lastChild.textContent = errors[name] ?? '';
        f.input.toggleAttribute('aria-invalid', Boolean(errors[name]));
      }
      const first = Object.keys(fields).filter(name => errors[name]).map(name => fields[name].input)
        .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
      first?.focus();
    },
    setBusy(busy) {
      for (const control of element.querySelector('form').elements) control.disabled = busy;
      if (!busy) save.focus({ preventScroll: true }); // a disabled button loses the focus
    },
    setMessage(text, isError = false) {
      message.textContent = text;
      message.classList.toggle('error', isError);
    },
  };
}

/** `planned` (trial mode): the documents that would have been saved, shown as text. */
export function doneScreen({ text, planned, onNext }) {
  return screen(planned ? 'Tak by się zapisało' : 'Zapisano',
    h('p', { class: planned ? 'note' : 'note note-ok', role: 'status' }, text),
    planned && h('pre', {}, JSON.stringify(planned, null, 2)),
    actions(h('a', { class: 'btn', href: 'admin.html' }, 'Panel'), button('Następny tom', onNext, 'btn-main')));
}
