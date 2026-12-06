import { ProbeAgent } from './agent.js';
import { createHttpApi } from './http-api.js';

const SYNC_EVERY_MS = 60_000;
const FLUSH_EVERY_MS = 5_000;

const baseUrl = process.env.VIGIL_URL;
const token = process.env.PROBE_TOKEN;
if (!baseUrl || !token) {
  console.error('Задайте VIGIL_URL и PROBE_TOKEN, например:');
  console.error('  VIGIL_URL=https://status.example.com PROBE_TOKEN=vgp_... node vigil-probe.mjs');
  process.exit(1);
}

const log = (message: string) => console.log(`${new Date().toISOString()} ${message}`);
const api = createHttpApi(baseUrl, token);
const agent = new ProbeAgent(api);

async function sync() {
  try {
    agent.sync(await api.fetchJobs());
  } catch (error) {
    log(`не удалось получить задания: ${(error as Error).message}`);
  }
}

async function flush() {
  try {
    await agent.flush();
  } catch (error) {
    log(`не удалось отправить ${agent.pendingResults} результатов: ${(error as Error).message}`);
  }
}

await sync();
log(`запущен, проверок: ${agent.activeJobs}`);
const syncTimer = setInterval(sync, SYNC_EVERY_MS);
const flushTimer = setInterval(flush, FLUSH_EVERY_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(syncTimer);
    clearInterval(flushTimer);
    agent.stopAll();
    await flush();
    process.exit(0);
  });
}
