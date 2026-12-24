<template>
  <div>
    <router-view
      v-if="shopInfo.restaurantId"
      :shopInfo="shopInfo"
      :paymentInfo="paymentInfo"
      :deliveryData="deliveryData"
      :mode="mode"
      :notFound="notFound"
      :promotions="promotions"
    />
    <NotFound v-else-if="notFound" />
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from "vue";
import type { PaymentInfo } from "@/models/paymentInfo";
import type { DeliveryAreaData } from "@/models/deliveryArea";

import { db } from "@/lib/firebase/firebase9";
import { doc, getDoc } from "firebase/firestore";
import {
  routeMode,
  useUserData,
  useRestaurantId,
  collectionData,
  errorCode,
} from "@/utils/utils";

import NotFound from "@/components/NotFound.vue";

import { RestaurantInfoData } from "@/models/RestaurantInfo";
import { usePromotions } from "@/utils/promotion";

export default defineComponent({
  name: "RestaurantWrapper",
  components: {
    NotFound,
  },
  setup() {
    const mode = routeMode();

    const shopInfo = ref<RestaurantInfoData | Record<string, never>>({});
    const paymentInfo = ref<PaymentInfo>({});
    // 配達を有効にした店でだけ読む。読むまでは空のまま子へ渡る（読む側は配達の店でだけ使う）。
    const deliveryData = ref<DeliveryAreaData>(
      collectionData<DeliveryAreaData>({}),
    );
    const notFound = ref<boolean | null>(null);

    const restaurantId = useRestaurantId();

    const readRestaurant = async () => {
      try {
        const restaurant = await getDoc(
          doc(db, `restaurants/${restaurantId.value}`),
        );
        return restaurant.data();
      } catch (error) {
        // rules は、存在しない店舗と非公開の店舗を区別せず権限エラーで断る。
        if (errorCode(error) === "permission-denied") return undefined;
        throw error;
      }
    };

    const updateRestaurant = async () => {
      const restaurant = await readRestaurant();
      shopInfo.value = collectionData<RestaurantInfoData>(restaurant || {});
      const exist_and_public =
        restaurant !== undefined &&
        !shopInfo.value.deletedFlag &&
        shopInfo.value.publicFlag;

      notFound.value = (() => {
        if (!exist_and_public) {
          return true;
        }
        if (mode.value === "liff") {
          return !shopInfo.value.supportLiff;
        }
        return !!shopInfo.value.supportLiff;
      })();

      if (!notFound.value) {
        const uid = shopInfo.value.uid;
        getDoc(doc(db, `/admins/${uid}/public/payment`)).then((snapshot) => {
          paymentInfo.value = snapshot.data() || {};
        });
        if (shopInfo.value.enableDelivery) {
          getDoc(
            doc(db, `restaurants/${restaurantId.value}/delivery/area`),
          ).then((snapshot) => {
            deliveryData.value = collectionData<DeliveryAreaData>(
              snapshot.data() || {},
            );
          });
        }
      }
    };
    updateRestaurant();

    const { user } = useUserData();

    const { promotions } = usePromotions(restaurantId.value, user);

    return {
      mode,

      shopInfo,
      paymentInfo,
      deliveryData,
      notFound,

      promotions,
    };
  },
});
</script>
