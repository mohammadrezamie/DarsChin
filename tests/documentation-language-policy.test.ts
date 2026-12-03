import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { checkEnglishDocs, checkPersianDocs, checkRepositoryDocumentation, readableProse } = require('../scripts/check-documentation-language.cjs') as {
  checkEnglishDocs: (value: string) => boolean;
  checkRepositoryDocumentation: (root: string, legacyPaths: readonly string[]) => {errors: string[]; english: number; legacy: number};
  checkPersianDocs: (value: string) => boolean;
  readableProse: (value: string) => string;
};

describe('استاندارد اجباری مستندات فارسی درس‌چین', () => {
  it('متن راهنمای فارسی همراه با نام API، کد و لینک انگلیسی را می‌پذیرد', () => {
    expect(checkPersianDocs([
      '# راهنمای اصلی فارسی درس‌چین',
      'این سند برای توسعه‌دهندهٔ ایرانی نوشته شده و مراحل آزمون و امنیت را توضیح می‌دهد.',
      '`bun run verify` و `DARSCHYN_DATA_DIR` باید به صورت معتبر حفظ شوند.',
      '[راهنمای توسعه](https://example.com/development)',
      '```bash',
      'npm run build',
      '```',
    ].join('\n'))).toBe(true);
  });
  it('اجازهٔ بازگشت یک مستند کامل به متن صرفاً انگلیسی را نمی‌دهد', () => {
    expect(checkPersianDocs('# Getting started\nAll official project documentation should be written in English.')).toBe(false);
  });
  it('فقط داشتن یک واژهٔ فارسی کنار بدنهٔ انگلیسی را کافی نمی‌داند', () => {
    expect(checkPersianDocs('# درس‌چین\nThis is a comprehensive English-only long developer guide '.repeat(15))).toBe(false);
  });
  it('کدهای فنی و آدرس‌های لینک را به عنوان متن انسانی برای سنجش زبان نمی‌شمارد', () => {
    const result = readableProse('توضیح فارسی [راهنما](https://example.com/english) و `someEnglishVariable`');
    expect(result).toContain('توضیح فارسی');
    expect(result).not.toContain('someEnglishVariable');
    expect(result).not.toContain('example.com');
  });
});


describe('English GitHub documentation transition', () => {
  const english = 'This guide explains the public repository workflow and validation requirements.';
  const persian = 'این سند روند توسعه، آزمون و بررسی امنیت درس‌چین را توضیح می‌دهد.';

  it('accepts English prose and small Persian product quotations, not Persian prose or code alone', () => {
    expect(checkEnglishDocs(english + ' «درس‌چین»')).toBe(true);
    expect(checkEnglishDocs(persian)).toBe(false);
    expect(checkEnglishDocs('`A long identifier is not documentation prose`')).toBe(false);
  });

  it('checks both tracks and requires new documents to be English by default', () => {
    const root = mkdtempSync(join(tmpdir(), 'darschin-doc-language-'));
    try {
      mkdirSync(join(root, 'docs'));
      for (const file of ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'SECURITY.md']) {
        writeFileSync(join(root, file), english);
      }
      writeFileSync(join(root, 'docs/legacy.md'), persian);
      writeFileSync(join(root, 'docs/new.md'), persian);
      const legacy = ['docs/legacy.md'];
      const first = checkRepositoryDocumentation(root, legacy);
      expect(first.errors).toEqual(['docs/new.md: expected English prose']);
      writeFileSync(join(root, 'docs/new.md'), english);
      expect(checkRepositoryDocumentation(root, legacy)).toEqual({ errors: [], english: 5, legacy: 1 });
      writeFileSync(join(root, 'docs/legacy.md'), english);
      expect(checkRepositoryDocumentation(root, legacy).errors).toEqual(['docs/legacy.md: expected Persian legacy prose']);
      expect(checkRepositoryDocumentation(root, []).errors).toEqual([]);
      expect(checkRepositoryDocumentation(root, ['docs/missing.md']).errors).toEqual(['Unknown or missing legacy document: docs/missing.md']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
