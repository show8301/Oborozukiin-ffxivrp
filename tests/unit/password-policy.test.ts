import { expect, it } from "vitest";
import { validNewPassword } from "../../src/shared/password-policy";

it.each([
  ["Ab12345", false], ["Ab123456", true], ["A1" + "x".repeat(30), true], ["A1" + "x".repeat(31), false],
  ["abcdefgh", false], ["12345678", false], ["Ab12345!", true], [" Ab1234!", true], ["Ab1234! ", true],
  ["中文Ab12345", false], ["Ab12345\n", false],
])("validates new password boundary without trimming %j", (password, accepted) => {
  expect(validNewPassword(password)).toBe(accepted);
});
