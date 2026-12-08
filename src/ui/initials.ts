/** badge letters for a wrestler: the first letter or digit of each word, skipping quotes and other punctuation */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
}
