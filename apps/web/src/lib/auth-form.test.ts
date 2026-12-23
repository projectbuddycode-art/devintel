import { describe, expect, it } from "vitest";
import { hasAuthFieldErrors, validateAuthForm } from "./auth-form";

describe("auth form validation", () => {
  it("requires a valid email and password for login", () => {
    const errors = validateAuthForm({ email: "not-an-email", password: "short" }, "login");
    expect(errors.email).toBeDefined();
    expect(errors.password).toBeDefined();
    expect(hasAuthFieldErrors(errors)).toBe(true);
  });

  it("requires a full name on signup", () => {
    const errors = validateAuthForm(
      { email: "ada@devintel.dev", password: "longenough", fullName: "" },
      "signup",
    );
    expect(errors.fullName).toBeDefined();
  });

  it("accepts a complete login payload", () => {
    const errors = validateAuthForm(
      { email: "ada@devintel.dev", password: "longenough" },
      "login",
    );
    expect(hasAuthFieldErrors(errors)).toBe(false);
  });
});
