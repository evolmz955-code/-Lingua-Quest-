import assert from "node:assert/strict";
import { createClozePrompt } from "../helpers/cloze";

const sentence = createClozePrompt({
  spanish: "aprovechar",
  persian: "بهره بردن",
  example: "Quiero aprovechar el tiempo.",
});
assert.equal(sentence, "Quiero _______ el tiempo.");
assert.ok(!sentence.toLocaleLowerCase().includes("aprovechar"));

const noExample = createClozePrompt({
  spanish: "la tranquilidad",
  persian: "آرامش",
});
assert.equal(noExample, "معنی فارسی: آرامش · _______");
assert.ok(!noExample.includes("la tranquilidad"));

const mismatchedExample = createClozePrompt({
  spanish: "desenvolverse",
  persian: "از پس کاری برآمدن",
  example: "Poco a poco, me desenvuelvo mejor.",
});
assert.equal(mismatchedExample, "معنی فارسی: از پس کاری برآمدن · _______");
assert.ok(!mismatchedExample.includes("desenvolverse"));

assert.equal(createClozePrompt(undefined), "_______");

console.log("✓ Cloze prompts hide answers when examples are absent or mismatched.");
