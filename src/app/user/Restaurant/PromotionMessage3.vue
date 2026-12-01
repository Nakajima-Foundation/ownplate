<template>
  <I18nT keypath="promotion.remainingForDiscount" tag="div">
    <template #remaining>
      <span class="text-green-600">
        {{ $n(promotion.discountThreshold - totalPrice.total, "currency") }}
      </span>
    </template>
    <template #discount>
      <template v-if="promotion.discountMethod === 'amount'">
        {{
          $t("promotion.discountOff", {
            amount: $n(promotion.discountValue, "currency"),
          })
        }}
      </template>
      <template v-if="promotion.discountMethod === 'ratio'">
        {{
          $t("promotion.discountOff", {
            amount: `${promotion.discountValue}%`,
          })
        }}
      </template>
    </template>
  </I18nT>
</template>

<script lang="ts">
import { defineComponent, PropType } from "vue";
import { I18nT } from "vue-i18n";
import type { CartTotalPrice } from "@/models/cartType";
import type Promotion from "@/models/promotion";

export default defineComponent({
  components: {
    I18nT,
  },
  props: {
    promotion: {
      type: Object as PropType<Promotion>,
      required: true,
    },
    totalPrice: {
      type: Object as PropType<CartTotalPrice>,
      required: true,
    },
  },
});
</script>
