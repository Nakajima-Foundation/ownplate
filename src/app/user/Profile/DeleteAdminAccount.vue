<template>
  <div class="mt-12 text-center">
    <div v-if="isSubAccount" class="text-sm text-black/50">
      {{ $t("profile.deleteAdminAccount.subAccountNotice") }}
    </div>

    <template v-else>
      <div v-if="noticeKey" class="mb-4 text-sm font-bold text-red-700">
        {{ $t(noticeKey) }}
      </div>
      <button ref="deleteButton" @click="askConsent" class="cursor-pointer">
        <div
          class="inline-flex items-center justify-center rounded-full border-2 border-black/10 px-4 py-2"
        >
          <i class="material-icons mr-2 text-lg text-red-700">delete</i>
          <div class="text-sm font-bold text-red-700">
            {{ $t("profile.deleteAccount") }}
          </div>
        </div>
      </button>
    </template>

    <DeleteAdminAccountConsent
      v-if="phase === 'consent'"
      @agree="phase = 'reauth'"
      @cancel="phase = 'idle'"
    />
    <ReauthenticateModal
      v-if="phase === 'reauth'"
      @success="deleteAccount"
      @cancel="phase = 'idle'"
    />
    <DeleteAdminAccountProgress
      v-if="phase === 'deleting'"
      :progress="progress"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import * as Sentry from "@sentry/vue";

import ReauthenticateModal from "@/components/Auth/ReauthenticateModal.vue";
import DeleteAdminAccountConsent from "@/app/user/Profile/DeleteAdminAccountConsent.vue";
import DeleteAdminAccountProgress from "@/app/user/Profile/DeleteAdminAccountProgress.vue";

import { auth, db } from "@/lib/firebase/firebase9";
import { adminAccountDelete } from "@/lib/firebase/functions";
import {
  runAdminAccountDeletion,
  type DeletionProgress,
} from "@/lib/adminAccountDeletion";
import { useDialogStore } from "@/store/dialog";
import { useUserStore } from "@/store/user";

const dialogStore = useDialogStore();
const userStore = useUserStore();

const phase = ref<"idle" | "consent" | "reauth" | "deleting">("idle");
const progress = ref<DeletionProgress>({ step: "start" });
const isInterrupted = ref(false);
const hasFailed = ref(false);
const isSubAccount = computed(() => userStore.isSubAccount);

const noticeKey = computed(() => {
  if (hasFailed.value) return "profile.deleteAdminAccount.failed";
  return isInterrupted.value ? "profile.deleteAdminAccount.interrupted" : "";
});

// 同意した本人。別のタブでログインし直されても、その人のアカウントを消さない。
const consentedUid = ref("");
const askConsent = () => {
  if (phase.value !== "idle") return;
  consentedUid.value = auth.currentUser?.uid ?? "";
  phase.value = "consent";
};

const wait = (delay_ms: number) =>
  new Promise<void>((resolve) => window.setTimeout(resolve, delay_ms));

// この画面はサインアウトで消えるので、完了は App 直下のダイアログで知らせる。
const completeDeletion = async (uid: string) => {
  dialogStore.setInfo({ code: "profile.deleteAdminAccount.completed" });
  if (auth.currentUser?.uid !== uid) return;
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Failed to sign out after the deletion:", error);
    Sentry.captureException(error);
  }
};

const deleteAccount = async () => {
  if (phase.value === "deleting") return;
  const uid = consentedUid.value;
  phase.value = "deleting";
  progress.value = { step: "start" };
  hasFailed.value = false;
  try {
    await runAdminAccountDeletion({
      call: (step) => adminAccountDelete({ ...step, uid }),
      onProgress: (next) => (progress.value = next),
      wait,
    });
    await completeDeletion(uid);
  } catch (error) {
    console.error("Failed to delete the admin account:", error);
    Sentry.captureException(error);
    hasFailed.value = true;
  } finally {
    phase.value = "idle";
  }
};

const checkInterrupted = async () => {
  const uid = userStore.uidAdmin;
  if (!uid || isSubAccount.value) return;
  try {
    const record = await getDoc(
      doc(db, `admins/${uid}/system/accountDeletion`),
    );
    isInterrupted.value = record.exists();
  } catch (error) {
    console.warn("Failed to read the account deletion record:", error);
  }
};

// 取り消しや失敗で閉じたら、開いたボタンへ戻す。完了のときは、お知らせのダイアログに任せる。
const deleteButton = ref<HTMLButtonElement | null>(null);
watch(phase, async (next) => {
  await nextTick();
  if (next === "idle" && !dialogStore.dialog) deleteButton.value?.focus();
});

onMounted(checkInterrupted);
</script>
