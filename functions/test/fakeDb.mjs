// A tiny in-memory stand-in for Firestore, just big enough to run the real
// Cloud Functions in tests without the emulator. A throw inside a transaction
// discards its writes, as in the real thing.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { FieldValue } = require("firebase-admin/firestore");

const DELETE = FieldValue.delete();
const TIMESTAMP = FieldValue.serverTimestamp();

export function createFakeDb() {
  const store = new Map();
  const key = (path) => path;
  const apply = (path, patch, merge) => {
    const current = store.get(key(path));
    const next = merge && current ? { ...current } : {};
    for (const [field, value] of Object.entries(patch)) {
      if (value === DELETE) delete next[field];
      else next[field] = value === TIMESTAMP ? new Date() : value;
    }
    store.set(key(path), next);
  };
  const ref = (collection, id) => {
    const path = `${collection}/${id}`;
    return {
      id,
      path,
      get: async () => ({ exists: store.has(path), id, data: () => store.get(path), ref: { path } }),
    };
  };
  let counter = 0;
  return {
    seed: (path, data) => store.set(path, data),
    read: (path) => store.get(path),
    entries: () => store.entries(),
    collection: (name) => ({ doc: (id) => ref(name, id ?? `auto-${++counter}`) }),
    runTransaction: async (fn) => {
      const writes = [];
      const creates = [];
      const tx = {
        get: async (r) => r.get(),
        update: (r, data) => writes.push(() => apply(r.path, data, true)),
        set: (r, data, options) => writes.push(() => apply(r.path, data, options?.merge === true)),
        delete: (r) => writes.push(() => store.delete(r.path)),
        create: (r, data) => {
          creates.push(r.path);
          writes.push(() => apply(r.path, data, false));
        },
      };
      const result = await fn(tx); // a throw here discards every write
      // Like Firestore, creating a document that already exists fails the
      // whole transaction, and nothing is written.
      for (const path of creates) {
        if (store.has(path)) {
          const error = new Error(`Document already exists: ${path}`);
          error.code = "already-exists";
          throw error;
        }
      }
      writes.forEach((write) => write());
      return result;
    },
  };
}
