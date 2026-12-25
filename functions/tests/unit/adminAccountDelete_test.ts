import { describe, it } from "node:test";
import assert from "node:assert";

import { adminAccountDelete } from "../../src/functions/adminAccountDelete";
import { DELETE_PAGE_SIZE, RESTAURANT_BUDGET_ms } from "../../src/functions/adminAccountDelete/restaurant";
import { fakeAuth, fakeBucket, fakeStore } from "./helpers/fakeAccountDeletion";

const NOW_ms = 1_800_000_000_000;
const RECORD = "admins/owner/system/accountDeletion";
const signedIn = (token: object = {}) => ({ auth: { uid: "owner", token: { email: "o@example.com", auth_time: NOW_ms / 1000, ...token } } });
const started = { [RECORD]: {} };

type World = {
  docs?: Record<string, Record<string, unknown>>;
  users?: Record<string, { customClaims?: Record<string, unknown> }>;
  files?: string[];
  deauthorizeStripe?: (id: string) => Promise<void>;
  now?: () => number;
};

const world = ({ docs = {}, users = { owner: {} }, files = [], deauthorizeStripe, now }: World = {}) => {
  const { db, store } = fakeStore(docs);
  const { auth, users: authUsers } = fakeAuth(users);
  const { bucket, files: stored } = fakeBucket(files);
  const deauthorized: string[] = [];
  const deauthorize = deauthorizeStripe ?? (async (id: string) => void deauthorized.push(id));
  const deps = { db, auth, bucket, deauthorizeStripe: deauthorize, now: now ?? (() => NOW_ms) };
  const call = (data: object, context: object = signedIn()) => adminAccountDelete(deps, { uid: "owner", ...data }, context);
  return { call, deps, store, authUsers, files: stored, deauthorized };
};

const has = (store: Map<string, unknown>, prefix: string) => [...store.keys()].some((key) => key === prefix || key.startsWith(`${prefix}/`));

const shop = (id: string, uid = "owner") => ({
  [`restaurants/${id}`]: { uid, publicFlag: true, deletedFlag: false },
  [`restaurants/${id}/menus/m1`]: {},
  [`restaurants/${id}/orders/o1`]: {},
  [`restaurants/${id}/orders/o1/customer/data`]: {},
});

describe("adminAccountDelete — who may call it", () => {
  const steps = [{ step: "start" }, { step: "restaurant", restaurantId: "shop1" }, { step: "finish" }];

  it("rejects sub accounts, phone users and anonymous calls at every step", async () => {
    const { call, store } = world({ docs: { ...shop("shop1"), ...started } });
    for (const step of steps) {
      await assert.rejects(call(step, signedIn({ parentUid: "boss" })), { code: "failed-precondition" });
      await assert.rejects(call(step, signedIn({ email: undefined, phone_number: "+810000" })), { code: "failed-precondition" });
      await assert.rejects(call(step, {}), { code: "failed-precondition" });
    }
    assert.strictEqual(store.get("restaurants/shop1")?.publicFlag, true);
  });

  it("rejects every step when the signed-in user is not the one who agreed", async () => {
    const { call, store, authUsers } = world({ docs: { ...shop("shop1"), ...started } });
    for (const step of steps) {
      await assert.rejects(call({ ...step, uid: "someone" }), { code: "permission-denied" });
      await assert.rejects(call({ ...step, uid: undefined }), { code: "invalid-argument" });
    }
    assert.strictEqual(store.get("restaurants/shop1")?.publicFlag, true);
    assert.ok(authUsers.has("owner"));
  });

  it("rejects an unknown step or a malformed restaurant id", async () => {
    const { call } = world({ docs: started });
    for (const data of [null, {}, { step: "other" }, { step: "restaurant" }, { step: "restaurant", restaurantId: "a/b" }]) {
      await assert.rejects(adminAccountDelete(world().deps, data, signedIn()), { code: "invalid-argument" });
      await assert.rejects(call(data ?? {}), { code: "invalid-argument" });
    }
  });

  it("needs a started deletion for the restaurant and finish steps", async () => {
    const { call, store, authUsers } = world({ docs: shop("shop1") });
    await assert.rejects(call({ step: "restaurant", restaurantId: "shop1" }), { code: "failed-precondition" });
    await assert.rejects(call({ step: "finish" }), { code: "failed-precondition" });
    assert.ok(store.has("restaurants/shop1/orders/o1"));
    assert.ok(authUsers.has("owner"));
  });
});

