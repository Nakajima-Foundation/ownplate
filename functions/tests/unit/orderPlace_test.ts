import { describe, it } from "node:test";
import assert from "node:assert";

import { place } from "../../src/functions/order/orderPlace";
import { order_status } from "../../src/common/constant";
import { fakeFirestore } from "./helpers/fakeFirestore";

const RESTAURANT = "shop1";
const ORDER = "order1";
const orderPath = `restaurants/${RESTAURANT}/orders/${ORDER}`;
const signedIn = { auth: { uid: "customer1", token: { phone_number: "+819012345678" } } };
const request = { restaurantId: RESTAURANT, orderId: ORDER, timeToPickup: { seconds: 4_000_000_000, nanoseconds: 0 } };

const world = (shop: object) => ({
  [`restaurants/${RESTAURANT}`]: { uid: "owner1", ...shop },
  [orderPath]: { status: order_status.validation_ok, uid: "customer1", total: 500 },
});

describe("orderPlace — 削除済みの店舗", () => {
  // 店頭払いを受け付ける店なら確定まで進める。断る理由が deletedFlag だけであることを見る。
  const payment = { "admins/owner1/public/payment": { inStore: true } };

  it("refuses an order that was validated before the restaurant was deleted", async () => {
    for (const payStripe of [false, true]) {
      const { db, store } = fakeFirestore({ ...world({ deletedFlag: true, publicFlag: false }), ...payment });
      await assert.rejects(place(db, { ...request, payStripe }, signedIn), { code: "failed-precondition", message: "This restaurant has been deleted." });
      assert.strictEqual(store.get(orderPath)?.status, order_status.validation_ok);
    }
  });

  it("goes on to the next check when the restaurant is not deleted, or has no flag", async () => {
    for (const shop of [{ deletedFlag: false }, {}]) {
      const { db } = fakeFirestore(world(shop));
      await assert.rejects(place(db, request, signedIn), { code: "invalid-argument" });
    }
  });
});
