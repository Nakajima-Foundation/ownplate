import { FieldValue, Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

import { isRecentlyAuthenticated } from "../../lib/adminAccountDeleteRules";
import { AccountDeleteDeps, deletionRecordPath } from "./deps";

const closeRestaurants = async (db: Firestore, uid: string): Promise<string[]> => {
  // deletedFlag で絞らない。以前に削除した店舗もデータは残っている。
  const restaurants = await db.collection("restaurants").where("uid", "==", uid).get();
  await Promise.all(restaurants.docs.map((restaurant) => restaurant.ref.update({ publicFlag: false, deletedFlag: true })));
  return restaurants.docs.map((restaurant) => restaurant.id);
};

export const startDeletion = async (deps: AccountDeleteDeps, uid: string, authTime_sec: unknown) => {
  if (!isRecentlyAuthenticated(authTime_sec, deps.now())) {
    throw new HttpsError("failed-precondition", "Please sign in again before deleting the account.");
  }
  await deps.db.doc(deletionRecordPath(uid)).set({ startedAt: FieldValue.serverTimestamp() });
  return await closeRestaurants(deps.db, uid);
};
