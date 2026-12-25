export const NEW_PASSWORD = { autoComplete: "new-password", maxLength: 72, hint: "At least 8 characters" };

/** What's wrong with a password someone is choosing, or undefined. */
export function newPasswordProblem(password) {
    if (!password) return "Choose a password";
    return password.length < 8 ? "Use at least 8 characters" : undefined;
}
