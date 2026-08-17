/**
 * Side-by-side stack environment variables: AWF_HOST_PORT_OFFSET and
 * AWF_TMP_ROOT.
 *
 * Both env vars are read once at module load — the same pattern as
 * AWF_CONTAINER_PREFIX in src/constants.ts and src/config/network-policy.ts —
 * so each test re-requires the compose stack via jest.resetModules() after
 * setting the environment, proving the computed container names, published
 * host ports, and tmpfs overlays differ between two concurrent stacks.
 */

// Mock execa module (must remain per-file — jest.mock() is hoisted before imports)
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('execa', () => require('./test-helpers/mock-execa.test-utils').execaMockFactory());

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { baseConfig, mockNetworkConfig } from './test-helpers/docker-test-fixtures.test-utils';
import { WrapperConfig } from './types';

interface ComposeModule {
  generateDockerCompose: (
    config: WrapperConfig,
    networkConfig: { subnet: string; squidIp: string; agentIp: string },
  ) => { services: Record<string, any> };
}

/** Sets env, resets the module registry, and requires a fresh compose-generator. */
function freshComposeWithEnv(env: Record<string, string | undefined>): ComposeModule {
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('./compose-generator') as ComposeModule;
}

describe('side-by-side stacks (AWF_HOST_PORT_OFFSET / AWF_TMP_ROOT)', () => {
  const savedOffset = process.env.AWF_HOST_PORT_OFFSET;
  const savedTmpRoot = process.env.AWF_TMP_ROOT;
  let workDir: string;

  beforeEach(() => {
    workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'awf-sbs-'));
  });

  afterEach(() => {
    fs.rmSync(workDir, { recursive: true, force: true });
    if (savedOffset === undefined) {
      delete process.env.AWF_HOST_PORT_OFFSET;
    } else {
      process.env.AWF_HOST_PORT_OFFSET = savedOffset;
    }
    if (savedTmpRoot === undefined) {
      delete process.env.AWF_TMP_ROOT;
    } else {
      process.env.AWF_TMP_ROOT = savedTmpRoot;
    }
    jest.resetModules();
  });

  function composeFor(module: ComposeModule): { services: Record<string, any> } {
    return module.generateDockerCompose(
      { ...baseConfig, workDir } as WrapperConfig,
      mockNetworkConfig,
    );
  }

  it('defaults: publishes 3128:3128 and overlays /tmp/gh-aw/mcp-logs', () => {
    const result = composeFor(freshComposeWithEnv({
      AWF_HOST_PORT_OFFSET: undefined,
      AWF_TMP_ROOT: undefined,
    }));
    expect(result.services['squid-proxy'].ports).toContain('3128:3128');
    expect(result.services['agent'].tmpfs).toContain('/tmp/gh-aw/mcp-logs:rw,noexec,nosuid,size=1m');
    expect(result.services['agent'].tmpfs).toContain('/host/tmp/gh-aw/mcp-logs:rw,noexec,nosuid,size=1m');
  });

  it('AWF_HOST_PORT_OFFSET shifts only the host side of the squid publish', () => {
    const result = composeFor(freshComposeWithEnv({ AWF_HOST_PORT_OFFSET: '10000' }));
    const squid = result.services['squid-proxy'];
    expect(squid.ports).toEqual(['13128:3128']);
    // Container-internal port (healthcheck) is unchanged.
    expect(squid.healthcheck.test).toContain('3128');
  });

  it('AWF_TMP_ROOT relocates the agent mcp-logs tmpfs overlays', () => {
    const result = composeFor(freshComposeWithEnv({ AWF_TMP_ROOT: '/tmp/gh-aw-b' }));
    const tmpfs: string[] = result.services['agent'].tmpfs;
    expect(tmpfs).toContain('/tmp/gh-aw-b/mcp-logs:rw,noexec,nosuid,size=1m');
    expect(tmpfs).toContain('/host/tmp/gh-aw-b/mcp-logs:rw,noexec,nosuid,size=1m');
    expect(tmpfs).not.toContain('/tmp/gh-aw/mcp-logs:rw,noexec,nosuid,size=1m');
  });

  it('rejects a non-integer AWF_HOST_PORT_OFFSET', () => {
    expect(() => freshComposeWithEnv({ AWF_HOST_PORT_OFFSET: 'abc' })).toThrow(/AWF_HOST_PORT_OFFSET/);
  });

  it('two stacks compute non-colliding squid publishes and names', () => {
    const stackA = composeFor(freshComposeWithEnv({
      AWF_HOST_PORT_OFFSET: undefined,
      AWF_CONTAINER_PREFIX: undefined,
    }));
    const stackB = composeFor(freshComposeWithEnv({
      AWF_HOST_PORT_OFFSET: '10000',
      AWF_CONTAINER_PREFIX: 'awfb',
    }));
    expect(stackA.services['squid-proxy'].ports[0]).toBe('3128:3128');
    expect(stackB.services['squid-proxy'].ports[0]).toBe('13128:3128');
    expect(stackA.services['squid-proxy'].container_name).toBe('awf-squid');
    expect(stackB.services['squid-proxy'].container_name).toBe('awfb-awf-squid');
    // Container-internal service ports stay identical across stacks.
    expect(stackA.services['squid-proxy'].ports[0].split(':')[1])
      .toBe(stackB.services['squid-proxy'].ports[0].split(':')[1]);
  });
});
