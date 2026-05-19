import * as fs from 'fs';
import * as path from 'path';

const ENV_PATH = path.join(process.cwd(), '.env.local');

export function readEnvFile(): Record<string, string> {
  try {
    const raw = fs.readFileSync(ENV_PATH, 'utf-8');
    const result: Record<string, string> = {};
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      result[key] = val;
    }
    return result;
  } catch {
    return {};
  }
}

export function writeEnvFile(values: Record<string, string>): void {
  const lines = Object.entries(values)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`);
  const tmpPath = ENV_PATH + '.tmp';
  fs.writeFileSync(tmpPath, lines.join('\n') + '\n', 'utf-8');
  fs.renameSync(tmpPath, ENV_PATH);
}
