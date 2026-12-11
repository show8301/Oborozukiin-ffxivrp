// AUTH-05: new credentials only; never apply to login/currentPassword.
export const PASSWORD_HINT = "8–32 字，英文與數字至少各一個，可含符號";
export const PASSWORD_PATTERN = "(?=.*[A-Za-z])(?=.*[0-9])[ -~]{8,32}";
export function validNewPassword(value: unknown): value is string {
  return typeof value === "string" && /^[\x20-\x7e]{8,32}$/.test(value) && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
}
