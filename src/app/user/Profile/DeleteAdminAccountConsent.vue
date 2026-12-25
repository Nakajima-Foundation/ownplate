<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div
      ref="modal"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      class="mx-4 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-white p-6 text-left shadow-lg outline-none"
    >
      <div class="text-xl font-bold text-red-700">
        {{ $t("profile.deleteAccount") }}
      </div>

      <ul class="mt-4 ml-4 list-outside list-disc space-y-2 text-sm">
        <li v-for="key in WARNING_KEYS" :key="key">
          {{ $t(`profile.deleteAdminAccount.${key}`) }}
        </li>
      </ul>

      <div class="mt-4 space-y-3">
        <label
          v-for="key in AGREEMENT_KEYS"
          :key="key"
          class="flex cursor-pointer items-start gap-2 text-sm font-bold"
        >
          <input v-model="agreed" type="checkbox" :value="key" class="mt-1" />
          <span>{{ $t(`profile.deleteAdminAccount.${key}`) }}</span>
        </label>
      </div>

      <div class="mt-6 flex justify-center gap-4">
        <button
          @click="emit('cancel')"
          class="inline-flex min-h-12 w-32 cursor-pointer items-center justify-center rounded-full bg-black/5 px-2"
        >
          <div class="text-base font-bold text-black/60">
            {{ $t("button.cancel") }}
          </div>
        </button>
        <button
          @click="emit('agree')"
          :disabled="agreed.length < AGREEMENT_KEYS.length"
          class="inline-flex min-h-12 w-40 cursor-pointer items-center justify-center rounded-full bg-red-700 px-2 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <div class="text-base font-bold text-white">
            {{ $t("profile.deleteAdminAccount.proceed") }}
          </div>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

import { useModalFocus } from "@/utils/modalFocus";

const WARNING_KEYS = [
  "warningScope",
  "warningRestore",
  "warningOrderHistory",
  "warningStripe",
];
const AGREEMENT_KEYS = [
  "agreeNoLiability",
  "agreeNoRestore",
  "agreeSubAccounts",
];

const emit = defineEmits<{ (e: "agree"): void; (e: "cancel"): void }>();
const agreed = ref<string[]>([]);

const modal = ref<HTMLElement | null>(null);
useModalFocus(modal);
</script>
