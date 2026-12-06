import { useQuery } from '@tanstack/react-query';
import { BellOff } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { formatDateTime } from '../../lib/time';
import { silencesQuery, useEndSilence } from './silences.api';

/** Shown while notifications are switched off for everything. */
export function SilenceBanner() {
  const { data: silences } = useQuery(silencesQuery);
  const end = useEndSilence();
  const global = silences?.find((silence) => silence.monitorId === null);
  if (!global) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-night px-5 py-4 text-white">
      <span className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-full bg-white/10">
          <BellOff className="size-5" aria-hidden />
        </span>
        <span>
          <span className="block font-semibold">
            Уведомления выключены до {formatDateTime(global.endsAt)}
          </span>
          <span className="block text-sm text-white/60">
            {global.reason ? `${global.reason}. ` : ''}Проверки продолжаются.
          </span>
        </span>
      </span>
      <Button variant="lime" onClick={() => end.mutate(global.id)} loading={end.isPending}>
        Включить снова
      </Button>
    </div>
  );
}
