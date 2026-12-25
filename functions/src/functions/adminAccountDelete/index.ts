import { CallableRequest, HttpsError } from "firebase-functions/v2/https";

import { isRestaurantId } from "../../lib/adminAccountDeleteRules";
import * as utils from "../../lib/utils";
import { AdminAccountDeleteData, AdminAccountDeleteResult } from "../../models/functionTypes";
import { Context } from "../../models/TestType";
import { AccountDeleteDeps } from "./deps";
import { finishDeletion } from "./finish";
import { deleteRestaurant } from "./restaurant";
import { startDeletion } from "./start";

const authTimeOf = (context: CallableRequest | Context): unknown => {
  const token = context.auth?.token;
  return token && "auth_time" in token ? token.auth_time : undefined;
};

const requireSameUser = (data: AdminAccountDeleteData, uid: string): void => {
  if (typeof data?.uid !== "string") {
    throw new HttpsError("invalid-argument", "invalid args.");
  }
  if (data.uid !== uid) {
    throw new HttpsError("permission-denied", "The signed-in user has changed.");
  }
};

const runStep = async (deps: AccountDeleteDeps, data: AdminAccountDeleteData, uid: string, authTime_sec: unknown): Promise<AdminAccountDeleteResult> => {
  if (data.step === "start") {
    return { step: "start", restaurantIds: await startDeletion(deps, uid, authTime_sec) };
  }
  if (data.step === "restaurant" && isRestaurantId(data.restaurantId)) {
    return { step: "restaurant", ...(await deleteRestaurant(deps, uid, data.restaurantId)) };
  }
  if (data.step === "finish") {
    await finishDeletion(deps, uid);
    return { step: "finish" };
  }
  throw new HttpsError("invalid-argument", "invalid args.");
};

export const adminAccountDelete = async (deps: AccountDeleteDeps, data: AdminAccountDeleteData, context: CallableRequest | Context) => {
  const uid = utils.validate_parent_admin_auth(context);
  try {
    requireSameUser(data, uid);
    return await runStep(deps, data, uid, authTimeOf(context));
  } catch (error) {
    throw utils.process_error(error instanceof Error ? error : new Error(String(error)));
  }
};
