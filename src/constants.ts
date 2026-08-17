/**
 * Container names used in Docker Compose and referenced by docker CLI commands.
 * Extracted as constants so that generateDockerCompose() and helpers like
 * fastKillAgentContainer() stay in sync.
 *
 * AWF_CONTAINER_PREFIX: when set, all container names are prefixed with this
 * value plus a dash, enabling multiple concurrent AWF instances on one Docker
 * daemon. Example: AWF_CONTAINER_PREFIX=run-123 → 'run-123-awf-agent'.
 */
const containerPrefix = process.env.AWF_CONTAINER_PREFIX
  ? `${process.env.AWF_CONTAINER_PREFIX}-`
  : '';

const prefixed = (name: string): string => `${containerPrefix}${name}`;

/**
 * AWF_TMP_ROOT: root directory for AWF's host-side shared state (currently
 * the MCP logs directory, e.g. `${AWF_TMP_ROOT}/mcp-logs`). Default
 * /tmp/gh-aw. Two concurrent AWF stacks on one host must not share this
 * root; set AWF_TMP_ROOT per stack alongside AWF_CONTAINER_PREFIX.
 */
export const TMP_ROOT: string = process.env.AWF_TMP_ROOT || '/tmp/gh-aw';

export const AGENT_CONTAINER_NAME = prefixed('awf-agent');
export const SQUID_CONTAINER_NAME = prefixed('awf-squid');
export const IPTABLES_INIT_CONTAINER_NAME = prefixed('awf-iptables-init');
export const API_PROXY_CONTAINER_NAME = prefixed('awf-api-proxy');
export const DOH_PROXY_CONTAINER_NAME = prefixed('awf-doh-proxy');
export const CLI_PROXY_CONTAINER_NAME = prefixed('awf-cli-proxy');
export const ENCLAVE_MCP_SERVER_CONTAINER_NAME = prefixed('awf-enclave-mcp-server');
export const ENCLAVE_AGENT_API_PROXY_CONTAINER_NAME = prefixed('awf-enclave-agent-api-proxy');

// SQUID_PORT is centralized in src/config/sandbox-network-policy.json and
// re-exported here so existing import sites keep working unchanged.
export { SQUID_PORT } from './config/network-policy';

/**
 * Maximum size (bytes) of a single environment variable value allowed through
 * --env-all passthrough. Variables exceeding this are skipped with a warning
 * to prevent E2BIG errors from ARG_MAX exhaustion.
 */
export const MAX_ENV_VALUE_SIZE = 64 * 1024; // 64 KB

/**
 * Total environment size (bytes) threshold for issuing an ARG_MAX warning.
 * Linux ARG_MAX is ~2 MB for argv + envp combined; warn well before that.
 */
export const ENV_SIZE_WARNING_THRESHOLD = 1_500_000; // ~1.5 MB
