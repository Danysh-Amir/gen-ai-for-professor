// One set of password rules, used by the sign-up and reset forms (live checklist) and by the server actions.
export const PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (p: string) => p.length >= 8 },
  { id: "lower", label: "A lowercase letter (a to z)", test: (p: string) => /[a-z]/.test(p) },
  { id: "upper", label: "An uppercase letter (A to Z)", test: (p: string) => /[A-Z]/.test(p) },
  { id: "digit", label: "A number (0 to 9)", test: (p: string) => /\d/.test(p) },
  { id: "symbol", label: "A symbol, such as ! @ # $ or %", test: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
] as const;

export const PASSWORD_HINT = "Use at least 8 characters with uppercase and lowercase letters, a number and a symbol.";

/** The first rule a password breaks, as a sentence for an error message; null when it passes all of them. */
export function passwordProblem(password: string): string | null {
  if (password.length > 72) return "The password can be at most 72 characters.";
  const broken = PASSWORD_RULES.find((r) => !r.test(password));
  return broken ? `The password needs ${broken.label.charAt(0).toLowerCase()}${broken.label.slice(1)}.` : null;
}
