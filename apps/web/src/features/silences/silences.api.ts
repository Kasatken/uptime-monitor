import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateSilenceInput, SilenceDto } from '@vigil/shared';
import { api } from '../../lib/api-client';

export const silencesQuery = queryOptions({
  queryKey: ['silences'],
  queryFn: () => api<SilenceDto[]>('/silences'),
  // ends on its own: refetch now and then so the banner disappears in time
  refetchInterval: 60_000,
});

/** The silence that applies to a monitor: its own, or a global one. */
export const silenceFor = (silences: SilenceDto[] | undefined, monitorId: string) =>
  silences?.find((silence) => silence.monitorId === monitorId) ??
  silences?.find((silence) => silence.monitorId === null);

export function useCreateSilence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<CreateSilenceInput> & { minutes: number }) =>
      api<SilenceDto>('/silences', { method: 'POST', json: { monitorId: null, ...input } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: silencesQuery.queryKey }),
  });
}

export function useEndSilence() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/silences/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: silencesQuery.queryKey }),
  });
}