describe("adminAccountDelete — start", () => {
  it("rejects a stale sign-in and changes nothing", async () => {
    const { call, store } = world({ docs: shop("shop1") });
    await assert.rejects(call({ step: "start" }, signedIn({ auth_time: NOW_ms / 1000 - 301 })), { code: "failed-precondition" });
    assert.strictEqual(store.has(RECORD), false);
    assert.strictEqual(store.get("restaurants/shop1")?.publicFlag, true);
  });

  it("records the start and closes every own restaurant, deleted ones included", async () => {
    const docs = { ...shop("shop1"), "restaurants/old": { uid: "owner", publicFlag: true, deletedFlag: true }, ...shop("theirs", "other") };
    const { call, store } = world({ docs });
    assert.deepStrictEqual(await call({ step: "start" }), { step: "start", restaurantIds: ["old", "shop1"] });
    assert.ok(store.has(RECORD));
    assert.deepStrictEqual(store.get("restaurants/shop1"), { uid: "owner", publicFlag: false, deletedFlag: true });
    assert.strictEqual(store.get("restaurants/old")?.publicFlag, false);
    assert.strictEqual(store.get("restaurants/theirs")?.publicFlag, true);
  });
});

describe("adminAccountDelete — restaurant", () => {
  const request = { step: "restaurant", restaurantId: "shop1" };

  it("removes the restaurant with everything under it, and nothing else", async () => {
    const docs = {
      ...started,
      ...shop("shop1"),
      ...shop("shop10"),
      "restaurants/shop1/orders/orphan/customer/data": {},
      "requestList/shop1": {},
      "adminConfigs/owner/restaurants/shop1": {},
      "pushInvites/a": { restaurantId: "shop1" },
      "pushInvites/b": { restaurantId: "shop10" },
    };
    const files = ["images/restaurants/shop1/owner/cover.jpg", "images/restaurants/shop10/owner/cover.jpg"];
    const { call, store, files: stored } = world({ docs, files });
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: true, remainingOrders: 0 });
    for (const gone of ["restaurants/shop1", "requestList/shop1", "adminConfigs/owner/restaurants/shop1", "pushInvites/a"]) {
      assert.strictEqual(has(store, gone), false, gone);
    }
    assert.ok(store.has("restaurants/shop10/orders/o1/customer/data"));
    assert.ok(store.has("pushInvites/b"));
    assert.deepStrictEqual([...stored], ["images/restaurants/shop10/owner/cover.jpg"]);
  });

  it("refuses another owner's restaurant", async () => {
    const { call, store } = world({ docs: { ...started, ...shop("shop1", "other") }, files: ["images/restaurants/shop1/x.jpg"] });
    await assert.rejects(call(request), { code: "permission-denied" });
    assert.ok(store.has("restaurants/shop1/orders/o1"));
  });

  it("does nothing for a restaurant that no longer exists", async () => {
    const { call, store } = world({ docs: { ...started, "restaurants/shop1/menus/m1": {} } });
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: true, remainingOrders: 0 });
    assert.ok(store.has("restaurants/shop1/menus/m1"));
  });

  it("returns before the time limit and finishes on later calls", async () => {
    const orders = Object.fromEntries(Array.from({ length: DELETE_PAGE_SIZE * 2 + 1 }, (_, i) => [`restaurants/shop1/orders/x${i}`, {}]));
    let now = NOW_ms;
    const tick = () => (now += RESTAURANT_BUDGET_ms);
    const { call, store } = world({ docs: { ...started, "restaurants/shop1": { uid: "owner" }, ...orders }, now: tick });
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: false, remainingOrders: DELETE_PAGE_SIZE + 1 });
    assert.ok(store.has("restaurants/shop1"));
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: false, remainingOrders: 1 });
    await call(request);
    await call(request);
    assert.strictEqual(has(store, "restaurants/shop1"), false);
  });

  it("keeps the restaurant document while an image is left", async () => {
    const { call, deps, store } = world({ docs: { ...started, ...shop("shop1") }, files: ["images/restaurants/shop1/x.jpg"] });
    deps.bucket.deleteFiles = async () => undefined;
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: false, remainingOrders: 0 });
    assert.ok(store.has("restaurants/shop1"));
  });

  it("keeps the restaurant document while a subcollection is left", async () => {
    const { call, deps, store } = world({ docs: { ...started, ...shop("shop1") } });
    deps.bucket.deleteFiles = async () => void store.set("restaurants/shop1/userLog/late", {});
    assert.deepStrictEqual(await call(request), { step: "restaurant", done: false, remainingOrders: 0 });
    assert.ok(store.has("restaurants/shop1"));
  });
});

