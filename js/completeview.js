// Screens of scan.html for volumes that are already in the database. Same rules as js/scanview.js: data and callbacks in,
// DOM out, text only through textContent.
import { SOURCES, actions, button, checkbox, choice, field, h, screen, seriesMeta, spine } from './scanview.js';

const LABELS = {
  isbn: { label: 'ISBN', inputmode: 'numeric', wide: true },
  pages: { label: 'Liczba stron', inputmode: 'numeric', unit: '' },
  heightMm: { label: 'Wysokość serii (mm)', inputmode: 'decimal', unit: ' mm' },
};
const withUnit = (name, value) => `${value}${LABELS[name].unit ?? ''}`;

const card = (series, title, ...more) => h('div', { class: 'series-card' }, spine(series),
  h('div', { class: 'choice-text' }, h('strong', {}, title), h('span', {}, seriesMeta(series)), ...more));

const kept = (label, value, note) => h('div', { class: 'kept' }, h('dt', {}, label), h('dd', {}, value, note && h('span', { class: 'hint' }, note)));

/**
 * "Masz już ten tom": what is empty and can be filled, and what stays. `view` comes from completionFields, `texts` are kept field texts.
 * `onSubmit(texts)` gets { isbn, pages, heightMm, remember }, only the empty fields. `onSpine()` goes to the photo of the spine. Returns { element, setErrors, setBusy, setMessage }.
 */
export function completeScreen({ volume, series, draft, view, texts = {}, otherIsbn, matched, rememberDefault = true, onSubmit, onNotThis, onSkip, onSpine }) {
  const name = `${series.name}, tom ${volume.volNumber}`;
  const from = SOURCES[draft.source] ?? '';
  const empty = view.fields.filter(f => f.current === null);
  const stored = view.fields.filter(f => f.current !== null);

  const inputs = Object.fromEntries((view.isComplete ? [] : empty).map(f => {
    const { unit, ...look } = LABELS[f.name];
    const source = f.proposed === null ? 'nie wiem, możesz wpisać'
      : f.name === 'isbn' ? (draft.fromList?.isbn ? from : 'z tego skanu') : `${from}${f.name === 'heightMm' ? ', w przybliżeniu' : ''}`;
    return [f.name, field({ ...look, id: `c-${f.name}`, value: texts[f.name] ?? f.proposed ?? '', hint: `było puste · ${source}` })];
  }));
  const remember = view.seriesIsbns.length
    ? checkbox('c-remember', `Zapamiętaj ISBN serii ${view.seriesIsbns.join(', ')}. Kolejne tomy rozpoznam od razu.`, texts.remember ?? rememberDefault) : null;

  const message = h('p', { class: 'form-message', role: 'status' });
  const save = h('button', { type: 'submit', class: 'btn btn-main' }, 'Uzupełnij');
  const submit = event => {
    event.preventDefault();
    onSubmit({ ...Object.fromEntries(Object.entries(inputs).map(([key, f]) => [key, f.input.value])), remember: remember?.input.checked ?? false });
  };
  const form = h('form', { novalidate: true, on: { submit } },
    card(series, name, matched && h('span', { class: 'matched' }, 'Rozpoznana po ISBN-ie')),
    otherIsbn && h('p', { class: 'warnings', role: 'alert' },
      `Ten tom ma u Ciebie inny ISBN (${volume.isbn}) niż na okładce (${draft.isbn}). To może być inne wydanie, więc danych z katalogu nie podpowiadam.`),
    view.isComplete
      ? h('p', { class: 'note note-ok' }, 'Ten tom ma już wszystko. Nic nie zmieniam.')
      : h('fieldset', {}, h('legend', {}, 'Do uzupełnienia'), ...Object.values(inputs).map(f => f.element)),
    remember?.element,
    h('section', {}, h('h2', {}, 'Zostaje bez zmian'), h('dl', { class: 'kept-list' },
      ...stored.map(f => kept(LABELS[f.name].label.replace(' (mm)', ''), withUnit(f.name, f.current), f.proposed !== null && `${f.name === 'isbn' ? 'na okładce' : 'katalog podaje'} ${withUnit(f.name, f.proposed)}`)),
      volume.spineMm !== null && kept('Grzbiet', `${volume.spineMm} mm`))),
    h('div', { class: 'links' }, onSpine && button('Zdjęcie grzbietu', onSpine, 'btn-link'), button('To nie ten tom', onNotThis, 'btn-link')),
    view.isComplete
      ? actions(message, button('Następny tom', onSkip, 'btn-main'))
      : actions(message, button('Pomiń', onSkip), save));

  return {
    element: h('section', { class: 'screen' }, h('h1', { tabindex: '-1' }, 'Masz już ten tom'), form),
    setErrors(errors) {
      for (const [key, f] of Object.entries(inputs)) {
        f.info.lastChild.textContent = errors[key] ?? '';
        f.input.toggleAttribute('aria-invalid', Boolean(errors[key]));
      }
      Object.entries(inputs).find(([key]) => errors[key])?.[1].input.focus();
    },
    setBusy(busy) {
      for (const control of form.elements) control.disabled = busy;
      if (!busy) save.focus({ preventScroll: true });
    },
    setMessage(text, isError = false) {
      message.textContent = text;
      message.classList.toggle('error', isError);
    },
  };
}

