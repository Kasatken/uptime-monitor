import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreatedProbeDto, CreateProbeInput, ProbeDto, RegionalStatusDto } from '@vigil/shared';
import { api } from '../../lib/api-client';

export const probesQuery = queryOptions({
  queryKey: ['probes'],
  queryFn: () => api<ProbeDto[]>('/probes'),
  refetchInterval: 60_000,
});

export const regionsQuery = (monitorId: string) =>
  queryOptions({
    queryKey: ['monitors', monitorId, 'regions'],
    queryFn: () => api<RegionalStatusDto[]>(`/monitors/${monitorId}/regions`),
  });

export function useCreateProbe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProbeInput) =>
      api<CreatedProbeDto>('/probes', { method: 'POST', json: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: probesQuery.queryKey }),
  });
}

export function useDeleteProbe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/probes/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: probesQuery.queryKey }),
  });
}
