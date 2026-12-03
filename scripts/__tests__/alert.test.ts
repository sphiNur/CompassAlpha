/**
 * infra/alert/compass-alert.sh: the server's own failures reach the owner
 * (a failed backup, through OnFailure=compass-alert@%n.service).
 *
 * curl is stubbed on PATH and records what it was given; nothing touches
 * the network.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OPTIONAL_UNITS, unitsScript } from '../lib/deployRemote';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const SCRIPT = join(ROOT, 'infra/alert/compass-alert.sh');
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/**
 * A curl that writes its arguments, its standard input (the config with
 * the URL and the key) and the request body to files, and answers as
 * told.
 */
function curlStub(home: string, answer: 'ok' | 'refused' | 'down'): string {
  const body =
    answer === 'down'
      ? 'echo "curl: (7) Failed to connect" >&2; exit 7'
      : `echo '${answer === 'ok' ? '{"ok":true,"result":{}}' : '{"ok":false,"error_code":403,"description":"Forbidden"}'}' > "$out"`;
  return [
    '#!/bin/bash',
    `printf '%s\\n' "$@" > "${home}/curl.argv"`,
    `cat > "${home}/curl.stdin"`,
    'out=/dev/null',
    'while [ $# -gt 0 ]; do',
    '  case "$1" in',
    `    --data-binary) cp "\${2#@}" "${home}/curl.body"; shift;;`,
    '    --output) out="$2"; shift;;',
    '  esac',
    '  shift',
    'done',
    body,
    '',
  ].join('\n');
}

