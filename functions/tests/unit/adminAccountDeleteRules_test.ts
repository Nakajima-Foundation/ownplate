import { describe, it } from "node:test";
import assert from "node:assert";

import { createTimeBudget, isRecentlyAuthenticated, isRestaurantId, restaurantImagePrefix, REAUTH_WINDOW_ms } from "../../src/lib/adminAccountDeleteRules";
import { deleteAuthUser, findAuthUser, isUserNotFound } from "../../src/lib/authUser";
import { stripeUserIdOf } from "../../src/lib/stripeAccount";

const NOW_ms = 1_800_000_000_000;
const signedInAt = (age_ms: number) => (NOW_ms - age_ms) / 1000;
const failing = (code: string) => async () => {
  throw Object.assign(new Error(code), { code });
};

describe("isRecentlyAuthenticated", () => {
  it("accepts a sign-in up to the window", () => {
    assert.strictEqual(isRecentlyAuthenticated(signedInAt(0), NOW_ms), true);
    assert.strictEqual(isRecentlyAuthenticated(signedInAt(REAUTH_WINDOW_ms), NOW_ms), true);
  });

  it("rejects an older sign-in", () => {
    assert.strictEqual(isRecentlyAuthenticated(signedInAt(REAUTH_WINDOW_ms + 1000), NOW_ms), false);
  });

  it("rejects a missing or non-numeric auth_time", () => {
    assert.strictEqual(isRecentlyAuthenticated(undefined, NOW_ms), false);
    assert.strictEqual(isRecentlyAuthenticated(null, NOW_ms), false);
    assert.strictEqual(isRecentlyAuthenticated(String(signedInAt(0)), NOW_ms), false);
  });
});

describe("createTimeBudget", () => {
  it("runs out once the clock reaches the budget", () => {
    let now = 100;
    const hasTime = createTimeBudget(() => now, 10);
    assert.strictEqual(hasTime(), true);
    now = 109;
    assert.strictEqual(hasTime(), true);
    now = 110;
    assert.strictEqual(hasTime(), false);
  });
});

describe("restaurant ids", () => {
  it("ends the image prefix with a slash", () => {
    assert.strictEqual(restaurantImagePrefix("shop1"), "images/restaurants/shop1/");
  });

  it("accepts ids that were not generated automatically", () => {
    for (const id of ["shop1", "shop-1", "shop_1", "店舗"]) {
      assert.strictEqual(isRestaurantId(id), true, id);
    }
  });

  it("rejects ids that could widen the prefix or escape it", () => {
    for (const id of ["", "a/b", "..", "shop1/", undefined, null, 1, ["shop1"]]) {
      assert.strictEqual(isRestaurantId(id), false, String(id));
    }
    assert.throws(() => restaurantImagePrefix(""));
  });
});

describe("auth user lookups", () => {
  it("recognizes only auth/user-not-found", () => {
    assert.strictEqual(isUserNotFound({ code: "auth/user-not-found" }), true);
    assert.strictEqual(isUserNotFound({ code: "auth/internal-error" }), false);
    assert.strictEqual(isUserNotFound(null), false);
    assert.strictEqual(isUserNotFound("auth/user-not-found"), false);
  });

  it("returns null only when the user does not exist", async () => {
    assert.strictEqual(await findAuthUser({ getUser: failing("auth/user-not-found") }, "u"), null);
    await assert.rejects(findAuthUser({ getUser: failing("auth/internal-error") }, "u"), /internal-error/);
  });

  it("treats deleting a missing user as done, but not other failures", async () => {
    await deleteAuthUser({ deleteUser: failing("auth/user-not-found") }, "u");
    await assert.rejects(deleteAuthUser({ deleteUser: failing("auth/internal-error") }, "u"), /internal-error/);
  });
});

describe("stripeUserIdOf", () => {
  it("reads both stored shapes", () => {
    assert.strictEqual(stripeUserIdOf({ auth: { stripe_user_id: "acct_new" } }), "acct_new");
    assert.strictEqual(stripeUserIdOf({ stripe_user_id: "acct_old" }), "acct_old");
  });

  it("returns undefined without a connection", () => {
    assert.strictEqual(stripeUserIdOf(undefined), undefined);
    assert.strictEqual(stripeUserIdOf({}), undefined);
  });
});
