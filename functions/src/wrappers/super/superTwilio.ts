import { HttpsError, onCall } from "firebase-functions/v2/https";

import { enforceAppCheck, requireAppCheck } from "../firebase";

// 電話通知は終えた。関数を消すと deploy が削除の確認で止まるので、登録だけ残して断る。
export default onCall(
  {
    region: "asia-northeast1",
    enforceAppCheck,
    maxInstances: 5,
  },
  async (context) => {
    requireAppCheck(context);
    throw new HttpsError("failed-precondition", "Phone call notification has ended.");
  },
);
