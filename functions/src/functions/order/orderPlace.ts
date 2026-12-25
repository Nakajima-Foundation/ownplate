import Stripe from "stripe";
import { CallableRequest, HttpsError } from "firebase-functions/v2/https";
import { CollectionReference, DocumentData, DocumentReference, FieldValue, Firestore, Timestamp, Transaction } from "firebase-admin/firestore";
import moment from "moment-timezone";

import { order_status, stripe_regions_jp, JPPrefecture } from "../../common/constant";
import * as utils from "../../lib/utils";
import { notifyNewOrderToRestaurant } from "../notify2";
import { costCal, isPrefectureIdInRange } from "../../utils/commonUtils";
import { checkPickupOffered } from "../../utils/pickupCheck";

import { getStripeAccount, getHash, getCustomerStripeInfo2, saveCustomerStripeInfo2 } from "../stripe/intent";
import { OrderPlacedData } from "../../models/functionTypes";
import { OrderData } from "../../lib/types/order";
import { PromotionData } from "../../lib/types/promotion";
import { PostageData } from "../../lib/types/delivery";
import { StripeCustomerInfo } from "../../lib/types/stripe";
import { RestaurantInfoData } from "../../models/RestaurantInfo";
import { validateOrderPlaced, validateCustomer } from "../../lib/validator";

import { getPromotion, enableUserPromotion, userPromotionHistoryData, getUserHistoryDoc, getUserHistoryCollectionPath, getDiscountPrice } from "./promotion";

export const getOrderData = async (transaction: Transaction, orderRef: DocumentReference): Promise<OrderData> => {
  const orderDoc = await transaction.get(orderRef);
  const order = orderDoc.data() as OrderData | undefined;
  if (!order) {
    throw new HttpsError("invalid-argument", "This order does not exist.");
  }
  order.id = orderDoc.id;
  return order;
};

// 受取日時が画面の選択肢に入っていたかを記録するだけ。まだ弾かない（omochikaeri-docs#227）。
// 判定が例外を出しても注文は止めない。
const logPickupOutsideOffered = (restaurantData: RestaurantInfoData, order: OrderData, pickupAt: Date, restaurantId: string, orderId: string) => {
  const now = new Date();
  try {
    const result = checkPickupOffered({
      shop: restaurantData,
      menuItems: order.menuItems,
      lunchOrDinner: order.lunchOrDinner,
      isDelivery: !!order.isDelivery,
      now,
      pickupAt,
    });
    if (!result.offered) {
      console.warn(
        "orderPlace: pickup time is outside the offered slots",
        JSON.stringify({ restaurantId, orderId, reason: result.reason, pickupAt: pickupAt.toISOString(), now: now.toISOString() }),
      );
    }
  } catch (error) {
    console.warn("orderPlace: pickup time check failed", restaurantId, orderId, error);
  }
};

export const updateOrderTotalDataAndUserLog = async (
  db: Firestore,
  transaction: Transaction,
  customerUid: string,
  order: { [menuId: string]: number | number[] },
  restaurantId: string,
  ownerUid: string,
  timePlaced: Timestamp,
  positive: boolean,
) => {
  const menuIds = Object.keys(order);
  const date = moment(timePlaced.toDate()).tz(utils.timezone).format("YYYYMMDD");

  // Firestore transactions require all reads to be executed before all writes.

  // Read !!
  const totalRef: { [key: string]: DocumentReference } = {};
  const totals: { [key: string]: DocumentData | undefined } = {};
  const nums: { [key: string]: number } = {};
  await Promise.all(
    menuIds.map(async (menuId) => {
      const numArray = Array.isArray(order[menuId]) ? order[menuId] : [order[menuId]];
      nums[menuId] = numArray.reduce((sum, current) => {
        return sum + current;
      }, 0);
      const path = `restaurants/${restaurantId}/menus/${menuId}/orderTotal/${date}`;
      totalRef[menuId] = db.doc(path);
      totals[menuId] = (await transaction.get(totalRef[menuId])).data();
    }),
  );

  const userLogPath = `restaurants/${restaurantId}/userLog/${customerUid}`;
  const userLogRef = db.doc(userLogPath);
  const userLog = (await transaction.get(userLogRef)).data();

  // Write!!
  await Promise.all(
    menuIds.map(async (menuId) => {
      const num = nums[menuId];
      const total = totals[menuId];
      if (!total) {
        const addData = {
          uid: ownerUid,
          restaurantId,
          menuId,
          date,
          count: num,
        };
        await transaction.set(totalRef[menuId], addData);
      } else {
        const count = positive ? total.count + num : total.count - num;
        const updateData = {
          count,
        };
        await transaction.update(totalRef[menuId], updateData);
      }
    }),
  );
  if (!userLog) {
    const data = {
      uid: customerUid,
      counter: positive ? 1 : 0,
      cancelCounter: positive ? 0 : 1,
      currentOrder: timePlaced,
      // lastOrder: timePlaced,
      restaurantId,
      ownerUid,
      updateAt: FieldValue.serverTimestamp(),
    };
    await transaction.set(userLogRef, data);
  } else {
    const counter = userLog.counter + (positive ? 1 : 0);
    const cancelCounter = userLog.cancelCounter + (positive ? 0 : 1);
    const updateData = {
      counter,
      cancelCounter,
      currentOrder: timePlaced,
      lastOrder: userLog.currentOrder || timePlaced,
      updateAt: FieldValue.serverTimestamp(),
      lastUpdatedAt: userLog.updateAt || new Timestamp(1577804400, 0),
    };
    await transaction.update(userLogRef, updateData);
  }
};

