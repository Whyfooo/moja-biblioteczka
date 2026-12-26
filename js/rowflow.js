// From choosing a series to the queue: one photo of a whole row of volumes. Screens: js/rowview.js, rules: js/row.js.
import { fetchStoredVolumes } from './completesave.js';
import { hasDeskLayout, isComputer } from './device.js';
import { cornersScreen, failScreen, waitScreen } from './imageview.js';
import { storedImage } from './queueflow.js';
import { FLAT, keepLines, measureRow, planRow, rowCandidates, rowReport, seriesToDo, startLines } from './row.js';
import { fetchAllVolumes } from './rowdata.js';
import { cutsScreen, linesScreen, rowPhotoScreen, rowSeriesScreen } from './rowview.js';
import { ScanError } from './scanflow.js';
import { startCorners, turnCorners } from './spine.js';
import { volumesWord } from './volumes.js';
import { straighten, toWebp, turnPhoto } from './warp.js';

const KIND = 'spine';
/** Limit of the Worker. */
const MAX_BYTES = 150 * 1024;

/** `images`: js/imageflow.js, its queue is shared. `loadSeries()` and `searchSeries(series, text)` come from the scanner. */
export function createRowFlow({ images, show, withTimeout, isTrial, loadSeries, searchSeries }) {
  let variant = FLAT.variant; // the owner photographs many rows the same way
  const typed = new Map(); // what was typed into reports, for the next photo of the same row: series ID -> height, IDs of the volumes -> width

  /** Runs `read` behind a waiting screen, then `next(result)`. An error is shown with a way to repeat it. */
  async function load(text, read, next, onBack) {
    const signal = show(waitScreen({ text, onBack }));
    let result;
    try {
      result = await withTimeout(read());
    } catch (error) {
      if (signal.aborted) return;
      if (!(error instanceof ScanError)) console.error(error);
      show(failScreen({ message: (error instanceof ScanError ? error : new ScanError('offline')).message, onBack, onRetry: () => load(text, read, next, onBack) }));
      return;
    }
    if (!signal.aborted) next(result);
  }

  function open(onExit) {
    load('Sprawdzam, które tomy nie mają zdjęcia…', () => Promise.all([loadSeries(), fetchAllVolumes(), images.waitingVolumes()]), ([series, volumes, waiting]) => {
      const items = seriesToDo(series, volumes, waiting);
      const search = text => searchSeries(items.map(i => i.series), text).map(s => items.find(i => i.series === s));
      show(rowSeriesScreen({ items, search, onBack: onExit, onPick: picked => chooseVolumes(picked, onExit) }));
    }, onExit);
  }

  function chooseVolumes(series, onExit, note = null) {
    const again = why => chooseVolumes(series, onExit, why);
    load('Sprawdzam tomy serii…', () => Promise.all([fetchStoredVolumes(series.id), images.waitingVolumes()]), ([seriesVolumes, waiting]) => {
      const { ready, single } = rowCandidates(series, seriesVolumes, waiting);
      const isDone = !ready.length && !single.length;
      const askForPhoto = ({ picked, setup = { ...FLAT, variant, seamLeft: true, seamRight: true }, why = note } = {}) => {
        const take = isFromDisk => (file, volumes, chosenSetup) => {
          variant = chosenSetup.variant;
          openRow({ series, seriesVolumes, volumes, setup: chosenSetup, again, retake: text => askForPhoto({ picked: volumes, setup: chosenSetup, why: text ? { text, isError: true } : null }) }, file, isFromDisk);
        };
        const screen = rowPhotoScreen({
          series, ready, single, seriesVolumes, picked, setup,
          note: why ?? (isDone ? { text: 'Wszystkie tomy tej serii mają już zdjęcia.' } : null),
          queue: images.panel(() => askForPhoto({ picked, setup, why })), onBack: () => open(onExit),
          onSingle: volume => images.takeSpine({ volumeId: volume.id, onBack: () => again(null), onQueued: ({ label }) => again({ text: `W kolejce: ${label}.` }) }),
          desk: isComputer(), onFile: take(false), onDisk: take(true),
        });
        show(screen.element);
      };
      askForPhoto();
    }, () => open(onExit));
  }

  /** `row`: { series, seriesVolumes, volumes, setup, again(note), retake(errorText) }. With an open photo also `focal35` and `warnings` of the file. */
  function openRow(row, file, isFromDisk) {
    const { series, volumes, retake } = row, spineMm = volumes.reduce((total, v) => total + v.spineMm, 0);
    images.openFile({
      file, isFromDisk, onBack: retake,
      onReady: ({ photo, ...about }) => placeCorners({ ...row, ...about }, photo, startCorners(photo.width, photo.height, { spineMm, heightMm: series.heightMm }), null),
    });
  }

  /** `placed`: { corners, lines } when the lines were already placed over other corners, or null. */
  function placeCorners(row, photo, corners, placed) {
    const { series, volumes, setup } = row, widths = volumes.map(v => v.spineMm), last = volumes.length - 1;
    const { seamLeft, seamRight } = setup;
    const sides = [seamLeft && `Lewa krawędź to styk przed tomem ${volumes[0].volNumber}.`, seamRight && `Prawa krawędź to styk za tomem ${volumes[last].volNumber}.`].filter(Boolean);
    show(cornersScreen({
      series, volume: volumes[0], photo, corners, desk: hasDeskLayout(), onBack: () => row.retake(),
      hint: [`${series.name}, tomy ${volumes[0].volNumber}–${volumes[last].volNumber}. Ustaw rogi na krawędziach całego rzędu.`, ...sides].join(' '),
      check: current => measureRow(current, photo.width, photo.height, row.focal35).error ?? null,
      onTurn: current => placeCorners(row, turnPhoto(photo), turnCorners(current, photo.height), null),
      onNext: current => {
        const isSame = placed && JSON.stringify(placed.corners) === JSON.stringify(current);
        placeLines(row, photo, current, isSame ? placed.lines : placed ? keepLines(placed.lines, widths, placed.corners, current) : startLines(widths));
      },
    }).element);
  }

  function placeLines(row, photo, corners, lines) {
    const screen = linesScreen({
      series: row.series, volumes: row.volumes, photo, corners, lines, desk: hasDeskLayout(), onBack: current => placeCorners(row, photo, corners, { corners, lines: current }),
      onNext: async current => {
        const plan = planRow(corners, current, photo.width, photo.height, row.focal35);
        if (plan.error) { screen.setMessage(plan.error, true); return; }
        screen.setBusy(true);
        screen.setMessage('Wycinam…');
        try {
          const blobs = [];
          for (const spine of plan.spines) {
            blobs.push(await toWebp(straighten(photo, spine.corners, spine.width, spine.height), MAX_BYTES));
            if (signal.aborted) return;
          }
          checkCuts(row, plan, blobs, current, () => placeLines(row, photo, corners, current));
        } catch (error) {
          if (signal.aborted) return;
          console.error(error);
          screen.setBusy(false);
          screen.setMessage(error instanceof ScanError ? error.message : 'Nie udało się wyciąć grzbietów. Zrób nowe zdjęcie.', true);
        }
      },
    });
    const signal = show(screen.element);
  }

  function checkCuts({ series, seriesVolumes, volumes, setup, focal35, warnings, again }, plan, blobs, lines, onBack) {
    const isOriginal = !warnings.length;
    const cuts = plan.spines.map(({ ratio, isMeasured }, i) => ({ src: URL.createObjectURL(blobs[i]), ratio, isMeasured: isMeasured && isOriginal }));
    const rowKey = volumes.map(v => v.id).join();
    const report = () => ({
      ...rowReport({ series, volumes, seriesVolumes, lines, setup, ...plan, typedHeightMm: typed.get(series.id), typedWidthMm: typed.get(rowKey) }), focal35, warnings,
    });
    const screen = cutsScreen({
      series, volumes, cuts, isOriginal, onBack, report: isTrial ? report() : null,
      recount: ({ heightMm, widthMm }) => { typed.set(series.id, heightMm).set(rowKey, widthMm); return report(); },
      onQueue: async chosen => {
        const rowId = crypto.randomUUID(), addedAt = Date.now();
        screen.setBusy(true);
        try {
          await images.enqueue(chosen.map(i => ({
            id: crypto.randomUUID(), kind: KIND, volumeId: volumes[i].id, label: `${series.name} ${volumes[i].volNumber}`, blob: blobs[i],
            ratio: cuts[i].isMeasured ? cuts[i].ratio : null, previousUrl: storedImage(volumes[i], KIND), addedAt, rowId,
          })));
        } catch (error) {
          console.error(error);
          screen.setBusy(false);
          screen.setMessage('Nie udało się zapisać zdjęć w pamięci przeglądarki. Zwolnij miejsce i spróbuj ponownie.', true);
          return;
        }
        if (!signal.aborted) again({ text: `W kolejce: ${chosen.length} ${volumesWord(chosen.length)}.` });
      },
    });
    const signal = show(screen.element);
    signal.addEventListener('abort', () => cuts.forEach(cut => URL.revokeObjectURL(cut.src)), { once: true });
  }

  return { open };
}
