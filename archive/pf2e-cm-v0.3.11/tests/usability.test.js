import { test } from "node:test";
import assert from "node:assert/strict";
import { isLowResolutionWarning } from "../scripts/core/usability.js";

const CORE =
  "Foundry Virtual Tabletop requires a usable window dimensions of 1024px by 768px or greater. " +
  "The current dimensions of this window are 725px by 331px.";

test("M10: recognises Foundry's low resolution warning from the Foundry test 15.12.", () => {
  assert.equal(isLowResolutionWarning(CORE), true);
  assert.equal(isLowResolutionWarning(CORE.replace("725px by 331px", "390px by 844px")), true);
});

test("M10: other notifications are kept", () => {
  assert.equal(isLowResolutionWarning("User Player2 lacks permission to update Setting"), false);
  assert.equal(isLowResolutionWarning("Fenster 1024px"), false);
  assert.equal(isLowResolutionWarning(undefined), false);
});