const multiple = stripe_regions_jp.multiple; // 100 for USD, 1 for JPY

// This function is called by users to place orders without paying
export const place = async (db: Firestore, data: OrderPlacedData, context: CallableRequest) => {
  const customerUid = utils.validate_customer_auth(context);

  const { restaurantId, orderId, tip, timeToPickup, memo, userName, customerInfo, payStripe } = data;
  // const { promotionId, affiliateId } = data;
  const { promotionId } = data;
  utils.required_params({ restaurantId, orderId }); // tip is optinoal

  const validateResult = validateOrderPlaced(data);
  if (!validateResult.result) {
    console.error("orderPlace", validateResult.errors);
    throw new HttpsError("invalid-argument", "Validation Error.");
  }
  const enableStripe = payStripe === true;
  // カード払いは orderPay で与信を確かめるまで決済待ちにする。画面の申告には頼らない
  const waitingPayment = enableStripe;

  const roundedTip = Math.round((Number(tip) || 0) * multiple) / multiple;
  if (roundedTip < 0) {
    throw new HttpsError("invalid-argument", "Validation Error.");
  }
  // In isEC, timeToPickup is now. else time to pick
  const timePlaced = new Timestamp(timeToPickup.seconds, timeToPickup.nanoseconds);

  try {
    const restaurantData = await utils.get_restaurant(db, restaurantId) as RestaurantInfoData;
    // 確定の直前まで進んでいた注文は rules を通らない。削除済みの店舗で与信を取らないよう、ここで断る。
    if (restaurantData.deletedFlag) {
      throw new HttpsError("failed-precondition", "This restaurant has been deleted.");
    }
    const restaurantOwnerUid = restaurantData.uid;
    if (!enableStripe) {
      const payment = (await db.doc(`/admins/${restaurantOwnerUid}/public/payment`).get()).data();
      if (!payment?.inStore) {
        throw new HttpsError("invalid-argument", "Validation Error.");
      }
    }
    const postage = restaurantData.isEC ? await utils.get_restaurant_postage(db, restaurantId) : {} as PostageData;

    // check tip
    if (restaurantData.isEC && roundedTip > 0) {
      throw new HttpsError("invalid-argument", "Validation Error.");
    }
    // check time
    if (!restaurantData.isEC) {
      if (timePlaced.toDate() < new Date()) {
        throw new HttpsError("invalid-argument", "Validation Error.");
      }
    }

    const orderRef = db.doc(`restaurants/${restaurantId}/orders/${orderId}`);
    const customerRef = db.doc(`restaurants/${restaurantId}/orders/${orderId}/customer/data`);

    const result = await db.runTransaction(async (transaction: Transaction) => {
      const order = await getOrderData(transaction, orderRef);
      if (!order) {
        throw new HttpsError("invalid-argument", "This order does not exist.");
      }
      if (customerUid !== order.uid) {
        throw new HttpsError("permission-denied", "The user is not the owner of this order.");
      }
      if (order.status !== order_status.validation_ok) {
        throw new HttpsError("failed-precondition", "The order has been already placed or canceled");
      }
      if (!restaurantData.isEC) {
        logPickupOutsideOffered(restaurantData, order, timePlaced.toDate(), restaurantId, orderId);
      }
      // promotion
      const { historyCollectionRef, historyDocRef, promotionData, discountPrice } = await (async (): Promise<{
        historyCollectionRef?: CollectionReference;
        historyDocRef?: DocumentReference;
        promotionData?: PromotionData;
        discountPrice: number;
      }> => {
        if (promotionId) {
          const promotionData = await getPromotion(db, transaction, promotionId, restaurantData, order.total, enableStripe);
          const discountPrice = getDiscountPrice(promotionData, order.total);
          if (promotionData.usageRestrictions) {
            const historyDocRef = await getUserHistoryDoc(db, promotionData, customerUid);
            if (!(await enableUserPromotion(transaction, promotionData, historyDocRef))) {
              throw new HttpsError("invalid-argument", "This promotion is used.");
            }
            return {
              historyDocRef,
              promotionData,
              discountPrice,
            };
          }
          const historyCollectionRef = db.collection(getUserHistoryCollectionPath(customerUid));
          return {
            historyCollectionRef,
            promotionData,
            discountPrice,
          };
        }
        return {
          discountPrice: 0,
        };
      })();

      if (restaurantData.isEC && !isPrefectureIdInRange(customerInfo?.prefectureId, JPPrefecture.length)) {
        console.error("orderPlace", "invalid prefectureId");
        throw new HttpsError("invalid-argument", "Validation Error.");
      }
      const shippingCost = restaurantData.isEC ? costCal(postage, customerInfo?.prefectureId || 0, order.total) : 0;
      const hasCustomer = restaurantData.isEC || order.isDelivery;
      if (hasCustomer) {
        const validateResult = validateCustomer(customerInfo || {});
        if (!validateResult.result) {
          console.error("orderPlace", validateResult.errors);
          throw new HttpsError("invalid-argument", "Validation Error.");
        }
        // for transaction lock
        await transaction.get(customerRef);
      }

      const totalCharge = order.total + roundedTip + (shippingCost || 0) + (order.deliveryFee || 0) - discountPrice;
      const totalChargeWithTipAndMultipled = totalCharge * multiple; // for US stripe price
      const orderNumber = utils.nameOfOrder(order.number || 0);
      const paymentIntent = await (async () => {
        if (enableStripe) {

          const description = `#${orderNumber} ${restaurantData.restaurantName} ${restaurantData.phoneNumber}`;
          const request = {
            setup_future_usage: "off_session",
            capture_method: "manual",
            amount: totalChargeWithTipAndMultipled,
            description: `${description} ${orderId}`,
            currency: stripe_regions_jp.currency,
            metadata: { uid: customerUid, restaurantId, orderId },
          } as Stripe.PaymentIntentCreateParams;

          const stripeCustomer = await getCustomerStripeInfo2(db, customerUid, restaurantOwnerUid) as StripeCustomerInfo | null;
          const stripe = utils.get_stripe_v2();
          const stripeAccount = await getStripeAccount(db, restaurantOwnerUid);
          const hasPayment = !!(stripeCustomer && stripeCustomer.customerId && stripeCustomer.payment_method);
          if (hasPayment) {
            request.customer = stripeCustomer.customerId;
            request.payment_method = stripeCustomer.payment_method;
          } else {
            const customer = await stripe.customers.create(
              {},
              {
                idempotencyKey: getHash(
                  ["customer", customerUid, restaurantOwnerUid].join("-"),
                ),
                stripeAccount,
              },
            );
            await saveCustomerStripeInfo2(db, customerUid, restaurantOwnerUid, { customerId: customer.id });
          }
          const idempotencyKey = getHash([orderRef.path].join("-"));
          const ret = await stripe.paymentIntents.create(request, {
            idempotencyKey,
            stripeAccount,
          });
          return { ...ret, hasPayment };
        }
        return { client_secret: "", hasPayment: false };
      })();

      const { client_secret, hasPayment } = paymentIntent;
      // transaction for stock orderTotal
      await updateOrderTotalDataAndUserLog(db, transaction, customerUid, order.order, restaurantId, restaurantOwnerUid, timePlaced, true);
      // update customer
      if (hasCustomer) {
        const { zip, prefectureId, prefecture, address, name, email, location } = customerInfo;
        await transaction.set(customerRef, {
          zip,
          prefectureId,
          prefecture: prefecture || "",
          address,
          location: location || {},
          name,
          email: email || "",
          uid: customerUid,
          orderId,
          restaurantId,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      // customerUid
      const updateData: Record<string, unknown> = {
        status: waitingPayment ? order_status.waiting_payment : order_status.order_placed,
        totalCharge,
        discountPrice,
        promotionName: promotionData?.promotionName || "",
        promotionId: promotionId || "",
        tip: roundedTip,
        shippingCost,
        sendSMS: true,
        printed: false,
        updatedAt: FieldValue.serverTimestamp(),
        timePlaced,
        timePickupForQuery: timePlaced,
        client_secret,
        hasPayment,
        memo: memo || "",
        isEC: restaurantData.isEC || false,
        name: userName,
      };
      if (!waitingPayment) {
        updateData.orderPlacedAt = FieldValue.serverTimestamp();
      }
      if (enableStripe) {
        const update = {
          ...updateData,
          description: `#${orderNumber} ${restaurantData.restaurantName} ${restaurantData.phoneNumber}`,
          payment: {
            stripe: "pending",
          },
        };
        await transaction.update(orderRef, update);
        const stripeRef = db.doc(`restaurants/${restaurantId}/orders/${orderId}/system/stripe`);
        await transaction.set(
          stripeRef,
          {
            paymentIntent,
          },
          { merge: true },
        );
      } else {
        await transaction.update(orderRef, updateData);
      }
      // promotion
      if (historyDocRef && promotionData) {
        const data = userPromotionHistoryData(promotionData, restaurantData, customerUid, orderId, totalCharge, discountPrice, enableStripe);
        await transaction.set(historyDocRef, data);
      } else if (historyCollectionRef && promotionData) {
        const data = userPromotionHistoryData(promotionData, restaurantData, customerUid, orderId, totalCharge, discountPrice, enableStripe);
        await transaction.set(historyCollectionRef.doc(), data);
      }

      Object.assign(order, { totalCharge, tip, shippingCost }, enableStripe ? { payment: true } : {});
      return { success: true, order };
    });
    if (!waitingPayment) {
      await notifyNewOrderToRestaurant(db, restaurantId, result.order, restaurantData.restaurantName);
    }
    return { result: true };
  } catch (error) {
    throw utils.process_error(error as Error);
  }
};
