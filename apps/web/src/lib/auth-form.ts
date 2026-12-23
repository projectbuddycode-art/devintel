export type AuthFormValues = {
  email: string;
  password: string;
  fullName?: string;
};

export type AuthFieldErrors = {
  email?: string;
  password?: string;
  fullName?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthForm(
  values: AuthFormValues,
  mode: "login" | "signup",
): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  const email = values.email.trim();
  if (email.length === 0) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "Enter a valid email address.";
  }

  if (values.password.length === 0) {
    errors.password = "Password is required.";
  } else if (values.password.length < 8) {
    errors.password = "Password must be at least 8 characters.";
  }

  if (mode === "signup") {
    const name = values.fullName?.trim() ?? "";
    if (name.length === 0) {
      errors.fullName = "Full name is required.";
    }
  }

  return errors;
}

export function hasAuthFieldErrors(errors: AuthFieldErrors): boolean {
  return Boolean(errors.email || errors.password || errors.fullName);
}