/** The ISBN belongs to one stored volume and the number to another, so nothing can be saved. `volume` and `other` are { name, volNumber, isbn }. */
export function conflictScreen({ isbn, number, volume, other, onNumber, onNext }) {
  const line = v => h('li', {}, h('strong', {}, `${v.name}, tom ${v.volNumber}`), h('span', {}, v.isbn ? `ISBN ${v.isbn}` : 'bez ISBN-u'));
  return screen('Coś się nie zgadza',
    h('p', { class: 'note note-error', role: 'alert' }, `Numer ISBN ${isbn} należy u Ciebie do innego tomu niż ${number}. Nic nie zapisano.`),
    h('ul', { class: 'facts' }, line(volume), other && line(other)),
    h('p', { class: 'note' }, 'Jeśli numer tomu jest zły, popraw go. Jeśli zły jest ISBN w bazie, popraw go w panelu.'),
    actions(button('Popraw numer', onNumber), button('Następny tom', onNext, 'btn-main')));
}

/** Two stored volumes fit. `volumes` are { name, volNumber, isbn, spineMm, read } with their `id`. */
export function severalScreen({ volumes, onPick, onCancel }) {
  return screen('Który z nich?',
    h('p', { class: 'note' }, 'W bazie pasuje więcej niż jeden tom. Wybierz ten, który trzymasz.'),
    h('ul', { class: 'choices' }, ...volumes.map(v => choice(() => onPick(v.id), null, `${v.name}, tom ${v.volNumber}`,
      [v.isbn ? `ISBN ${v.isbn}` : 'bez ISBN-u', v.spineMm !== null && `grzbiet ${v.spineMm} mm`, v.read && 'przeczytany'].filter(Boolean).join(' · ')))),
    actions(button('Anuluj', onCancel)));
}

/**
 * The other volumes of the series that the library can complete. `rows` come from seriesCompletion. Rows with doubtful page counts start unchecked.
 * `onSubmit(rows)` gets the checked ones. Returns { element, setBusy, setMessage }.
 */
export function restScreen({ series, rows, truncated, onSubmit, onSkip }) {
  const boxes = rows.map(row => {
    const id = `rest-${row.id}`;
    const input = h('input', { id, type: 'checkbox', on: { change: () => update() } });
    input.checked = !row.otherPages.length;
    const notes = [
      row.isbn ? `ISBN ${row.isbn}` : row.isbnUnclear && 'ISBN niepewny, zostaje pusty',
      row.otherPages.length > 0 && `BN podaje też ${row.otherPages.join(', ')}. Sprawdź w tomie.`,
    ].filter(Boolean);
    return { row, input, element: h('li', {}, h('label', { class: 'check rest-row', for: id }, input,
      h('span', { class: 'choice-text' },
        h('strong', {}, `Tom ${row.volNumber}`, row.pages !== null && h('span', { class: 'pages' }, `${row.pages} str.`)),
        ...notes.map(note => h('span', {}, note))))) };
  });
  const message = h('p', { class: 'form-message', role: 'status' });
  const save = button('Uzupełnij', () => onSubmit(boxes.filter(b => b.input.checked).map(b => b.row)), 'btn-main');
  const skip = button('Pomiń', onSkip);
  function update() {
    const count = boxes.filter(b => b.input.checked).length;
    save.textContent = count ? `Uzupełnij (${count})` : 'Uzupełnij';
    save.disabled = !count;
  }
  update();
  const element = screen('Pozostałe tomy',
    card(series, series.name),
    h('p', { class: 'note' }, `Biblioteka Narodowa zna dane ${rows.length} ${rows.length === 1 ? 'tomu, który masz' : 'tomów, które masz'} z pustymi polami. Wypełnię tylko puste.`),
    truncated && h('p', { class: 'note' }, 'Seria ma w katalogu bardzo dużo rekordów, więc nie wszystkie tomy są na liście.'),
    h('ul', { class: 'choices' }, ...boxes.map(b => b.element)),
    actions(message, skip, save));
  return {
    element,
    setBusy(busy) {
      for (const control of element.querySelectorAll('input, button')) control.disabled = busy;
      if (!busy) update();
    },
    setMessage(text, isError = false) {
      message.textContent = text;
      message.classList.toggle('error', isError);
    },
  };
}
