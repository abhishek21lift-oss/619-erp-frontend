/**
 * One CSV cell, quoted and neutralised.
 *
 * Excel and Sheets treat a cell beginning `=`, `+`, `-` or `@` as a formula,
 * so a client or studio name typed into a public form can execute on the
 * operator's machine when an export is opened. Prefixing a single quote makes
 * the cell text; quoting handles the comma/quote/newline case at the same time.
 */
export function csvCell(value: unknown): string {
  const s = String(value ?? '');
  // A plain negative number is data, not a formula. `-2+3+cmd` is not.
  const negativeNumber = /^-?\d+(\.\d+)?%?$/.test(s);
  const risky = /^[=+@\t\r]/.test(s) || (s.startsWith('-') && !negativeNumber);
  return `"${(risky ? `'${s}` : s).replace(/"/g, '""')}"`;
}
