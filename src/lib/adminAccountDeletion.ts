import type {
  AdminAccountDeleteResult,
  AdminAccountDeleteStep,
} from "@/models/functionTypes";

export type DeletionProgress =
  | { step: "start" }
  | {
      step: "restaurant";
      current: number;
      total: number;
      remainingOrders: number | null;
    }
  | { step: "finish" };

export interface DeletionDeps {
  call: (
    data: AdminAccountDeleteStep,
  ) => Promise<{ data: AdminAccountDeleteResult }>;
  onProgress: (progress: DeletionProgress) => void;
  wait: (delay_ms: number) => Promise<void>;
}

export const MAX_ATTEMPTS = 3;
export const RETRY_DELAY_MS = 2000;
// 注文が無くなった後の後片付けでは残り件数が 0 のまま呼び出しが続くので、余裕を持たせる。
export const MAX_STALLED_CALLS = 100;
const TRANSIENT_CODES = [
  "functions/deadline-exceeded",
  "functions/unavailable",
  "functions/internal",
];

const isTransient = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  typeof error.code === "string" &&
  TRANSIENT_CODES.includes(error.code);

const callWithRetry = async (
  data: AdminAccountDeleteStep,
  deps: DeletionDeps,
  attempt = 1,
): Promise<AdminAccountDeleteResult> => {
  try {
    return (await deps.call(data)).data;
  } catch (error) {
    if (attempt >= MAX_ATTEMPTS || !isTransient(error)) {
      throw error;
    }
    await deps.wait(RETRY_DELAY_MS * attempt);
    return callWithRetry(data, deps, attempt + 1);
  }
};

const isResultOf = <S extends AdminAccountDeleteResult["step"]>(
  result: AdminAccountDeleteResult,
  step: S,
): result is Extract<AdminAccountDeleteResult, { step: S }> =>
  result.step === step;

const callStep = async <S extends AdminAccountDeleteStep["step"]>(
  data: AdminAccountDeleteStep & { step: S },
  deps: DeletionDeps,
) => {
  const result = await callWithRetry(data, deps);
  if (!isResultOf<S>(result, data.step)) {
    throw new Error(`unexpected result for ${data.step}: ${result.step}`);
  }
  return result;
};

const deleteRestaurant = async (
  restaurantId: string,
  position: { current: number; total: number },
  deps: DeletionDeps,
) => {
  const report = (remainingOrders: number | null) =>
    deps.onProgress({ step: "restaurant", ...position, remainingOrders });
  let fewestOrders = Infinity;
  let stalledCalls = 0;
  report(null);
  while (stalledCalls < MAX_STALLED_CALLS) {
    const data = { step: "restaurant" as const, restaurantId };
    const { done, remainingOrders } = await callStep(data, deps);
    if (done) return;
    report(remainingOrders);
    stalledCalls = remainingOrders < fewestOrders ? 0 : stalledCalls + 1;
    fewestOrders = Math.min(fewestOrders, remainingOrders);
  }
  throw new Error(`deletion of restaurant ${restaurantId} is not progressing`);
};

export const runAdminAccountDeletion = async (deps: DeletionDeps) => {
  deps.onProgress({ step: "start" });
  const { restaurantIds } = await callStep({ step: "start" }, deps);
  const total = restaurantIds.length;
  for (const [index, restaurantId] of restaurantIds.entries()) {
    await deleteRestaurant(restaurantId, { current: index + 1, total }, deps);
  }
  deps.onProgress({ step: "finish" });
  await callStep({ step: "finish" }, deps);
};
