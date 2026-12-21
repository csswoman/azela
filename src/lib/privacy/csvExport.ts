/**
 * Converts an array of row objects into RFC-4180 CSV with UTF-8 BOM for spreadsheet compatibility.
 * Also guards against spreadsheet formula injection for string values starting with =, +, -, @, \t, \r.
 */
function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text: string;
  if (typeof value === 'object') {
    text = JSON.stringify(value);
  } else {
    text = String(value);
  }
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function rowsToCsv(rows: unknown[]): string {
  if (!rows.length) return '';
  const records = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r));
  if (!records.length) return '';

  const columnSet = new Set<string>();
  for (const row of records) {
    for (const key of Object.keys(row)) {
      columnSet.add(key);
    }
  }
  const columns = Array.from(columnSet);
  const header = columns.map(escapeCsvCell).join(',');
  const lines = records.map((row) => columns.map((col) => escapeCsvCell(row[col])).join(','));
  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
