/** One CSV field: quoted when needed; cells that start with = + - @ get a leading ' so spreadsheets do not run them as formulas. */
export function csvCell(v: string | number): string {
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const toCsv = (rows: (string | number)[][]): string => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** Browser download of a text file. */
export function downloadText(filename: string, text: string, type = 'text/csv;charset=utf-8'): void {
  // BOM so Excel reads UTF-8 (₹, names) correctly
  const url = URL.createObjectURL(new Blob([type.startsWith('text/csv') ? '\uFEFF' + text : text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
