import { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

import { deleteAuthUser, findAuthUser } from "../../lib/authUser";
import { stripeUserIdOf } from "../../lib/stripeAccount";
import { isChildOf } from "../../lib/subAccountClaims";
import { log_error } from "../../lib/utils";
import { validateFirebaseId } from "../../lib/validator";
import { AccountDeleteDeps, deletionRecordPath, requireDeletionRecord } from "./deps";

const requireNoRestaurants = async (db: Firestore, uid: string): Promise<void> => {
  const remaining = await db.collection("restaurants").where("uid", "==", uid).limit(1).get();
  if (!remaining.empty) {
    throw new HttpsError("failed-precondition", "Some restaurants have not been deleted yet.");
  }
};

// admins は最後。途中で失敗しても、配下の記録から続きを辿れるようにする。
const deleteAdminData = async (db: Firestore, uid: string): Promise<void> => {
  await db.recursiveDelete(db.doc(`adminConfigs/${uid}`));
  await db.recursiveDelete(db.doc(`owners/${uid}`));
  await db.recursiveDelete(db.doc(`admins/${uid}`));
};

// 削除の記録だけは残す。Auth を消せなかったときに「途中」と分かり、finish をやり直せるようにするため。
const deleteOwnData = async (db: Firestore, uid: string): Promise<void> => {
  await db.recursiveDelete(db.doc(`adminConfigs/${uid}`));
  await db.recursiveDelete(db.doc(`owners/${uid}`));
  const admin = db.doc(`admins/${uid}`);
  const collections = await admin.listCollections();
  await Promise.all(collections.filter((collection) => collection.id !== "system").map((collection) => db.recursiveDelete(collection)));
  const systemDocs = await admin.collection("system").listDocuments();
  await Promise.all(systemDocs.filter((doc) => doc.path !== deletionRecordPath(uid)).map((doc) => db.recursiveDelete(doc)));
  await admin.delete();
};

// 記録は最後に消すので、記録も Auth も無ければ削除は終わっている（応答だけが届かなかった再試行）。
const isAlreadyDeleted = async (deps: AccountDeleteDeps, uid: string): Promise<boolean> => {
  const record = await deps.db.doc(deletionRecordPath(uid)).get();
  return !record.exists && (await findAuthUser(deps.auth, uid)) === null;
};

// 今の親の紐づけは残す。Auth を消す前に失うと、途中で止まったときに再開で見つけられない。
const leaveInviters = async (db: Firestore, uid: string, parentUid?: string): Promise<void> => {
  const invitations = await db.collection(`admins/${uid}/messages`).where("type", "==", "childInvitation").get();
  const inviters: string[] = invitations.docs.map((invitation) => String(invitation.data().fromUid)).filter(validateFirebaseId);
  await Promise.all(inviters.filter((inviter) => inviter !== parentUid).map((inviter) => db.doc(`admins/${inviter}/children/${uid}`).delete()));
};

const disconnectStripe = async (deps: AccountDeleteDeps, uid: string): Promise<void> => {
  const stripeUserId = stripeUserIdOf((await deps.db.doc(`admins/${uid}/system/stripe`).get()).data());
  if (!stripeUserId) {
    return;
  }
  try {
    await deps.deauthorizeStripe(stripeUserId);
  } catch (error) {
    // 解除できなくても削除は止めない。Stripe のアカウントは店舗側で管理する。
    log_error(error instanceof Error ? error : new Error(String(error)));
  }
};

// 承諾していない相手のデータと Auth には触れない。招待を送るだけで他人を消せてしまうため。
const removeChild = async (deps: AccountDeleteDeps, uid: string, childUid: string): Promise<void> => {
  const child = await findAuthUser(deps.auth, childUid);
  if (child && isChildOf(child.customClaims, uid)) {
    await leaveInviters(deps.db, childUid, uid);
    await disconnectStripe(deps, childUid);
    await deleteAdminData(deps.db, childUid);
    await deleteAuthUser(deps.auth, childUid);
  }
  await deps.db.doc(`admins/${childUid}/messages/childInvitation${uid}`).delete();
  await deps.db.doc(`admins/${uid}/children/${childUid}`).delete();
};

const removeChildren = async (deps: AccountDeleteDeps, uid: string): Promise<void> => {
  const children = await deps.db.collection(`admins/${uid}/children`).get();
  for (const child of children.docs) {
    if (child.id !== uid) {
      await removeChild(deps, uid, child.id);
    }
  }
};

export const finishDeletion = async (deps: AccountDeleteDeps, uid: string): Promise<void> => {
  if (await isAlreadyDeleted(deps, uid)) {
    return;
  }
  await requireDeletionRecord(deps.db, uid);
  await requireNoRestaurants(deps.db, uid);
  await removeChildren(deps, uid);
  await leaveInviters(deps.db, uid);
  await disconnectStripe(deps, uid);
  await deleteOwnData(deps.db, uid);
  await deleteAuthUser(deps.auth, uid);
  await deps.db.doc(deletionRecordPath(uid)).delete();
};
