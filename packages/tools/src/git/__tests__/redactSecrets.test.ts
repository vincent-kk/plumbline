// filid:contract AC-git-redaction
import { describe, expect, it } from 'vitest';
import { redactSecrets } from '../lib/mask/redactSecrets';

/** A token-shaped value built at run time, so no literal token sits in the source. */
const fakeToken = (prefix: string) => `${prefix}${'A1b2C3d4E5'.repeat(4)}`;

describe('redactSecrets', () => {
  it.each([
    [
      'https://user:secret@github.com/owner/repo.git',
      'https://github.com/owner/repo.git',
    ],
    [
      `https://${fakeToken('ghp_')}@github.com/owner/repo`,
      'https://github.com/owner/repo',
    ],
    ['https://user@example.com/owner/repo', 'https://example.com/owner/repo'],
    ['ssh://git@github.com/owner/repo.git', 'ssh://github.com/owner/repo.git'],
    [
      "fatal: unable to access 'https://x-access-token:secret@github.com/o/r/': error",
      "fatal: unable to access 'https://github.com/o/r/': error",
    ],
    ['https://user:p@ss@host.example/r.git', 'https://host.example/r.git'],
    ["'https://user:s3/cr@et@host/r'", "'https://***@host/r'"],
    ['password=hidden db_password=hidden x', 'password=*** db_password=*** x'],
    ['https://a/b https://c/d', 'https://a/b https://c/d'],
    ['https://h.example/@scope/pkg', 'https://h.example/@scope/pkg'],
    ['https://to/ken@host/r', 'https://***@host/r'],
    ['https://user:80/80@host/r', 'https://***@host/r'],
    ['https://user:a://b@host/r', 'https://***@host/r'],
    ['https://user:hid/@host/r', 'https://***@host/r'],
    ['https://proxy/https://user:hid/@host', 'https://***@host'],
    [`https://us'er@hid?den@host/r`, 'https://***@host/r'],
    ['https://h/?token=hid@den', 'https://h/?token=***'],
    [`https://us'er:x@host/r`, 'https://host/r'],
    ['--token=hidden --api-key=hidden', '--token=*** --api-key=***'],
    ['Password: hidden', 'Password: ***'],
    ['PASSWORD="hidden"', 'PASSWORD=***'],
    ["token='hidden' x", 'token=*** x'],
    ['password = "hid den" x', 'password = *** x'],
    ['password="hid\\"den" x', 'password=*** x'],
    ['password="hid den', 'password=***'],
    ['{"access_token":"hidden","a":1}', '{"access_token":***,"a":1}'],
    ['{\\"token\\": \\"hidden\\"}', '{\\"token\\": ***'],
    ["{ user: 'a', secret: 'hidden' }", "{ user: 'a', secret: *** }"],
    ['{token:hidden}', '{token:***'],
    ['MY_DB_PASSWORD=hidden', 'MY_DB_PASSWORD=***'],
    ['clientSecret: hidden', 'clientSecret: ***'],
    ['OPENAI_API_KEY=hidden', 'OPENAI_API_KEY=***'],
    ['AWS_SECRET_ACCESS_KEY=hidden', 'AWS_SECRET_ACCESS_KEY=***'],
    ['SECRET_KEY=hidden', 'SECRET_KEY=***'],
    ['DEPLOY_PRIVATE_KEY="hidden"', 'DEPLOY_PRIVATE_KEY=***'],
    ['const apiKey = "hidden";', 'const apiKey = ***;'],
    ['spring.datasource.password=hidden', 'spring.datasource.password=***'],
    ['const apiKey: string = "hidden";', 'const apiKey: string = ***;'],
    ['api_key: str = "hidden"', 'api_key: str = ***'],
    ['apiKey := "hidden"', 'apiKey := ***'],
    ['config["apiKey"] = "hidden"', 'config["apiKey"] = ***'],
    ['$apiKey = "hidden";', '$apiKey = ***;'],
    ['this.#apiKey = "hidden";', 'this.#apiKey = ***;'],
    ["'password' => 'hidden',", "'password' => ***,"],
    ['if (password === "hidden")', 'if (password === ***)'],
    ['if (user.token === undefined)', 'if (user.token === undefined)'],
    ['apiKey => fetch(apiKey)', 'apiKey => fetch(apiKey)'],
    ['the password is wrong', 'the password is wrong'],
    ['DB_PASSWORD=hid#den&hidden end', 'DB_PASSWORD=*** end'],
    ['--color-token: #fff;', '--color-token: #fff;'],
  ])('removes the user information of %j', (input, expected) => {
    expect(redactSecrets(input)).toBe(expected);
  });

  it('hides a token of each GitHub prefix in a git argument', () => {
    for (const prefix of [
      'ghp_',
      'gho_',
      'ghu_',
      'ghs_',
      'ghr_',
      'github_pat_',
    ]) {
      const token = fakeToken(prefix);
      const redacted = redactSecrets(`-c http.extraHeader=X-Token ${token}`);
      expect(redacted, prefix).not.toContain(token);
      expect(redacted, prefix).toContain('***');
    }
  });

  it('hides Authorization, Bearer and token values', () => {
    expect(redactSecrets('Authorization: Bearer abc.def.ghi')).toBe(
      'Authorization: ***',
    );
    expect(redactSecrets('authorization=token 0123456789abcdef')).toBe(
      'authorization=***',
    );
    expect(redactSecrets('sent bearer abcdefghijkl to the host')).toBe(
      'sent bearer *** to the host',
    );
  });

  it.each([
    ['Authorization: Negotiate YIIhidden'],
    ['Authorization: NTLM TlRMhidden=='],
    ['Authorization: Digest username="u", response="hidden"'],
    ['authorization = Basic aGlkZGVu'],
    ['"Authorization": "Basic aGlkZGVu"'],
  ])('hides all that follows in the line of %j', (line) => {
    const redacted = redactSecrets(`first\n${line}\r\nlast`);
    expect(redacted).toMatch(
      /^first\n"?authorization"?\s*[:=] \*{3}\r\nlast$/i,
    );
  });

  it.each([
    [
      'https://host.example/x?token=abc123&page=2',
      'https://host.example/x?token=***&page=2',
    ],
    [
      'https://host.example/cb?access_token=abc.def#top',
      'https://host.example/cb?access_token=***',
    ],
    [
      'https://host.example/a?api_key=abc123&x=1',
      'https://host.example/a?api_key=***&x=1',
    ],
    [
      'https://host.example/a?jwt=e30.e30.sig',
      'https://host.example/a?jwt=***',
    ],
    ['request failed with token=abc123def', 'request failed with token=***'],
  ])('hides a token, api_key or jwt value in %j', (input, expected) => {
    expect(redactSecrets(input)).toBe(expected);
  });

  it.each([
    ['AWS', `AKIA${'A1B2'.repeat(4)}`],
    ['AWS for a while', `ASIA${'Z9Y8'.repeat(4)}`],
    ['a model', `sk-${'a1B2'.repeat(6)}`],
    ['a model of a project', `sk-proj-${'a1_B2-'.repeat(8)}x`],
    ['a model by its maker', `sk-ant-api03-${'a1B2'.repeat(12)}`],
    ['Slack', `xoxb-${'123456-'.repeat(3)}abcDEF`],
    ['Google', `AIza${'aB1_-'.repeat(7)}`],
    ['GitLab', `glpat-${'a1B2-'.repeat(4)}`],
    ['GitLab with parts', `glpat-${'a1B2_'.repeat(5)}.01.a1b2c3d4e`],
    ['npm', `npm_${'a1B2'.repeat(9)}`],
    ['Stripe', `sk_live_${'a1B2'.repeat(6)}`],
  ])('hides a key of %s that stands alone', (_, key) => {
    expect(redactSecrets(`use '${key}', then`)).toBe("use '***', then");
    expect(redactSecrets(key)).toBe('***');
  });

  it('hides a private key with all of its lines, also one that is cut', () => {
    const [begin, end] = ['BEGIN', 'END'].map(
      (word) => `-----${word} OPENSSH PRIVATE KEY-----`,
    );
    const lines = `${'b3Blbn'.repeat(11)}\nAAAA==`;
    expect(redactSecrets(`a\n${begin}\n${lines}\n${end}\nb`)).toBe('a\n***\nb');
    expect(redactSecrets(`a\n${begin}\n${lines}`)).toBe('a\n***');
    expect(redactSecrets('-----BEGIN PRIVATE KEY-----\\nMII\\n"')).toBe('***');
    const open = '-----BEGIN PUBLIC KEY-----\nMII\n-----END PUBLIC KEY-----';
    expect(redactSecrets(open)).toBe(open);
  });

  it.each([
    ...['sk-fading-circle-container-wide', 'task-1234567890-1234567890-12'],
    ...['disk-0123456789012345678901234', 'AKIAFFONTE', 'xoxo-see-you-soon'],
    ...['npm_config_registry=https://a.example/b', 'npm_package_version'],
    ...['monkey = 1', 'hotkey: x', 'primary_key=id', 'keyboard=us', 'key = 5'],
    ...['secretary: Ann', 'tokens: 5', 'the api key is old', 'glpat-short'],
    ...['list.secrets.map(x)', 'max.tokens=5', 'sk_live_mode', 'sk_test'],
  ])('leaves %j, which only looks like a key', (text) => {
    expect(redactSecrets(text)).toBe(text);
  });

  it('leaves text without secrets unchanged', () => {
    const text =
      "fatal: no such path 'src/a@b.ts' in HEAD; see https://github.com/owner/repo/pull/12 and git@github.com:o/r";
    expect(redactSecrets(text)).toBe(text);
  });
});
