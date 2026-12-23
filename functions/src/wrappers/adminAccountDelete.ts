import { onCall } from "firebase-functions/v2/https";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

import { firebaseConfig, ownPlateConfig } from "../common/project";
import { adminAccountDelete } from "../functions/adminAccountDelete";
import * as utils from "../lib/utils";
import { enforceAppCheck, requireAppCheck, secretKeys } from "./firebase";

const db = getFirestore();

const deauthorizeStripe = async (stripeUserId: string): Promise<void> => {
  const client_id = ownPlateConfig.stripe.clientId;
  if (!client_id) {
    throw new Error("No Stripe client.");
  }
  await utils.get_stripe_v2().oauth.deauthorize({ client_id, stripe_user_id: stripeUserId });
};

export default onCall(
  {
    region: "asia-northeast1",
    memory: "1GiB",
    timeoutSeconds: 540,
    enforceAppCheck,
    maxInstances: 5,
    secrets: secretKeys,
  },
  async (context) => {
    requireAppCheck(context);
    // 画面がアップロードする先と同じバケットを指す。違うと、画像が残ったまま成功扱いになる。
    const bucket = getStorage().bucket(firebaseConfig.storageBucket);
    const deps = { db, auth: getAuth(), bucket, deauthorizeStripe, now: Date.now };
    return await adminAccountDelete(deps, context.data, context);
  },
);
