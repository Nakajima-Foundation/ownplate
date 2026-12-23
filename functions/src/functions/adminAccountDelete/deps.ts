import { Firestore } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";

import { AuthUsers } from "../../lib/authUser";

export type ImageBucket = {
  deleteFiles: (query: { prefix: string }) => Promise<unknown>;
  getFiles: (query: { prefix: string; maxResults: number; autoPaginate: boolean }) => Promise<[unknown[], ...unknown[]]>;
};

export type AccountDeleteDeps = {
  db: Firestore;
  auth: AuthUsers;
  bucket: ImageBucket;
  deauthorizeStripe: (stripeUserId: string) => Promise<void>;
  now: () => number;
};

export const deletionRecordPath = (uid: string) => `admins/${uid}/system/accountDeletion`;

export const requireDeletionRecord = async (db: Firestore, uid: string): Promise<void> => {
  const record = await db.doc(deletionRecordPath(uid)).get();
  if (!record.exists) {
    throw new HttpsError("failed-precondition", "Account deletion has not been started.");
  }
};
