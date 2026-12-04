/** Build a matching key without changing the displayed name, course code, or eligibility. */
export function catalogSearchKey(value: string): string {
  return value.normalize('NFKC')
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ').trim().toLocaleLowerCase('fa');
}
