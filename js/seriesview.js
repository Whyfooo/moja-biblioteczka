// Screens of scan.html for choosing a series. Same rules as js/scanview.js: data and callbacks in, DOM out, text only through textContent.
import { SOURCES, actions, button, choice, h, screen, seriesMeta, spine } from './scanview.js';

/** `search(text)` returns the matching series. `groups` come from seriesGroups and are shown only until something is typed. */
export function seriesScreen({ title, groups, search, onPick, onNew, onCancel }) {
  const input = h('input', { id: 'series-search', type: 'search', autocomplete: 'off', placeholder: 'Szukaj w swoich seriach', 'aria-label': 'Szukaj serii' });
  const results = h('div');
  const item = s => choice(() => onPick(s), spine(s), s.name, seriesMeta(s));
  const render = () => {
    const top = input.value.trim() ? [] : groups;
    const rest = search(input.value).filter(s => !top.some(group => group.series.includes(s)));
    results.replaceChildren(...[
      ...top.flatMap(group => [h('h2', {}, group.title), h('ul', { class: 'choices choices-hint' }, ...group.series.map(item))]),
      top.length && rest.length && h('h2', {}, 'Wszystkie serie'),
      rest.length ? h('ul', { class: 'choices' }, ...rest.map(item)) : !top.length && h('p', { class: 'note' }, 'Nie masz takiej serii. Dodaj nową.'),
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
