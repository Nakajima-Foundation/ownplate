import { ref } from "vue";
import { defineStore } from "pinia";

interface DialogAlertData {
  // 見出しは無くてよい。DialogBox が v-if で出し分けており、確認だけのダイアログは
  // code だけで呼ばれる（PaymentSection の Stripe 連携解除など）。
  title?: string;
  code: string;
  callback: () => void;
}
interface DialogErrorData {
  message?: string;
  message2?: string;
  code?: string;
  // DialogBox が Sentry へ渡すもの。捕まえた例外をそのまま入れる。
  error?: unknown;
}
interface DialogTipsData {
  key: string;
}
// 閉じるだけのお知らせ。呼び出し元の画面が消えた後も出したいときに使う。
interface DialogInfoData {
  code: string;
}
interface Dialog {
  info?: DialogInfoData;
  alert?: DialogAlertData;
  error?: DialogErrorData;
  tips?: DialogTipsData;
}

export const useDialogStore = defineStore("dialogStore", () => {
  const dialog = ref<null | Dialog>(null);

  const resetDialog = () => {
    dialog.value = null;
  };
  const setAlert = (params: DialogAlertData) => {
    dialog.value = { alert: params };
  };
  const setInfo = (params: DialogInfoData) => {
    dialog.value = { info: params };
  };
  const setErrorMessage = (params: DialogErrorData) => {
    dialog.value = { error: params };
  };
  const setTips = (params: DialogTipsData) => {
    dialog.value = { tips: params };
  };

  return {
    dialog,
    resetDialog,
    setAlert,
    setInfo,
    setErrorMessage,
    setTips,
  };
});
