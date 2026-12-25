<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div
      ref="modal"
      role="alertdialog"
      aria-modal="true"
      tabindex="-1"
      class="mx-4 w-full max-w-md rounded-lg bg-white p-6 text-center shadow-lg outline-none"
    >
      <div role="status">
        <div class="text-lg font-bold">
          <template v-if="progress.step === 'restaurant'">
            {{
              $t("profile.deleteAdminAccount.deletingRestaurant", {
                current: progress.current,
                total: progress.total,
              })
            }}
          </template>
          <template v-else>
            {{ $t("profile.deleteAdminAccount.deleting") }}
          </template>
        </div>
        <div
          v-if="
            progress.step === 'restaurant' && progress.remainingOrders !== null
          "
          class="mt-2 text-sm"
        >
          {{
            $t("profile.deleteAdminAccount.remainingOrders", {
              count: progress.remainingOrders,
            })
          }}
        </div>
      </div>
      <div class="mt-4 text-sm text-black/60">
        {{ $t("profile.deleteAdminAccount.keepOpen") }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from "vue";

import type { DeletionProgress } from "@/lib/adminAccountDeletion";
import { useModalFocus } from "@/utils/modalFocus";

defineProps<{ progress: DeletionProgress }>();

const modal = ref<HTMLElement | null>(null);
useModalFocus(modal);
</script>
