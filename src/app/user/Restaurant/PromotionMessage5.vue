<template>
  <div>
    <template v-if="promotion.discountMethod === 'amount'">
      {{
        $t("promotion.discountUpTo", {
          amount: $n(promotion.discountValue, "currency"),
        })
      }}
    </template>
    <template v-if="promotion.discountMethod === 'ratio'">
      {{
        $t("promotion.discountUpTo", { amount: `${promotion.discountValue}%` })
      }}
    </template>
    <span class="-ml-1 text-sm"> {{ $t("promotion.ongoing") }} </span>
  </div>
</template>

<script lang="ts">
import { defineComponent, PropType } from "vue";
import type Promotion from "@/models/promotion";

export default defineComponent({
  props: {
    promotion: {
      type: Object as PropType<Promotion>,
      required: true,
    },
  },
});
</script>
