import type { ProbeJobDto, ProbeResultInput } from '@vigil/shared';
import type { ProbeApi } from './agent.js';

export function createHttpApi(baseUrl: string, token: string): ProbeApi {
  const request = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/probe${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        ...init.headers,
      },
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status === 401) throw new Error('Vigil отклонил токен: проверьте PROBE_TOKEN');
    if (!response.ok) throw new Error(`Vigil ответил ${response.status}`);
    return response;
  };

  return {
    fetchJobs: async () => (await request('/jobs')).json() as Promise<ProbeJobDto[]>,
    sendResults: async (results: ProbeResultInput[]) => {
      await request('/results', { method: 'POST', body: JSON.stringify(results) });
    },
  };
}
