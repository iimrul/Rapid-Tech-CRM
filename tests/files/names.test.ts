import { expect, it } from 'vitest';
import { attachmentHeader, cleanFileName, formatFileSize } from '@/server/files/names';

it('a file name keeps no folders, no hidden characters and at most 200 characters', () => {
  expect(cleanFileName('C:\\Users\\me\\brief.pdf')).toBe('brief.pdf');
  expect(cleanFileName('../../etc/passwd')).toBe('passwd');
  expect(cleanFileName('  report\u0000\r\n final.docx  ')).toBe('report final.docx');
  // A right-to-left mark could make "invoice\u202Efdp.exe" look like a PDF.
  expect(cleanFileName('invoice\u202Efdp.exe')).toBe('invoicefdp.exe');
  expect(cleanFileName('')).toBe('file');
  expect(cleanFileName('..')).toBe('file');
  expect(cleanFileName('রিপোর্ট.pdf')).toBe('রিপোর্ট.pdf');
  const long = cleanFileName(`${'a'.repeat(300)}.pdf`);
  expect(long).toHaveLength(200);
  expect(long.endsWith('.pdf')).toBe(true);
});

it('the download header survives any file name', () => {
  const names = [
    'brief.pdf',
    'my "best" report.pdf',
    'a\\b.txt',
    'line\r\nbreak.txt',
    'রিপোর্ট.pdf',
    "it's (draft) *v2*.docx",
  ];
  for (const name of names) {
    const header = attachmentHeader(name);
    expect(header, name).not.toMatch(/[\r\n]/);
    const match = /^attachment; filename="([\x20-\x7e]*)"; filename\*=UTF-8''([\w%!.~-]+)$/.exec(
      header,
    );
    expect(match, name).not.toBeNull();
    expect(match?.[1], name).not.toMatch(/["\\]/);
    expect(decodeURIComponent(match?.[2] ?? ''), name).toBe(name);
  }
  expect(attachmentHeader('brief.pdf')).toBe(
    `attachment; filename="brief.pdf"; filename*=UTF-8''brief.pdf`,
  );
});

it('says how big a file is', () => {
  expect(formatFileSize(1)).toBe('1 byte');
  expect(formatFileSize(1023)).toBe('1,023 bytes');
  expect(formatFileSize(1024)).toBe('1 KB');
  expect(formatFileSize(1536)).toBe('2 KB');
  expect(formatFileSize(1_048_576)).toBe('1.0 MB');
  expect(formatFileSize(26_214_400)).toBe('25.0 MB');
});
