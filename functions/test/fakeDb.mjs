// A tiny in-memory stand-in for Firestore, just big enough to run the real
// Cloud Functions in tests without the emulator. A throw inside a transaction
// discards its writes, as in the real thing.
import assert from "node:assert/strict";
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
  const snapshotOf = (path, id) => ({
    exists: store.has(path),
    id,
    data: () => store.get(path),
    get ref() {
      return refForPath(path);
    },
  });
  const refForPath = (path) => {
    const slash = path.lastIndexOf("/");
    return ref(path.slice(0, slash), path.slice(slash + 1));
  };
  const ref = (collection, id) => {
    const path = `${collection}/${id}`;
    return {
      id,
      path,
      get: async () => snapshotOf(path, id),
      // Direct (non-transactional) writes, with Firestore's failure behaviour.
      set: async (data) => apply(path, data, false),
      delete: async () => {
        store.delete(path);
      },
      create: async (data) => {
        if (store.has(path)) {
          const error = new Error(`Document already exists: ${path}`);
          error.code = "already-exists";
          throw error;
        }
        apply(path, data, false);
      },
      update: async (data) => {
        if (!store.has(path)) {
          const error = new Error(`No document to update: ${path}`);
          error.code = "not-found";
          throw error;
        }
        apply(path, data, true);
      },
    };
  };
  // A minimal query: equality filters and a limit, over one collection.
  const queryFor = (collection, filters = [], max = Infinity) => ({
    where: (field, op, value) => {
      assert.equal(op, "==", "the fake only supports == filters");
      return queryFor(collection, [...filters, [field, value]], max);
    },
    limit: (n) => queryFor(collection, filters, n),
    get: async () => {
      const docs = [];
      for (const [path, data] of store.entries()) {
        const rest = path.startsWith(`${collection}/`) ? path.slice(collection.length + 1) : null;
        if (rest === null || rest.includes("/")) continue;
        if (filters.every(([field, value]) => data[field] === value)) docs.push(snapshotOf(path, rest));
      }
      const limited = docs.slice(0, max);
      return { docs: limited, empty: limited.length === 0, size: limited.length };
    },
  });
  let counter = 0;
  return {
    seed: (path, data) => store.set(path, data),
    remove: (path) => store.delete(path),
    read: (path) => store.get(path),
    entries: () => store.entries(),
    collection: (name) => ({
      doc: (id) => ref(name, id ?? `auto-${++counter}`),
      add: async (data) => {
        const created = ref(name, `auto-${++counter}`);
        await created.create(data);
        return created;
      },
      ...queryFor(name),
    }),
    runTransaction: async (fn) => {
      const writes = [];
      const creates = [];
      const updates = [];
      let wrote = false;
      const write = (fn2) => {
        wrote = true;
        writes.push(fn2);
      };
      const tx = {
        // Real Firestore refuses a read once the transaction has written.
        get: async (r) => {
          if (wrote) {
            throw new Error("Firestore transactions require all reads to be executed before all writes.");
          }
          return r.get();
        },
        update: (r, data) => {
          updates.push(r.path);
          write(() => apply(r.path, data, true));
        },
        set: (r, data, options) => write(() => apply(r.path, data, options?.merge === true)),
        delete: (r) => write(() => store.delete(r.path)),
        create: (r, data) => {
          creates.push(r.path);
          write(() => apply(r.path, data, false));
        },
      };
      const result = await fn(tx); // a throw here discards every write
      // Like Firestore, creating a document that already exists, or updating
      // one that does not, fails the whole transaction and nothing is written.
      for (const path of creates) {
        if (store.has(path)) {
          const error = new Error(`Document already exists: ${path}`);
          error.code = "already-exists";
          throw error;
        }
      }
      for (const path of updates) {
        if (!store.has(path) && !creates.includes(path)) {
          const error = new Error(`No document to update: ${path}`);
          error.code = "not-found";
          throw error;
        }
      }
      writes.forEach((w) => w());
      return result;
    },
  };
}
