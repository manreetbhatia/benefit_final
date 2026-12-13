export function mergeSpokenPrompt(current: string, spoken: string): string {
  const next = spoken.trim();
  if (!next) {
    return current;
  }
  const previous = current.trim();
  if (!previous) {
    return next;
  }
  if (previous.toLowerCase() === next.toLowerCase()) {
    return previous;
  }
  return `${previous}. ${next}`;
}
