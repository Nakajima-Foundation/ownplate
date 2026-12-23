// アカウント削除が使う操作だけを持つ、メモリ上の偽の Firestore / Storage / Auth。
// 本物の recursiveDelete の振る舞いはエミュレーターで確かめるもので、ここでは path の前方一致で代える。
type Fields = Record<string, unknown>;
type Filter = [string, unknown];
type FakeSnapshot = { exists: boolean; id: string; ref: FakeDoc; data: () => Fields | undefined };
type FakeDoc = {
  path: string;
  id: string;
  get: () => Promise<FakeSnapshot>;
  set: (data: Fields) => Promise<void>;
  update: (data: Fields) => Promise<void>;
  delete: () => Promise<void>;
  collection: (name: string) => unknown;
  listCollections: () => Promise<{ id: string }[]>;
};
export type FakeUser = { customClaims?: Fields };

const authError = (code: string) => Object.assign(new Error(code), { code });

export const fakeStore = (initial: Record<string, Fields>) => {
  const store = new Map<string, Fields>(Object.entries(structuredClone(initial)));

  const childPaths = (path: string) => [...store.keys()].filter((key) => key.startsWith(`${path}/`) && key.slice(path.length + 1).split("/").length === 1).sort();

  const snapshot = (path: string): FakeSnapshot => ({ exists: store.has(path), id: path.split("/").pop() ?? "", ref: docRef(path), data: () => structuredClone(store.get(path)) });

  const query = (path: string, filters: Filter[], max: number) => {
    const matched = () =>
      childPaths(path)
        .filter((key) => filters.every(([field, value]) => store.get(key)?.[field] === value))
        .slice(0, max);
    return {
      path,
      id: path.split("/").pop() ?? "",
      listDocuments: async () => {
        const ids = [...store.keys()].filter((key) => key.startsWith(`${path}/`)).map((key) => key.slice(path.length + 1).split("/")[0]);
        return [...new Set(ids)].map((id) => ({ path: `${path}/${id}` }));
      },
      where: (field: string, _operator: "==", value: unknown) => query(path, [...filters, [field, value]], max),
      limit: (limit: number) => query(path, filters, limit),
      select: () => query(path, filters, max),
      get: async () => ({ empty: matched().length === 0, docs: matched().map(snapshot) }),
      count: () => ({ get: async () => ({ data: () => ({ count: matched().length }) }) }),
    };
  };

  const docRef = (path: string): FakeDoc => ({
    path,
    id: path.split("/").pop() ?? "",
    get: async () => snapshot(path),
    set: async (data: Fields) => void store.set(path, structuredClone(data)),
    update: async (data: Fields) => void store.set(path, { ...store.get(path), ...structuredClone(data) }),
    delete: async () => void store.delete(path),
    collection: (name: string) => query(`${path}/${name}`, [], Infinity),
    listCollections: async () => {
      const names = [...store.keys()].filter((key) => key.startsWith(`${path}/`)).map((key) => key.slice(path.length + 1).split("/")[0]);
      return [...new Set(names)].map((name) => query(`${path}/${name}`, [], Infinity));
    },
  });

  const db = {
    doc: docRef,
    collection: (path: string) => query(path, [], Infinity),
    recursiveDelete: async (ref: { path: string }) => {
      [...store.keys()].filter((key) => key === ref.path || key.startsWith(`${ref.path}/`)).forEach((key) => store.delete(key));
    },
  };
  return { db, store };
};

export const fakeBucket = (names: string[]) => {
  const files = new Set(names);
  const matched = (prefix: string) => [...files].filter((name) => name.startsWith(prefix));
  const bucket = {
    deleteFiles: async ({ prefix }: { prefix: string }) => matched(prefix).forEach((name) => files.delete(name)),
    getFiles: async ({ prefix }: { prefix: string }): Promise<[string[]]> => [matched(prefix)],
  };
  return { bucket, files };
};

export const fakeAuth = (initial: Record<string, FakeUser>) => {
  const users = new Map<string, FakeUser>(Object.entries(initial));
  const auth = {
    getUser: async (uid: string) => {
      const user = users.get(uid);
      if (!user) {
        throw authError("auth/user-not-found");
      }
      return user;
    },
    deleteUser: async (uid: string) => {
      if (!users.delete(uid)) {
        throw authError("auth/user-not-found");
      }
    },
  };
  return { auth, users };
};
