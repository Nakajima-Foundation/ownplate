<template>
  <span>
    <template v-if="promotion.paymentRestrictions === 'stripe'">
      {{ $t("promotion.withOnlinePayment") }}
    </template>
    <template v-if="promotion.paymentRestrictions === 'instore'">
      {{ $t("promotion.withOnsitePayment") }}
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
