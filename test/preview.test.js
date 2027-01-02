const { test } = require("node:test");
const assert = require("node:assert/strict");
const { fitScale } = require("../src/preview");

test("Fit keeps equations readable and respects the existing zoom", () => {
  assert.equal(fitScale(406, 200, 100), 100);
  assert.equal(fitScale(406, 500, 100), 80);
  assert.equal(fitScale(406, 1000, 200), 80);
  assert.equal(fitScale(406, 1000, 100), 50);
  assert.equal(fitScale(0, 500, 90), 90);
  assert.equal(fitScale(406, 0, 120), 120);
});
