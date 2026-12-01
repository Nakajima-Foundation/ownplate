<template>
  <span>
    <template v-if="promotion.discountMethod === 'amount'">
      {{
        $t("promotion.discountOff", {
          amount: $n(promotion.discountValue, "currency"),
        })
      }}
    </template>
    <template v-if="promotion.discountMethod === 'ratio'">
      {{
        $t("promotion.discountOff", { amount: `${promotion.discountValue}%` })
      }}
    </template>
  </span>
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
