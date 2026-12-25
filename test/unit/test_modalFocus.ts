import test from "node:test";
import assert from "node:assert/strict";

import { nextFocusIndex } from "../../src/utils/modalFocus";

test("Tab goes around inside the modal in both directions", () => {
  assert.equal(nextFocusIndex(0, 3, false), 1);
  assert.equal(nextFocusIndex(2, 3, false), 0);
  assert.equal(nextFocusIndex(2, 3, true), 1);
  assert.equal(nextFocusIndex(0, 3, true), 2);
});

test("Tab enters the modal when nothing in it is focused yet", () => {
  assert.equal(nextFocusIndex(-1, 3, false), 0);
  assert.equal(nextFocusIndex(-1, 3, true), 2);
});

test("a modal without controls has nowhere to go", () => {
  assert.equal(nextFocusIndex(-1, 0, false), -1);
  assert.equal(nextFocusIndex(-1, 0, true), -1);
});
