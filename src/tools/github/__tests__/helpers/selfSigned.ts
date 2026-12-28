import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/** Makes a key and a self-signed certificate for `127.0.0.1`; no file of them is left. */
export function selfSigned(): { readonly key: Buffer; readonly cert: Buffer } {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-tls-'));
  const key = path.join(folder, 'key');
  const cert = path.join(folder, 'cert');
  try {
    execFileSync(
      'openssl',
      [
        ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
        ...['-subj', '/CN=127.0.0.1'],
        ...['-addext', 'subjectAltName=IP:127.0.0.1'],
        ...['-keyout', key, '-out', cert],
      ],
      { stdio: 'ignore' },
    );
    return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
