export function exportCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const safe = (value: string | number) =>
    typeof value === 'string' && /^\s*[=+@-]/.test(value) ? "'" + value : String(value);
  const csv = [headers, ...rows]
    .map((row) => row.map((value) => `"${safe(value).replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
