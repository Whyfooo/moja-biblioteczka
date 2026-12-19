// Where the picture queue is kept: IndexedDB, so photos survive closing the page. The rules are in js/queueflow.js.
const STORE = 'entries';

const done = request => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

async function open(name) {
  const request = indexedDB.open(name, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
  return done(request);
}

/**
 * { read(), update(change) }. `change` gets all entries and returns the new list, see js/queueflow.js. Reading and writing is one
 * transaction, so two open tabs cannot lose each other's photos. `change` must not wait for anything.
 */
export function createQueue(name = 'biblioteczka-obrazy') {
  let opened;
  const database = () => (opened ??= open(name).catch(error => { opened = null; throw error; }));
  return {
    async read() {
      return done((await database()).transaction(STORE).objectStore(STORE).getAll());
    },
    async update(change) {
      const transaction = (await database()).transaction(STORE, 'readwrite');
      const finished = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = transaction.onabort = () => reject(transaction.error ?? new Error('aborted'));
      });
      finished.catch(() => {}); // reported below; here only so that an earlier throw does not leave it unhandled
      const store = transaction.objectStore(STORE);
      const before = await done(store.getAll());
      let after;
      try { after = change(before); } catch (error) { transaction.abort(); throw error; }
      const kept = new Set(after.map(e => e.id));
      for (const entry of before) if (!kept.has(entry.id)) store.delete(entry.id);
      for (const entry of after) if (!before.includes(entry)) store.put(entry);
      await finished;
      return after;
    },
  };
}

/** Trial mode: the same queue, but only in memory and gone after a reload. */
export function createTrialQueue() {
  let entries = [];
  return { read: async () => entries, update: async change => (entries = change(entries)) };
}

/** Will the browser keep the queue when it runs out of space? false also when it cannot tell. */
export const isPersistent = async () => Boolean(await navigator.storage?.persisted?.().catch(() => false));

/** Asks the browser to keep the queue. Some browsers ask the user. Returns whether it agreed. */
export const askToPersist = async () => Boolean(await navigator.storage?.persist?.().catch(() => false));
