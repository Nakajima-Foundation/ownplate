import { Timestamp } from "./firebaseUtils";
import { CustomerInfo } from "./customer";
import { OrderStatus } from "./common";

// Order related function call types
export interface OrderCreatedData {
  restaurantId: string;
  orderId: string;
}

export interface OrderPlacedData {
  restaurantId: string;
  orderId: string;
  tip: number;
  timeToPickup: Timestamp;
  // 値引きを使わないとき、画面は null を送る（validateOrderPlaced も省略を許す）。
  promotionId?: string | null;
  affiliateId?: string;
  waitingPayment: boolean;
  memo: string;
  userName: string;
  payStripe: boolean;
  customerInfo: CustomerInfo;
}

export interface OrderUpdateData {
  restaurantId: string;
  orderId: string;
  status: OrderStatus;
  timeEstimated?: Timestamp;
}

export interface ConfirmIntentData {
  restaurantId: string;
  orderId: string;
  timeEstimated?: Timestamp;
}

export interface OrderCancelData {
  restaurantId: string;
  orderId: string;
}

export interface NewOrderData {
  menuId: string;
  index: number;
}

export interface OrderChangeData {
  restaurantId: string;
  orderId: string;
  newOrder: NewOrderData[];
}

// 決済（functions の stripe/orderPay.ts）。
export interface OrderPayData {
  restaurantId: string;
  orderId: string;
  isSavePay: boolean;
}

export interface OrderCancelPaymentData {
  restaurantId: string;
  orderId: string;
}

// Stripe related function call types
export interface StripeOAuthConnectData {
  code: string;
}

export interface StripeOAuthVerifyData {
  account_id: string;
}

export interface StripeReceiptData {
  restaurantId: string;
  orderId: string;
}

// LINE related function call types
export interface LineValidateData {
  code: string;
  redirect_uri: string;
  restaurantId?: string;
}

export interface LiffAuthenticateData {
  token: string;
  liffIndexId: string;
}

export interface LineVerifyFriendData {
  liffIndexId?: string;
  restaurantId?: string;
}

// Sub Account related function call types
export interface SubAccountInvitateData {
  email: string;
  name: string;
}

export interface SubAccountInvitationAcceptDenyData {
  messageId: string;
}

export interface SubAccountDeleteChildData {
  childUid: string;
}

// Ping function call types
export interface PingData {
  restaurantId: string;
  operationType: string;
  pathName: string;
}

// Stripe function call types
export interface StripeDeleteRestaurantCardData {
  ownerUid: string;
}

// Super admin function call types
export interface DispatchData {
  cmd: string;
  uid: string;
  key: string;
  value: boolean;
}

// Web Push function call types
export interface CreatePushInviteData {
  restaurantId: string;
}

export interface CreatePushInviteResult {
  result: boolean;
  url: string;
  expiresAt: number;
  // 登録が済んだかを管理画面が知るための目印。招待文書の id と同じで、
  // トークンそのものではない。引き換え時に pushRegistrations へ書かれる。
  // 省略可にしてあるのは、画面を先に配ったときに古い Functions が返さないため。
  inviteId?: string;
}

// 押す前に招待が使えるか確かめる。状態は変えない。
export interface CheckPushInviteData {
  token: string;
  fid?: string;
}

export type PushInviteStatus =
  "usable" | "registered-here" | "not-found" | "used" | "expired";

export interface CheckPushInviteResult {
  result: boolean;
  status: PushInviteStatus;
}

// 登録するのは非ログインの端末なので、uid ではなくトークンが唯一の資格になる
export interface RedeemPushInviteData {
  token: string;
  fid: string;
  platform: string;
  name: string;
}

export interface RedeemPushInviteResult {
  result: boolean;
  restaurantId: string;
}

export interface SendTestWebPushData {
  restaurantId: string;
  title: string;
  body: string;
}

export interface SendTestWebPushResult {
  result: boolean;
  sent: number;
  failed: number;
  targets: number;
  codes: string[];
}

// 店舗管理者のアカウント削除。start → restaurant（done になるまで繰り返す）→ finish の順に呼ぶ。
export type AdminAccountDeleteStep =
  | { step: "start" }
  | { step: "restaurant"; restaurantId: string }
  | { step: "finish" };

// uid は同意した本人。別のタブでログインし直した人のアカウントを消さないために照合する。
export type AdminAccountDeleteData = AdminAccountDeleteStep & { uid: string };

export type AdminAccountDeleteResult =
  | { step: "start"; restaurantIds: string[] }
  | { step: "restaurant"; done: boolean; remainingOrders: number }
  | { step: "finish" };
