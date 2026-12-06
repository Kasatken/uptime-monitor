import { useQueryClient } from '@tanstack/react-query';
import {
  type CheckDto,
  type CheckPointDto,
  formatDuration,
  type RegionalStatusDto,
} from '@vigil/shared';
import { toast } from 'sonner';
import { useLiveEvent } from '../../live/live-provider';
import { incidentKeys } from '../incidents/incidents.api';
import {
  checksQuery,
  monitorKeys,
  monitorQuery,
  overviewQuery,
  RECENT_CHECKS,
  SPARKLINE_POINTS,
  storeMonitor,
} from '../monitors/monitors.api';
import { probesQuery, regionsQuery } from '../probes/probes.api';
import { silencesQuery } from '../silences/silences.api';

const toPoint = ({ status, responseMs, checkedAt }: CheckDto): CheckPointDto => ({
  status,
  responseMs,
  checkedAt,
});

export function useAdminLiveSync() {
  const queryClient = useQueryClient();

  useLiveEvent('monitor:checked', ({ monitor, check }) => {
    queryClient.setQueryData(monitorQuery(monitor.id).queryKey, monitor);

    queryClient.setQueryData(overviewQuery.queryKey, (list) =>
      list?.map((item) =>
        item.id === monitor.id
          ? {
              ...item,
              ...monitor,
              recentChecks: [...item.recentChecks, toPoint(check)].slice(-SPARKLINE_POINTS),
            }
          : item,
      ),
    );

    queryClient.setQueryData(checksQuery(monitor.id).queryKey, (checks) =>
      checks ? [check, ...checks].slice(0, RECENT_CHECKS) : checks,
    );

    queryClient.setQueriesData<CheckPointDto[]>(
      { queryKey: ['monitors', monitor.id, 'response-times'] },
      (points) => (points ? [...points, toPoint(check)] : points),
    );

    void queryClient.invalidateQueries({ queryKey: monitorKeys.stats(monitor.id) });
  });

  useLiveEvent('monitor:saved', (monitor) => storeMonitor(queryClient, monitor));

  useLiveEvent('monitor:removed', ({ id }) => {
    queryClient.setQueryData(overviewQuery.queryKey, (list) => list?.filter((m) => m.id !== id));
    queryClient.removeQueries({ queryKey: monitorKeys.detail(id) });
  });

  useLiveEvent('region:checked', ({ monitorId, region }) => {
    const replace = (regions: RegionalStatusDto[]) => [
      ...regions.filter((r) => r.probeId !== region.probeId),
      region,
    ];
    queryClient.setQueryData(overviewQuery.queryKey, (list) =>
      list?.map((item) =>
        item.id === monitorId ? { ...item, regions: replace(item.regions) } : item,
      ),
    );
    queryClient.setQueryData(regionsQuery(monitorId).queryKey, (regions) =>
      regions ? replace(regions) : regions,
    );
  });

  useLiveEvent('silences:changed', () => {
    void queryClient.invalidateQueries({ queryKey: silencesQuery.queryKey });
  });

  useLiveEvent('probes:changed', () => {
    void queryClient.invalidateQueries({ queryKey: probesQuery.queryKey });
  });

  useLiveEvent('incident:opened', (incident) => {
    toast.error(`${incident.monitorName} не работает`, {
      description: incident.cause ?? undefined,
    });
    void queryClient.invalidateQueries({ queryKey: incidentKeys.all });
  });

  useLiveEvent('incident:resolved', (incident) => {
    const downtime = incident.resolvedAt
      ? new Date(incident.resolvedAt).getTime() - new Date(incident.startedAt).getTime()
      : 0;
    toast.success(`${incident.monitorName} снова работает`, {
      description: `Простой: ${formatDuration(downtime)}`,
    });
    void queryClient.invalidateQueries({ queryKey: incidentKeys.all });
  });
}
