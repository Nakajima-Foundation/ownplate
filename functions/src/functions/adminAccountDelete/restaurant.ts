import { CollectionReference, DocumentReference, Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

import { createTimeBudget, restaurantImagePrefix } from "../../lib/adminAccountDeleteRules";
import { PUSH_INVITE_COLLECTION } from "../notify/pushInviteFormat";
import { AccountDeleteDeps, ImageBucket, requireDeletionRecord } from "./deps";

export const RESTAURANT_BUDGET_ms = 40 * 1000;
export const DELETE_PAGE_SIZE = 50;

type HasTime = () => boolean;

// 位置は覚えず、毎回残っている先頭から消す。どこで止まっても、次の呼び出しが続きになる。
const drainCollection = async (db: Firestore, collection: CollectionReference, hasTime: HasTime): Promise<boolean> => {
  const page = await collection.limit(DELETE_PAGE_SIZE).select().get();
  if (page.empty) {
    // 文書だけ消えて配下が残ったものは query に出てこないので、コレクションごと消す
    await db.recursiveDelete(collection);
    return true;
  }
  await Promise.all(page.docs.map((doc) => db.recursiveDelete(doc.ref)));
  return hasTime() ? drainCollection(db, collection, hasTime) : false;
};

const emptyRestaurant = async (db: Firestore, restaurant: DocumentReference, hasTime: HasTime): Promise<boolean> => {
  if (!(await drainCollection(db, restaurant.collection("orders"), hasTime))) {
    return false;
  }
  for (const collection of await restaurant.listCollections()) {
    if (!(await drainCollection(db, collection, hasTime))) {
      return false;
    }
  }
  return true;
};

const deleteReferences = async (db: Firestore, uid: string, restaurantId: string): Promise<void> => {
  const invites = await db.collection(PUSH_INVITE_COLLECTION).where("restaurantId", "==", restaurantId).get();
  await Promise.all([
    db.doc(`requestList/${restaurantId}`).delete(),
    db.doc(`adminConfigs/${uid}/restaurants/${restaurantId}`).delete(),
    ...invites.docs.map((invite) => invite.ref.delete()),
  ]);
};

const hasLeftovers = async (bucket: ImageBucket, restaurant: DocumentReference): Promise<boolean> => {
  const collections = await restaurant.listCollections();
  const [images] = await bucket.getFiles({ prefix: restaurantImagePrefix(restaurant.id), maxResults: 1, autoPaginate: false });
  return collections.length > 0 || images.length > 0;
};

const unfinished = async (restaurant: DocumentReference) => {
  const orders = await restaurant.collection("orders").count().get();
  return { done: false, remainingOrders: orders.data().count };
};

// 店舗の文書は最後。先に消えると、再開したときに本人の店舗だと確かめられなくなる。
const eraseRestaurant = async (deps: AccountDeleteDeps, uid: string, restaurant: DocumentReference) => {
  const hasTime = createTimeBudget(deps.now, RESTAURANT_BUDGET_ms);
  if (!(await emptyRestaurant(deps.db, restaurant, hasTime))) {
    return await unfinished(restaurant);
  }
  await deps.bucket.deleteFiles({ prefix: restaurantImagePrefix(restaurant.id) });
  await deleteReferences(deps.db, uid, restaurant.id);
  if (await hasLeftovers(deps.bucket, restaurant)) {
    return await unfinished(restaurant);
  }
  await restaurant.delete();
  return { done: true, remainingOrders: 0 };
};

export const deleteRestaurant = async (deps: AccountDeleteDeps, uid: string, restaurantId: string) => {
  await requireDeletionRecord(deps.db, uid);
  const restaurant = deps.db.doc(`restaurants/${restaurantId}`);
  const snapshot = await restaurant.get();
  if (!snapshot.exists) {
    return { done: true, remainingOrders: 0 };
  }
  if (snapshot.data()?.uid !== uid) {
    throw new HttpsError("permission-denied", "The user does not have an authority to perform this operation.");
  }
  return await eraseRestaurant(deps, uid, restaurant);
};
