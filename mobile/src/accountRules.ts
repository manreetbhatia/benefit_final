export type SignupInput = {
  username: string;
  password: string;
  name: string;
  cards: string[];
};

export const USERNAME_MAX = 32;

export function cleanUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function cleanName(name: string): string {
  return name.split(/\s+/).filter(Boolean).join(" ");
}

/** Usernames become part of a storage key, so only these characters are allowed. */
export function isUsername(username: string): boolean {
  return username.length <= USERNAME_MAX && /^[a-z0-9_]+$/.test(username);
}

/** The desktop signup checks, in the same order. Returns the message to show, or null. */
export function signupProblem(input: SignupInput): string | null {
  const username = cleanUsername(input.username);
  if (username.length > USERNAME_MAX) {
    return `Username must be ${USERNAME_MAX} characters or fewer.`;
  }
  if (username.length < 3 || !isUsername(username) || !/[a-z0-9]/.test(username)) {
    return "Username must be at least 3 letters or numbers.";
  }
  if (input.password.length < 6) {
    return "Password must be at least 6 characters.";
  }
  if (!cleanName(input.name)) {
    return "Enter the name to show on the account.";
  }
  if (!input.cards.length) {
    return "Select at least one card.";
  }
  return null;
}
