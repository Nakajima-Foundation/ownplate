import { describe, it } from "node:test";
import assert from "node:assert";

import {
  runAdminAccountDeletion,
  MAX_ATTEMPTS,
  MAX_STALLED_CALLS,
  RETRY_DELAY_MS,
  type DeletionDeps,
  type DeletionProgress,
} from "../../src/lib/adminAccountDeletion.ts";

type Data = Parameters<DeletionDeps["call"]>[0];
type Result = Awaited<ReturnType<DeletionDeps["call"]>>["data"];

const started = (...restaurantIds: string[]): Result => ({
  step: "start",
  restaurantIds,
});
const done: Result = { step: "restaurant", done: true, remainingOrders: 0 };
const more = (remainingOrders: number): Result => ({
  step: "restaurant",
  done: false,
  remainingOrders,
});
const finished: Result = { step: "finish" };
const failure = (code: string) =>
  Object.assign(new Error(code), { code: `functions/${code}` });

// 台本の順に返す。台本を使い切った後の呼び出しは失敗させて、回り続けないようにする。
const scripted = (script: (Result | Error)[]) => {
  const calls: Data[] = [];
  const progress: DeletionProgress[] = [];
  const waits: number[] = [];
  const deps: DeletionDeps = {
    call: async (data) => {
      calls.push(data);
      const next = script[calls.length - 1];
      if (next === undefined) throw new Error("台本の外の呼び出し");
      if (next instanceof Error) throw next;
      return { data: next };
    },
    onProgress: (p) => progress.push(p),
    wait: async (delay_ms) => {
      waits.push(delay_ms);
    },
  };
  return { deps, calls, progress, waits };
};

const steps = (calls: Data[]) =>
  calls.map((c) => (c.step === "restaurant" ? c.restaurantId : c.step));

describe("runAdminAccountDeletion の順番", () => {
  it("店舗が 0 件なら start の次が finish", async () => {
    const { deps, calls, progress } = scripted([started(), finished]);
    await runAdminAccountDeletion(deps);
    assert.deepStrictEqual(steps(calls), ["start", "finish"]);
    assert.deepStrictEqual(progress, [{ step: "start" }, { step: "finish" }]);
  });

  it("店舗を 1 件ずつ消してから finish を呼ぶ", async () => {
    const script = [started("a", "b"), done, done, finished];
    const { deps, calls, progress } = scripted(script);
    await runAdminAccountDeletion(deps);
    assert.deepStrictEqual(steps(calls), ["start", "a", "b", "finish"]);
    assert.deepStrictEqual(progress[2], {
      step: "restaurant",
      current: 2,
      total: 2,
      remainingOrders: null,
    });
  });

  it("done になるまで同じ店舗を呼び、残り件数を通知する", async () => {
    const script = [started("a"), more(200), more(100), done, finished];
    const { deps, calls, progress } = scripted(script);
    await runAdminAccountDeletion(deps);
    assert.deepStrictEqual(steps(calls), ["start", "a", "a", "a", "finish"]);
    const counts = progress.flatMap((p) =>
      p.step === "restaurant" ? [p.remainingOrders] : [],
    );
    assert.deepStrictEqual(counts, [null, 200, 100]);
  });

  it("別の手順の結果が返ったら止まる", async () => {
    const { deps, calls } = scripted([finished]);
    await assert.rejects(runAdminAccountDeletion(deps), /unexpected result/);
    assert.strictEqual(calls.length, 1);
  });
});

describe("runAdminAccountDeletion の再試行", () => {
  for (const code of ["deadline-exceeded", "unavailable", "internal"]) {
    it(`${code} は同じ呼び出しをやり直す`, async () => {
      const script = [started("a"), failure(code), done, finished];
      const { deps, calls, waits } = scripted(script);
      await runAdminAccountDeletion(deps);
      assert.deepStrictEqual(steps(calls), ["start", "a", "a", "finish"]);
      assert.deepStrictEqual(waits, [RETRY_DELAY_MS]);
    });
  }

  it("回数の上限で諦め、後の手順へ進まない", async () => {
    const errors = Array.from({ length: MAX_ATTEMPTS }, () =>
      failure("unavailable"),
    );
    const { deps, calls } = scripted([started("a"), ...errors, done, finished]);
    await assert.rejects(runAdminAccountDeletion(deps), {
      code: "functions/unavailable",
    });
    assert.strictEqual(calls.length, 1 + MAX_ATTEMPTS);
  });

  for (const code of ["permission-denied", "failed-precondition"]) {
    it(`${code} はやり直さない`, async () => {
      const script = [started("a"), failure(code), done, finished];
      const { deps, calls } = scripted(script);
      await assert.rejects(runAdminAccountDeletion(deps), {
        code: `functions/${code}`,
      });
      assert.strictEqual(calls.length, 2);
    });
  }

  it("code の無い例外はやり直さない", async () => {
    const { deps, calls } = scripted([new Error("boom"), started()]);
    await assert.rejects(runAdminAccountDeletion(deps), /boom/);
    assert.strictEqual(calls.length, 1);
  });
});

describe("runAdminAccountDeletion の打ち切り", () => {
  const repeat = (count: number, remaining: number) =>
    Array.from({ length: count }, () => more(remaining));

  it("残り件数が減らないまま続いたら打ち切る", async () => {
    const script = [started("a"), ...repeat(MAX_STALLED_CALLS + 5, 10)];
    const { deps, calls } = scripted(script);
    await assert.rejects(runAdminAccountDeletion(deps), /not progressing/);
    // start、最初の 1 回（基準になる）、減らない呼び出しが上限回。
    assert.strictEqual(calls.length, 2 + MAX_STALLED_CALLS);
  });

  it("増減を繰り返すだけでも打ち切る", async () => {
    const script = [
      started("a"),
      ...Array.from({ length: MAX_STALLED_CALLS * 2 }, (_, i) =>
        more(i % 2 === 0 ? 10 : 11),
      ),
    ];
    const { deps } = scripted(script);
    await assert.rejects(runAdminAccountDeletion(deps), /not progressing/);
  });

  it("件数が減ったら数え直す", async () => {
    const almost = MAX_STALLED_CALLS - 1;
    const script = [
      started("a"),
      ...repeat(almost, 10),
      ...repeat(almost, 9),
      done,
      finished,
    ];
    const { deps, calls } = scripted(script);
    await runAdminAccountDeletion(deps);
    assert.strictEqual(calls.length, script.length);
  });
});
