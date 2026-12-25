import type { UserRecord } from "firebase-admin/auth";

export type AuthUsers = {
  getUser: (uid: string) => Promise<Pick<UserRecord, "customClaims">>;
  deleteUser: (uid: string) => Promise<void>;
};

export const isUserNotFound = (error: unknown): boolean => {
  return typeof error === "object" && error !== null && "code" in error && error.code === "auth/user-not-found";
};

// 無いことが確かなときだけ null。他の失敗は「無い」と取り違えないよう、そのまま投げる。
export const findAuthUser = async (auth: Pick<AuthUsers, "getUser">, uid: string) => {
  try {
    return await auth.getUser(uid);
  } catch (error) {
    if (isUserNotFound(error)) {
      return null;
    }
    throw error;
  }
};

export const deleteAuthUser = async (auth: Pick<AuthUsers, "deleteUser">, uid: string): Promise<void> => {
  try {
    await auth.deleteUser(uid);
  } catch (error) {
    if (!isUserNotFound(error)) {
      throw error;
    }
  }
};
