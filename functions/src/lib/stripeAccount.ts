import { DocumentData } from "firebase-admin/firestore";

// 2020-06-22 より前の連携は、トークンの応答を包まずに保存している
export const stripeUserIdOf = (stripeInfo: DocumentData | undefined): string | undefined => {
  return stripeInfo?.auth?.stripe_user_id ?? stripeInfo?.stripe_user_id;
};