describe("adminAccountDelete — finish", () => {
  const childDocs = (uid: string) => ({
    [`admins/owner/children/${uid}`]: { accepted: true },
    [`admins/${uid}`]: {},
    [`admins/${uid}/messages/childInvitationowner`]: { type: "childInvitation", fromUid: "owner" },
    [`adminConfigs/${uid}`]: {},
    [`owners/${uid}`]: {},
  });

  it("refuses while a restaurant is left", async () => {
    const { call, authUsers } = world({ docs: { ...started, "restaurants/shop1": { uid: "owner", deletedFlag: true } } });
    await assert.rejects(call({ step: "finish" }), { code: "failed-precondition" });
    assert.ok(authUsers.has("owner"));
  });

  it("deletes only the sub accounts that accepted this owner, whatever Firestore says", async () => {
    const docs = { ...started, ...childDocs("mine"), ...childDocs("pending"), ...childDocs("elsewhere"), "admins/owner": {} };
    const users = { owner: {}, mine: { customClaims: { parentUid: "owner" } }, pending: {}, elsewhere: { customClaims: { parentUid: "boss" } } };
    const { call, store, authUsers } = world({ docs, users });
    assert.deepStrictEqual(await call({ step: "finish" }), { step: "finish" });
    assert.deepStrictEqual([...authUsers.keys()], ["pending", "elsewhere"]);
    for (const gone of ["admins/mine", "adminConfigs/mine", "owners/mine", "admins/owner"]) {
      assert.strictEqual(has(store, gone), false, gone);
    }
    for (const uid of ["pending", "elsewhere"]) {
      assert.ok(store.has(`admins/${uid}`) && store.has(`adminConfigs/${uid}`) && store.has(`owners/${uid}`), uid);
      assert.strictEqual(store.has(`admins/${uid}/messages/childInvitationowner`), false);
    }
  });

  it("clears the links of a child without an Auth account and skips itself", async () => {
    const docs = { ...started, ...childDocs("ghost"), "admins/owner/children/owner": {} };
    const { call, store } = world({ docs });
    await call({ step: "finish" });
    assert.strictEqual(store.has("admins/ghost/messages/childInvitationowner"), false);
    assert.strictEqual(has(store, "admins/owner"), false);
    assert.ok(store.has("admins/ghost"));
  });

  it("stops when a child cannot be looked up, then completes on a retry", async () => {
    const users = { owner: {}, mine: { customClaims: { parentUid: "owner" } } };
    const { call, deps, store, authUsers } = world({ docs: { ...started, ...childDocs("mine") }, users });
    const getUser = deps.auth.getUser;
    deps.auth.getUser = async () => {
      throw new Error("auth is down");
    };
    await assert.rejects(call({ step: "finish" }), { code: "internal" });
    assert.ok(store.has("admins/owner/children/mine") && store.has("admins/mine") && authUsers.has("owner"));
    deps.auth.getUser = getUser;
    await call({ step: "finish" });
    assert.strictEqual(authUsers.size, 0);
  });

  it("removes the invitations a deleted sub account had received from others", async () => {
    const { call, store } = world({
      docs: {
        ...started,
        "admins/owner/children/kid": {},
        "admins/kid/messages/childInvitationother": { type: "childInvitation", fromUid: "other" },
        "admins/other/children/kid": { email: "kid@example.com" },
      },
      users: { owner: {}, kid: { customClaims: { parentUid: "owner" } } },
    });
    await call({ step: "finish" });
    assert.strictEqual(store.has("admins/other/children/kid"), false);
  });

  it("keeps the link to a sub account until its Auth account is gone", async () => {
    const { call, deps, store, authUsers } = world({
      docs: {
        ...started,
        "admins/owner/children/kid": {},
        "admins/kid/messages/childInvitationowner": { type: "childInvitation", fromUid: "owner" },
      },
      users: { owner: {}, kid: { customClaims: { parentUid: "owner" } } },
    });
    const auth = { ...deps.auth, deleteUser: () => Promise.reject(new Error("unavailable")) };
    await assert.rejects(adminAccountDelete({ ...deps, auth }, { uid: "owner", step: "finish" }, signedIn()), { code: "internal" });
    assert.strictEqual(store.has("admins/owner/children/kid"), true);
    await call({ step: "finish" });
    assert.strictEqual(authUsers.size, 0);
  });

  it("removes the invitations this account had received", async () => {
    const docs = { ...started, "admins/owner/messages/childInvitationboss": { type: "childInvitation", fromUid: "boss" }, "admins/boss/children/owner": {} };
    const { call, store } = world({ docs });
    await call({ step: "finish" });
    assert.strictEqual(store.has("admins/boss/children/owner"), false);
  });

  it("disconnects Stripe, and carries on when that fails", async () => {
    const docs = { ...started, "admins/owner/system/stripe": { auth: { stripe_user_id: "acct_1" } } };
    const ok = world({ docs });
    await ok.call({ step: "finish" });
    assert.deepStrictEqual(ok.deauthorized, ["acct_1"]);

    const failing = world({
      docs,
      deauthorizeStripe: async () => {
        throw new Error("stripe is down");
      },
    });
    await failing.call({ step: "finish" });
    assert.strictEqual(failing.authUsers.size, 0);
    assert.strictEqual(has(failing.store, "admins/owner"), false);
  });

  it("disconnects the Stripe of deleted sub accounts, and leaves the others alone", async () => {
    const stripe = (uid: string) => ({ [`admins/${uid}/system/stripe`]: { auth: { stripe_user_id: `acct_${uid}` } } });
    const docs = { ...started, ...childDocs("mine"), ...childDocs("pending"), ...stripe("mine"), ...stripe("pending") };
    const { call, store, deauthorized } = world({ docs, users: { owner: {}, mine: { customClaims: { parentUid: "owner" } }, pending: {} } });
    await call({ step: "finish" });
    assert.deepStrictEqual(deauthorized, ["acct_mine"]);
    assert.ok(store.has("admins/pending/system/stripe"));
  });

  const ownData = {
    ...started,
    "admins/owner": {},
    "admins/owner/private/profile": {},
    "admins/owner/system/stripe": {},
    "admins/owner/system/other/logs/a": {},
  };

  it("keeps the record when only the Auth deletion fails, and completes on a retry", async () => {
    const { call, deps, store, authUsers } = world({ docs: ownData });
    const deleteUser = deps.auth.deleteUser;
    deps.auth.deleteUser = async () => {
      throw new Error("auth is down");
    };
    await assert.rejects(call({ step: "finish" }), { code: "internal" });
    assert.deepStrictEqual([...store.keys()], [RECORD]);
    assert.ok(authUsers.has("owner"));
    deps.auth.deleteUser = deleteUser;
    await call({ step: "finish" });
    assert.strictEqual(authUsers.size, 0);
    assert.strictEqual(has(store, "admins/owner"), false);
  });

  it("succeeds again after completion", async () => {
    const { call, store } = world({ docs: ownData });
    await call({ step: "finish" });
    assert.strictEqual(has(store, "admins/owner"), false);
    assert.deepStrictEqual(await call({ step: "finish" }), { step: "finish" });
  });

  it("succeeds when the Auth account is gone but the record is left", async () => {
    const { call, store } = world({ docs: started, users: {} });
    assert.deepStrictEqual(await call({ step: "finish" }), { step: "finish" });
    assert.strictEqual(store.has(RECORD), false);
  });

  it("refuses without a record while the Auth account exists, or cannot be looked up", async () => {
    const { call, deps, store } = world({ docs: { "admins/owner": {} } });
    await assert.rejects(call({ step: "finish" }), { code: "failed-precondition" });
    deps.auth.getUser = async () => {
      throw new Error("auth is down");
    };
    await assert.rejects(call({ step: "finish" }), { code: "internal" });
    assert.ok(store.has("admins/owner"));
  });
});
