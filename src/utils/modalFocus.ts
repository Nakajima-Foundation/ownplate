import { onMounted, onUnmounted, type Ref } from "vue";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), a[href]";

// Tab で次に移る位置。-1 は、操作できるものが無いか、まだどれにも移っていないこと。
export const nextFocusIndex = (
  current: number,
  count: number,
  isBackward: boolean,
): number => {
  if (count === 0) return -1;
  if (isBackward) return current <= 0 ? count - 1 : current - 1;
  return (current + 1) % count;
};

// 開いている間、キーボードの操作をモーダルの中に留める。aria-modal だけでは後ろの画面へ移れてしまう。
// 閉じた後の戻し先は、開いた側が決める。
export const useModalFocus = (root: Ref<HTMLElement | null>) => {
  const keepInside = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !root.value) return;
    event.preventDefault();
    const items = [...root.value.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const current = items.findIndex((item) => item === document.activeElement);
    const next = nextFocusIndex(current, items.length, event.shiftKey);
    (items[next] ?? root.value).focus();
  };

  onMounted(() => {
    root.value?.focus();
    document.addEventListener("keydown", keepInside);
  });
  onUnmounted(() => document.removeEventListener("keydown", keepInside));
};
