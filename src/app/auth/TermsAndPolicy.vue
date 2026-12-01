<template>
  <I18nT keypath="auth.signupTerms.message" tag="div">
    <template #terms>
      <router-link :to="termsPath" target="_blank">
        <span class="text-op-teal">{{ $t("auth.signupTerms.terms") }}</span>
      </router-link>
    </template>
    <template #privacy>
      <router-link :to="policyPath" target="_blank">
        <span class="text-op-teal">{{ $t("auth.signupTerms.privacy") }}</span>
      </router-link>
    </template>
  </I18nT>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { I18nT } from "vue-i18n";

export default defineComponent({
  components: {
    I18nT,
  },
  setup() {
    const termsPath = "/terms/user";
    const policyPath = "/privacy";
    return {
      termsPath,
      policyPath,
    };
  },
});
</script>
