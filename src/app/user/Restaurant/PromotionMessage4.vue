<template>
  <span>
    {{
      $t("promotion.purchaseOver", {
        amount: $n(promotion.discountThreshold, "currency"),
      })
    }}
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
