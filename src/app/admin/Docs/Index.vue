<template>
  <div>
    <!-- Header -->
    <div class="mx-6 mt-4 lg:flex lg:items-center">
      <!-- Back and Preview -->
      <div class="flex space-x-4" v-if="userStore.isAdmin">
        <back-button url="/admin/restaurants" />
      </div>
      <div class="flex space-x-4" v-else>
        <back-button url="/" backText="button.backToTop" />
      </div>
    </div>

    <!-- PDF -->

    <div class="mx-6">
      <div class="mt-4 text-sm font-bold">
        {{ $t("admin.docs.manualsTitle") }}
        <span class="text-xs font-normal">{{
          $t("admin.docs.opensPdfInNewTab")
        }}</span>
      </div>
      <div class="mt-2 rounded-lg bg-black/5 p-4 font-bold">
        <div v-for="manual in manuals" :key="manual.url">
          <a
            :href="manual.url"
            target="_blank"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
          >
            {{ $t(manual.linkKey) }}
          </a>
          <span class="text-xs font-normal">{{
            $t(manual.descriptionKey)
          }}</span>
        </div>
      </div>

      <!-- Features -->
      <div class="mt-4 text-sm font-bold">
        {{ $t("admin.docs.featuresTitle") }}
      </div>

      <div class="mt-2 rounded-lg bg-black/5 p-4 font-bold">
        <div>
          <router-link
            to="/admin/docs/features/"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >{{ $t("admin.docs.featureList") }}</router-link
          >
        </div>
        <div v-for="article in articles" :key="article.path">
          <router-link
            :to="article.path"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >{{ $t(article.titleKey) }}</router-link
          >
          <span class="text-xs opacity-50">({{ article.date }})</span>
        </div>
      </div>

      <div class="mt-4 text-sm font-bold">
        {{ $t("admin.docs.usefulLinksTitle") }}
      </div>

      <div class="mt-2 rounded-lg bg-black/5 p-4 font-bold">
        <div>
          <router-link
            to="/admin/news"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >{{ $t("admin.docs.news") }}</router-link
          >

          -
          <span class="text-xs font-normal">{{
            $t("admin.docs.newsDescription")
          }}</span>
        </div>
        <div>
          <a
            href="https://note.com/singsoc/m/m19dd935e84e4"
            target="_blank"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >Note
          </a>
          -
          <span class="text-xs font-normal">{{
            $t("admin.docs.noteDescription")
          }}</span>
        </div>
        <div>
          <a
            href="https://docs.google.com/forms/d/e/1FAIpQLSfGR4kk65ynfkCRGJsvJz01HZf7AU1nGLL9Rn9i4G9-qiW6MQ/viewform"
            target="_blank"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >{{ $t("admin.docs.contact") }}</a
          >
          -
          <span class="text-xs font-normal">{{
            $t("admin.docs.contactDescription")
          }}</span>
        </div>
        <div>
          <router-link
            to="/admin/faq"
            class="text-op-teal inline-flex items-center justify-center text-sm font-bold"
            >{{ $t("admin.docs.faq") }}</router-link
          >
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";

import BackButton from "@/components/BackButton.vue";

import { useUserStore } from "@/store/user";

const MANUAL_BASE_URL = "https://docs.omochikaeri.com/manuals";

const manuals = [
  {
    url: `${MANUAL_BASE_URL}/manual.pdf`,
    linkKey: "menu.manualLink",
    descriptionKey: "admin.docs.manualDescription",
  },
  {
    url: `${MANUAL_BASE_URL}/delivery.pdf`,
    linkKey: "menu.deliveryManualLink",
    descriptionKey: "admin.docs.deliveryManualDescription",
  },
  {
    url: `${MANUAL_BASE_URL}/printer.pdf`,
    linkKey: "menu.printerManualLink",
    descriptionKey: "admin.docs.printerManualDescription",
  },
  {
    url: `${MANUAL_BASE_URL}/tips.pdf`,
    linkKey: "menu.tipsLink",
    descriptionKey: "admin.docs.tipsDescription",
  },
];

const articles = [
  {
    path: "/admin/docs/articles/article230930_line_official_account/",
    titleKey: "admin.docs.articles.lineOfficialAccount",
    date: "2023/09/30",
  },
  {
    path: "/admin/docs/articles/article231019_lunch_n_dinner/",
    titleKey: "admin.docs.articles.lunchAndDinner",
    date: "2023/10/19",
  },
  {
    path: "/admin/docs/articles/article231007_out_of_stock/",
    titleKey: "admin.docs.articles.outOfStock",
    date: "2023/10/07",
  },
  {
    path: "/admin/docs/articles/article240725_lead_time_management/",
    titleKey: "admin.docs.articles.leadTimeManagement",
    date: "2024/07/31",
  },
  {
    path: "/admin/docs/articles/article240727_configurations_of_dishes/",
    titleKey: "admin.docs.articles.configurationsOfDishes",
    date: "2024/07/31",
  },
  {
    path: "/admin/docs/articles/article240817_stripe_payouts/",
    titleKey: "admin.docs.articles.stripePayouts",
    date: "2024/08/19",
  },
  {
    path: "/admin/docs/articles/article250315_discounts/",
    titleKey: "admin.docs.articles.discounts",
    date: "2025/03/15",
  },
  {
    path: "/admin/docs/articles/totp_2fa_user_guide/",
    titleKey: "admin.docs.articles.totp2fa",
    date: "2025/11/29",
  },
  {
    path: "/admin/docs/articles/article261201_stripe_radar/",
    titleKey: "admin.docs.articles.stripeRadar",
    date: "2026/12/01",
  },
];

export default defineComponent({
  components: {
    BackButton,
  },
  setup() {
    const userStore = useUserStore();

    return {
      userStore,
      manuals,
      articles,
    };
  },
});
</script>
