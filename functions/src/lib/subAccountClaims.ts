type Claims = Record<string, unknown>;

// Firestore の accepted は画面から書き換えられるので、承諾したかは Functions だけが書ける claims で決める。
export const isChildOf = (claims: Claims | undefined, parentUid: string): boolean => {
  return claims?.parentUid === parentUid;
};

// 子の削除は、招待を受けてこの親の子になった相手からだけ親子の印を外す。
// 受けていない相手や別の親の子の権限情報まで消すと、招待するだけで他人の admin を外せてしまう。
export const claimsAfterLeavingParent = (claims: Claims | undefined, parentUid: string): Claims | null => {
  if (!claims || !isChildOf(claims, parentUid)) {
    return null;
  }
  return Object.fromEntries(Object.entries(claims).filter(([key]) => key !== "parentUid"));
};
