// The rollback workflow had never connected.
//
// Its only live run (2026-11-04) failed, and the log said why only after the
// fix was rehearsed on 2026-12-10: "can't connect without a private SSH key or
// password". `rollback.yml` asked for `secrets.SSH_KEY`; this repository's
// secret is `SSH_PRIVATE_KEY`, which is what deploy.yml has always used. So
// the emergency path would have failed at the first step in an incident, with
// nobody having noticed for five weeks.
//
// Two cheap assertions: the rollback authenticates with the same secret as
// deploy, and it verifies the build it just started instead of trusting
// `docker compose up -d`.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const WF = path.join(process.cwd(), '.github', 'workflows');
const read = (f: string) => fs.readFileSync(path.join(WF, f), 'utf8');

const sshKeySecret = (workflow: string) =>
  /key:\s*\$\{\{\s*secrets\.(\w+)\s*\}\}/.exec(workflow)?.[1];

describe('rollback workflow', () => {
  it('authenticates with the same secret as deploy', () => {
    const deploy = sshKeySecret(read('deploy.yml'));
    const rollback = sshKeySecret(read('rollback.yml'));
    expect(deploy).toBe('SSH_PRIVATE_KEY');
    expect(rollback).toBe(deploy);
  });

  it('verifies the rolled-back build instead of trusting `up -d`', () => {
    const yml = read('rollback.yml');
    expect(yml).toContain('verify-serving.sh');
    expect(yml).toContain('.frontend-deployed-sha.new');
    expect(yml).toContain('--build-arg GIT_SHA=');
  });
});
