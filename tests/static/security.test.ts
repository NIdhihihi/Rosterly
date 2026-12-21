import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function sourceFiles(dir: string, extensions = /\.(ts|tsx|js|jsx)$/): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      files.push(...sourceFiles(full, extensions));
    } else if (extensions.test(name)) {
      files.push(full);
    }
  }
  return files;
}

function readAll(files: string[]): Array<{ file: string; content: string }> {
  return files.map((file) => ({
    file: relative(ROOT, file).replace(/\\/g, '/'),
    content: readFileSync(file, 'utf8'),
  }));
}

describe('SEC-02 and SEC-08 static security checks', () => {
  it('SEC-02 keeps the reset token server-side and compares hashed tokens in constant time', () => {
    const appConfig = readFileSync(join(ROOT, 'src/lib/appConfig.ts'), 'utf8');
    expect(appConfig).toContain('timingSafeEqual');
    expect(appConfig).toContain("createHash('sha256')");
    expect(appConfig).not.toContain('=== expected');

    const clientFiles = readAll([
      ...sourceFiles(join(ROOT, 'src/components')),
      ...sourceFiles(join(ROOT, 'src/app/(app)')),
    ]);
    expect(clientFiles.filter(({ content }) => content.includes('DEMO_RESET_TOKEN'))).toEqual([]);

    // The built client bundle must never contain the variable name or its value.
    const staticDir = join(ROOT, '.next/static');
    if (existsSync(staticDir)) {
      const token = process.env.DEMO_RESET_TOKEN;
      const bundles = readAll(sourceFiles(staticDir, /\.(js|css|html)$/));
      const leaks = bundles.filter(
        ({ content }) =>
          content.includes('DEMO_RESET_TOKEN') ||
          (token !== undefined && token.length > 0 && content.includes(token)),
      );
      expect(leaks.map(({ file }) => file)).toEqual([]);
    }
  });

  it('SEC-07 has no dangerouslySetInnerHTML in src', () => {
    const files = readAll(sourceFiles(join(ROOT, 'src')));
    expect(files.filter(({ content }) => content.includes('dangerouslySetInnerHTML'))).toEqual([]);
  });

  it('SEC-08 uses only NEXT_PUBLIC_APP_URL as a public env variable and holds no secret-like strings', () => {
    const files = readAll(sourceFiles(join(ROOT, 'src')));
    const publicNames = new Set<string>();
    for (const { content } of files) {
      for (const match of content.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) {
        publicNames.add(match[0]);
      }
    }
    expect([...publicNames]).toEqual(['NEXT_PUBLIC_APP_URL']);

    const envExample = readFileSync(join(ROOT, '.env.example'), 'utf8');
    const examplePublicNames = new Set(
      [...envExample.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)].map((match) => match[0]),
    );
    expect([...examplePublicNames]).toEqual(['NEXT_PUBLIC_APP_URL']);

    const secretPatterns = [
      /\bsk_(?:live|test)_[A-Za-z0-9]{10,}/,
      /\bgh[pousr]_[A-Za-z0-9]{20,}/,
      /\bAKIA[0-9A-Z]{16}\b/,
      /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
      /postgres(?:ql)?:\/\/[^\s"'`]+:[^\s"'`@]+@/i,
    ];
    const leaks: string[] = [];
    for (const { file, content } of files) {
      for (const pattern of secretPatterns) {
        if (pattern.test(content)) leaks.push(`${file}: ${pattern.source}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('SEC-08 ignores env files in git and keeps .env.example tracked-eligible', () => {
    const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
    expect(gitignore).toMatch(/^\.env\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);

    let ignored = false;
    try {
      execFileSync('git', ['check-ignore', '-q', '.env.local'], { cwd: ROOT });
      ignored = true;
    } catch {
      ignored = false;
    }
    expect(ignored).toBe(true);

    let exampleIgnored = false;
    try {
      execFileSync('git', ['check-ignore', '-q', '.env.example'], { cwd: ROOT });
      exampleIgnored = true;
    } catch {
      exampleIgnored = false;
    }
    expect(exampleIgnored).toBe(false);
  });

  it('SEC-03 never runs prisma migrate reset from application code or scripts', () => {
    const files = readAll([
      ...sourceFiles(join(ROOT, 'src')),
      ...sourceFiles(join(ROOT, 'scripts')),
      ...sourceFiles(join(ROOT, '.github')),
    ]);
    const offenders = files.filter(({ content }) => /migrate\s+reset|db\s+push/.test(content));
    expect(offenders.map(({ file }) => file)).toEqual([]);
    const pkg = readFileSync(join(ROOT, 'package.json'), 'utf8');
    expect(pkg).not.toMatch(/migrate\s+reset|db\s+push/);
  });
});