function run(
  env: string[],
  args: string[],
  opts: { curl?: 'ok' | 'refused' | 'down'; systemctl?: string } = {},
) {
  const home = mkdtempSync(join(tmpdir(), 'alert-'));
  dirs.push(home);
  const bin = join(home, 'bin');
  mkdirSync(bin);
  writeFileSync(join(home, '.env'), env.join('\n') + '\n');
  writeFileSync(join(bin, 'curl'), curlStub(home, opts.curl ?? 'ok'));
  chmodSync(join(bin, 'curl'), 0o755);
  writeFileSync(join(bin, 'systemctl'), `#!/bin/bash\necho "${opts.systemctl ?? 'exit-code'}"\n`);
  chmodSync(join(bin, 'systemctl'), 0o755);
  const r = spawnSync('bash', [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH ?? ''}`, ENV_FILE: join(home, '.env') },
  });
  const read = (name: string) =>
    existsSync(join(home, name)) ? readFileSync(join(home, name), 'utf8') : null;
  return { r, argv: read('curl.argv'), stdin: read('curl.stdin'), body: read('curl.body') };
}

const RELAY = ['TG_RELAY_URL=https://relay.example/send', 'COMPASS_RELAY_KEY=relay-key-123'];

describe('compass-alert.sh', () => {
  test('without a chat nothing is sent, and the unit that called it does not fail again', () => {
    const { r, argv } = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID='], ['the backup failed']);
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('[alert] not sent, ALERT_TELEGRAM_CHAT_ID is not set');
    expect(r.stderr).toContain('the backup failed');
    expect(argv).toBeNull();
  });

  test('through the relay when it is set: its message shape, the key in a header', () => {
    const { r, stdin, body } = run(
      [...RELAY, 'TELEGRAM_BOT_TOKEN=111:token', 'ALERT_TELEGRAM_CHAT_ID=-100123'],
      ['the backup failed'],
    );
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('[alert] sent through relay');
    expect(stdin).toContain('url = "https://relay.example/send"');
    expect(stdin).toContain('header = "x-compass-key: relay-key-123"');
    expect(JSON.parse(body!)).toEqual({
      method: 'sendMessage',
      params: { chat_id: -100123, text: 'the backup failed' },
    });
  });

  test('straight to the Bot API without a relay', () => {
    const { r, stdin, body } = run(
      ['TELEGRAM_BOT_TOKEN=111:token', 'ALERT_TELEGRAM_CHAT_ID=42'],
      ['the backup failed'],
    );
    expect(r.status).toBe(0);
    expect(stdin).toContain('url = "https://api.telegram.org/bot111:token/sendMessage"');
    expect(JSON.parse(body!)).toEqual({ chat_id: 42, text: 'the backup failed' });
  });

  test('the key and the token are never on the command line', () => {
    const relay = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'], ['x']);
    expect(relay.argv).not.toContain('relay-key-123');
    expect(relay.argv).not.toContain('relay.example');
    const direct = run(['TELEGRAM_BOT_TOKEN=111:token', 'ALERT_TELEGRAM_CHAT_ID=42'], ['x']);
    expect(direct.argv).not.toContain('111:token');
  });

  test('any text arrives as it was written', () => {
    const text = 'pg_dump: error: "relation" \\ not found\nline two\twith a tab';
    const { r, body } = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'], [text]);
    expect(r.status).toBe(0);
    expect(JSON.parse(body!).params.text).toBe(
      'pg_dump: error: "relation" \\ not found\nline two with a tab',
    );
  });

  test('a long text is cut to what Telegram takes', () => {
    const { body } = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'], ['x'.repeat(5000)]);
    expect(JSON.parse(body!).params.text).toHaveLength(3500);
  });

  test('a failed unit: its name, how it ended and where to look', () => {
    const { r, body } = run(
      [...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'],
      ['unit-failed', 'compass-backup.service'],
      { systemctl: 'exit-code' },
    );
    expect(r.status).toBe(0);
    const text: string = JSON.parse(body!).params.text;
    expect(text).toMatch(
      /^CompassAlpha: compass-backup\.service failed on \S+ at \d{4}-\d\d-\d\d \d\d:\d\d UTC\./,
    );
    expect(text).toContain('Result: exit-code.');
    expect(text).toContain('journalctl -u compass-backup.service -n 50');
  });

  test('a message that cannot be sent exits 1 and says so', () => {
    const down = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'], ['x'], { curl: 'down' });
    expect(down.r.status).toBe(1);
    expect(down.r.stderr).toContain('[alert] ERROR: could not reach relay');
    const refused = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=42'], ['x'], { curl: 'refused' });
    expect(refused.r.status).toBe(1);
    expect(refused.r.stderr).toContain('[alert] ERROR: relay refused the message');
    expect(refused.r.stderr).toContain('Forbidden');
  });

  test('a chat that is not a number, or no way to send, exits 1', () => {
    const name = run([...RELAY, 'ALERT_TELEGRAM_CHAT_ID=@owner'], ['x']);
    expect(name.r.status).toBe(1);
    expect(name.r.stderr).toContain('ALERT_TELEGRAM_CHAT_ID must be a number');
    expect(name.argv).toBeNull();
    const noWay = run(['ALERT_TELEGRAM_CHAT_ID=42'], ['x']);
    expect(noWay.r.status).toBe(1);
    expect(noWay.r.stderr).toContain('no way to send');
  });

  test('only one half of the relay settings falls back to the Bot API', () => {
    const { r, stdin } = run(
      [
        'TG_RELAY_URL=https://relay.example/send',
        'TELEGRAM_BOT_TOKEN=111:token',
        'ALERT_TELEGRAM_CHAT_ID=42',
      ],
      ['x'],
    );
    expect(r.status).toBe(0);
    expect(stdin).toContain('api.telegram.org');
  });
});

describe('the units that call it', () => {
  const unit = (path: string) => readFileSync(join(ROOT, path), 'utf8');

  test('a failed backup starts the alert for its own name', () => {
    expect(unit('infra/backup/compass-backup.service')).toMatch(
      /^OnFailure=compass-alert@%n\.service$/m,
    );
  });

  test('the alert unit runs the script with the failed unit, as the app user', () => {
    const alert = unit('infra/systemd/compass-alert@.service');
    expect(alert).toMatch(
      /^ExecStart=\/bin\/bash \/home\/ubuntu\/compass-alpha\/infra\/alert\/compass-alert\.sh unit-failed %i$/m,
    );
    expect(alert).toMatch(/^Type=oneshot$/m);
    expect(alert).toMatch(/^User=ubuntu$/m);
    // It alerts about others: a failure of its own starts nothing.
    expect(alert).not.toMatch(/^OnFailure=/m);
  });

  test('a deploy installs the alert unit with the others', () => {
    // What the script does with it, and for a release that has no such
    // file, is run in deployRemote.test.ts.
    expect(OPTIONAL_UNITS).toContain('compass-alert@.service');
    expect(unitsScript()).toContain(
      "sudo cp '/home/ubuntu/compass-alpha/infra/systemd/compass-alert@.service' '/etc/systemd/system/compass-alert@.service'",
    );
  });
});

describe('the probe from outside (.github/workflows/probe.yml)', () => {
  const probe = readFileSync(join(ROOT, '.github/workflows/probe.yml'), 'utf8');

  test('runs on a schedule, and not at all until the URL is set', () => {
    expect(probe).toMatch(/^ {2}schedule:\n {4}- cron: '[\d,]+ \* \* \* \*'$/m);
    expect(probe).toContain("if: ${{ vars.PROBE_BASE_URL != '' }}");
  });

  test('asks /health/ready and prints status codes only (the logs are public)', () => {
    expect(probe).toContain('"${BASE%/}/health/ready"');
    expect(probe).toContain('--output /dev/null');
    expect(probe).not.toMatch(/cat \/tmp|--include|-i /);
  });

  test('writes to the chat when the answer changes, and fails while the app is down', () => {
    expect(probe).toContain(
      "(steps.probe.outputs.up == '0' && steps.before.outputs.conclusion != 'failure') ||",
    );
    expect(probe).toContain(
      "(steps.probe.outputs.up == '1' && steps.before.outputs.conclusion == 'failure')",
    );
    expect(probe).toMatch(/if: steps\.probe\.outputs\.up == '0'\n\s+run: \|\n[\s\S]*exit 1/);
  });

  test('reads the repository, writes nothing to it, and names no secret in a command', () => {
    expect(probe).toMatch(/^permissions:\n {2}contents: read\n {2}actions: read$/m);
    expect(probe).not.toMatch(/\$\{\{ secrets\.[A-Z_]+ \}\}.*curl|curl.*\$\{\{ secrets\./);
  });
});
