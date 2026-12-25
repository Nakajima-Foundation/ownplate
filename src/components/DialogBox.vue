<template>
  <t-modal :active="isVisible" @update:active="close">
    <div
      class="op-dialog mx-2 my-6 rounded-lg bg-white pt-6 pr-6 pb-6 pl-6 shadow-lg"
    >
      <div class="text-center">
        <i v-if="info" class="material-icons text-op-teal text-5xl!">
          check_circle
        </i>
        <i v-else class="material-icons text-5xl! text-red-700">warning</i>
      </div>

      <!-- Info Message -->
      <div v-if="info">
        <div class="mt-4 text-center">
          <div class="text-xl font-bold text-black opacity-60">
            {{ $t(info.code) }}
          </div>
        </div>
        <div class="mt-4 text-center">
          <button
            ref="infoCloseButton"
            type="button"
            class="inline-flex h-12 min-h-[36px] min-w-[128px] cursor-pointer items-center justify-center rounded-full bg-black/5 px-6 text-base font-bold text-black opacity-60"
            @click="close"
          >
            {{ $t("menu.close") }}
          </button>
        </div>
      </div>

      <!-- Error Message -->
      <div v-if="error">
        <!-- Message -->
        <div class="mt-4 text-center">
          <div class="text-xl font-bold text-black opacity-60">
            {{ $t("errorPage.popup.title") }}
          </div>
          <div class="mt-2">{{ errorMessage }}</div>
          <div class="mt-2">{{ $t(errorMessage2) }}</div>
        </div>
        <!-- Buttons -->
        <div class="mt-4 text-center">
          <div
            class="inline-flex h-12 min-h-[36px] min-w-[128px] cursor-pointer items-center justify-center rounded-full bg-black/5 px-6 text-base font-bold text-black opacity-60"
            @click="close"
          >
            {{ $t("menu.close") }}
          </div>
        </div>
      </div>

      <!-- Alert Message -->
      <div v-if="alert">
        <!-- Message -->
        <div class="mt-4 text-center" v-if="alert.title">
          <div class="text-xl font-bold text-black opacity-60">
            {{ $t(alert.title) }}
          </div>
        </div>
        <div class="mt-4 text-center">
          <div class="text-xl font-bold text-black opacity-60">
            {{ $t(alert.code) }}
          </div>
        </div>
        <!-- Buttons -->
        <div class="mt-4 text-center">
          <div
            class="mr-4 inline-flex h-12 min-h-[36px] min-w-[128px] cursor-pointer items-center justify-center rounded-full bg-black/5 px-6 text-base font-bold text-black opacity-60"
            @click="close"
          >
            {{ $t("menu.no") }}
          </div>
          <div
            class="inline-flex h-12 min-h-[36px] min-w-[128px] cursor-pointer items-center justify-center rounded-full bg-red-700 px-6 text-base font-bold text-white"
            @click="handleYes"
          >
            {{ $t("menu.yes") }}
          </div>
        </div>
      </div>
    </div>
  </t-modal>
</template>

<script lang="ts">
import { defineComponent, computed, nextTick, ref, watch } from "vue";
import * as Sentry from "@sentry/vue";

import { useDialogStore } from "@/store/dialog";
import { useI18n } from "vue-i18n";

export default defineComponent({
  setup() {
    const { t } = useI18n({ useScope: "global" });

    const dialogStore = useDialogStore();

    const alert = computed(() => {
      return dialogStore.dialog?.alert;
    });
    const info = computed(() => {
      return dialogStore.dialog?.info;
    });
    const infoCloseButton = ref<HTMLButtonElement | null>(null);
    watch(info, async () => {
      await nextTick();
      infoCloseButton.value?.focus();
    });
    const error = computed(() => {
      return dialogStore.dialog?.error;
    });
    const isVisible = computed(() => {
      return !!(error.value || alert.value || info.value);
    });
    const errorMessage = computed(() => {
      // 例外を捕まえずに出すダイアログ（結果が失敗だったときなど）は、送るものが無い。
      if (error.value?.error !== undefined) {
        Sentry.captureException(error.value.error);
      }
      if (error.value?.message) {
        return error.value.message;
      } else if (error.value?.code) {
        return t("errorPage.code." + error.value.code);
      }
      return "";
    });
    const errorMessage2 = computed(() => {
      return error.value?.message2 || "errorPage.message.generic";
    });
    const close = () => {
      dialogStore.resetDialog();
    };
    const handleYes = () => {
      console.log("handleYes");
      alert.value?.callback();
      close();
    };
    return {
      isVisible,
      alert,
      info,
      infoCloseButton,
      error,
      errorMessage,
      errorMessage2,
      handleYes,
      close,
    };
  },
});
</script>
