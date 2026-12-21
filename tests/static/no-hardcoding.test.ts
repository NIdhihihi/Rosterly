import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as dataset from '../../seed/seed-dataset';

const ROOT = process.cwd();

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      files.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(name)) {
      files.push(full);
    }
  }
  return files;
}

/** Remove block and full-line comments so doc comments do not look like logic. */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const targets = ['src/domain', 'src/services', 'src/app'].flatMap((dir) =>
  sourceFiles(join(ROOT, dir)).map((file) => ({
    file: relative(ROOT, file).replace(/\\/g, '/'),
    code: stripComments(readFileSync(file, 'utf8')),
  })),
);

const seedNames = [
  ...new Set([
    ...dataset.employees.map((item) => item.fullName),
    ...dataset.employees.map((item) => item.employeeCode),
    ...dataset.brands.map((item) => item.name),
    ...dataset.processTypes.map((item) => item.name),
    ...dataset.pods.map((item) => item.name),
  ]),
];

describe('TC-36 hardcoding scan', () => {
  it('TC-36 keeps seed employee, brand, process type and pod names out of logic', () => {
    const violations: string[] = [];
    for (const name of seedNames) {
      const pattern = new RegExp(`\\b${escapeRegExp(name)}\\b`, 'i');
      for (const { file, code } of targets) {
        if (pattern.test(code)) violations.push(`${file}: ${name}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('TC-36 keeps weekday names out of scheduling logic', () => {
    const weekday = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i;
    const violations = targets.filter(({ code }) => weekday.test(code)).map(({ file }) => file);
    // UI display labels live under src/components, not in the logic layers.
    expect(violations).toEqual([]);
  });

  it('TC-36 keeps seed holiday dates out of logic', () => {
    const violations: string[] = [];
    for (const date of dataset.holidayDates) {
      for (const { file, code } of targets) {
        if (code.includes(date)) violations.push(`${file}: ${date}`);
      }
    }
    // Also reject any hardcoded YYYY-MM-DD literal in the pure domain layer.
    const domainDate = targets.filter(
      ({ file, code }) => file.startsWith('src/domain/') && /\b20\d{2}-\d{2}-\d{2}\b/.test(code),
    );
    expect(violations).toEqual([]);
    expect(domainDate.map(({ file }) => file)).toEqual([]);
  });

  it('TC-36 does not hardcode staffing numbers or a week start', () => {
    const patterns: Array<{ label: string; regex: RegExp; dirs: string[] }> = [
      {
        label: 'literal min staff or required staff',
        regex: /\b(?:minStaff(?:Default)?|requiredStaff)\s*[:=]\s*[1-9]\d*/,
        dirs: ['src/domain', 'src/services', 'src/app'],
      },
      {
        label: 'literal availability comparison',
        regex: /\bavailable\s*[<>]=?\s*[1-9]\d*/,
        dirs: ['src/domain'],
      },
      {
        label: 'literal week start',
        regex: /\bweekStartsOn\s*[:=]\s*[1-7]\b/,
        dirs: ['src/domain', 'src/services', 'src/app'],
      },
    ];
    const violations: string[] = [];
    for (const { label, regex, dirs } of patterns) {
      for (const { file, code } of targets) {
        if (!dirs.some((dir) => file.startsWith(`${dir}/`))) continue;
        if (regex.test(code)) violations.push(`${file}: ${label}`);
      }
    }
    expect(violations).toEqual([]);
  });
});
