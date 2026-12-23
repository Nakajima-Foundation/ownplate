import { validateFirebaseId } from "./validator";

export const REAUTH_WINDOW_ms = 5 * 60 * 1000;

export const isRecentlyAuthenticated = (authTime_sec: unknown, now_ms: number): boolean => {
  return typeof authTime_sec === "number" && now_ms - authTime_sec * 1000 <= REAUTH_WINDOW_ms;
};

export const createTimeBudget = (now: () => number, budget_ms: number) => {
  const deadline_ms = now() + budget_ms;
  return (): boolean => now() < deadline_ms;
};

export const isRestaurantId = (id: unknown): id is string => {
  return typeof id === "string" && validateFirebaseId(id);
};

// 末尾の / が無いと、id が前方一致する別の店舗の画像まで消える。
export const restaurantImagePrefix = (restaurantId: string): string => {
  if (!isRestaurantId(restaurantId)) {
    throw new Error("invalid restaurant id");
  }
  return `images/restaurants/${restaurantId}/`;
};
