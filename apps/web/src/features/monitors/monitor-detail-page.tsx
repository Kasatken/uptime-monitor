import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDuration, formatInterval, type MonitorDto } from '@vigil/shared';
import {
  ArrowLeft,
  BellOff,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { type ReactNode, useState, ViewTransition } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { ResponseChart } from '../../components/charts/response-chart';
import { UptimeBars, UptimeBarsLegend } from '../../components/charts/uptime-bars';
import { STATUS_META, StatusChip, StatusDot } from '../../components/status';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, Chip, Skeleton } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { LoadError } from '../../components/ui/load-error';
import { Segmented } from '../../components/ui/segmented';
import { isNotFound } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { formatMs, formatUptime } from '../../lib/format';
import { formatDateTime, formatTime, timeAgo, useNow } from '../../lib/time';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });
const formatDate = (iso: string) => dateFormat.format(new Date(iso));

import { monitorIncidentsQuery } from '../incidents/incidents.api';
import { regionsQuery } from '../probes/probes.api';
import { SilenceDialog } from '../silences/silence-dialog';
import { silenceFor, silencesQuery, useEndSilence } from '../silences/silences.api';
import { HeartbeatSnippet } from './heartbeat-snippet';
import { MonitorSheet } from './monitor-sheet';
import {
  checksQuery,
  monitorQuery,
  overviewQuery,
  responseTimesQuery,
  statsQuery,
  useDeleteMonitor,
  useRunCheck,
  useTogglePause,
} from './monitors.api';
import {
  describeTarget,
  isNetworkCheck,
  monitorTransitionName,
  primaryFigure,
  TYPE_META,
} from './presentation';

const RANGES = [
  { value: 6, label: '6 ч' },
  { value: 24, label: '24 ч' },
  { value: 168, label: '7 дней' },
];

export function MonitorDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const query = useQuery({
    ...monitorQuery(id),
    // Coming from the dashboard the card already has everything the header needs:
    // no skeleton, and the card has something to morph into
    placeholderData: () =>
      queryClient.getQueryData(overviewQuery.queryKey)?.find((item) => item.id === id),
  });
  const monitor = query.data;

  if (query.isPending) return <DetailSkeleton />;
  if (!monitor) {
    if (!isNotFound(query.error)) {
      return (
        <Card>
          <LoadError title="Не удалось загрузить монитор" query={query} className="py-16" />
        </Card>
      );
    }
    return (
      <div className="py-20 text-center">
        <p className="text-lg font-bold">Такого монитора больше нет</p>
        <Link to="/admin" className="mt-3 inline-block font-medium text-fg-muted hover:text-fg">
          ← Ко всем мониторам
        </Link>
      </div>
    );
  }
  return <MonitorDetail monitor={monitor} />;
}

function MonitorDetail({ monitor }: { monitor: MonitorDto }) {
  const [params, setParams] = useSearchParams();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const stats = useQuery(statsQuery(monitor.id));
  const now = useNow();

  return (
    <div className="space-y-4">
      <Link
        to="/admin"
        className="mb-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-surface px-4 text-[13px] font-semibold shadow-card hover:bg-surface-muted"
      >
        <ArrowLeft className="size-4" /> Все мониторы
      </Link>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Hero
          monitor={monitor}
          onEdit={() => setParams({ edit: '1' })}
          onDelete={() => setConfirmDelete(true)}
        />

        <div className="grid grid-cols-2 gap-4">
          {monitor.type === 'deadline' ? (
            <DeadlineTiles monitor={monitor} />
          ) : (
            <>
              <StatTile
                label="Аптайм за 24 ч"
                value={formatUptime(stats.data?.uptime['24h'] ?? null)}
                loading={stats.isPending}
              />
              <StatTile
                label="Аптайм за 30 дней"
                value={formatUptime(stats.data?.uptime['30d'] ?? null)}
                loading={stats.isPending}
              />
              {monitor.type === 'heartbeat' ? (
                <StatTile
                  label="Последний сигнал"
                  value={timeAgo(monitor.lastHeartbeatAt, now)}
                  hint={
                    monitor.lastHeartbeatAt
                      ? formatDateTime(monitor.lastHeartbeatAt)
                      : 'Ждём первый'
                  }
                  fill="bg-mint"
                />
              ) : (
                <StatTile
                  label="Средний ответ"
                  value={formatMs(stats.data?.avgResponseMs24h ?? null)}
                  hint={
                    stats.data?.p95ResponseMs24h
                      ? `p95 — ${formatMs(stats.data.p95ResponseMs24h)}`
                      : 'за 24 часа'
                  }
                  loading={stats.isPending}
                  fill="bg-mint"
                />
              )}
              <SslTile monitor={monitor} now={now} />
            </>
          )}
        </div>
      </div>

      {monitor.type === 'heartbeat' && monitor.heartbeatToken && (
        <HeartbeatSnippet
          token={monitor.heartbeatToken}
          intervalSeconds={monitor.intervalSeconds}
        />
      )}

      {isNetworkCheck(monitor.type) && <ResponseTimeCard monitorId={monitor.id} />}
      {isNetworkCheck(monitor.type) && <RegionsCard monitorId={monitor.id} />}

      <Card className="pb-6">
        <CardHeader
          title="Последние 90 дней"
          description={`Аптайм ${formatUptime(stats.data?.uptime['90d'] ?? null)}`}
        />
        <div className="px-5 pt-5 sm:px-6">
          {stats.data ? (
            <>
              <UptimeBars days={stats.data.days} label="Аптайм по дням за последние 90 дней" />
              <UptimeBarsLegend days={stats.data.days.length} />
            </>
          ) : stats.isPending ? (
            <Skeleton className="h-10 rounded-full" />
          ) : (
            <LoadError title="Не удалось загрузить статистику" query={stats} className="py-2" />
          )}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <RecentChecks monitorId={monitor.id} />
        <MonitorIncidents monitorId={monitor.id} />
      </div>

      <MonitorSheet
        open={params.get('edit') === '1'}
        onClose={() => setParams({}, { replace: true })}
        monitor={monitor}
      />
      <DeleteDialog
        monitor={monitor}
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function Hero({
  monitor,
  onEdit,
  onDelete,
}: {
  monitor: MonitorDto;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const now = useNow();
  const runCheck = useRunCheck(monitor.id);
  const togglePause = useTogglePause(monitor);
  const meta = STATUS_META[monitor.status];
  const paused = monitor.status === 'paused';
  const onColor = !paused;
  const problem =
    (monitor.status === 'down' || monitor.status === 'degraded') && monitor.lastMessage;

  const checkNow = () =>
    runCheck.mutate(undefined, {
      onSuccess: (check) => {
        if (!check) toast.info('Проверять пока нечего — ждём первый сигнал');
        else if (check.status === 'down') toast.error(`Проверка не прошла: ${check.message ?? ''}`);
        else toast.success(`${STATUS_META[check.status].label} · ${formatMs(check.responseMs)}`);
      },
      onError: (error) => toast.error(error.message),
    });

  const lastSeen = `Проверен ${timeAgo(monitor.lastCheckedAt, now)}`;
  const figure = primaryFigure(monitor, now);
  const { data: silences } = useQuery(silencesQuery);
  const silence = silenceFor(silences, monitor.id);
  const endSilence = useEndSilence();
  const [silenceOpen, setSilenceOpen] = useState(false);

  return (
    <ViewTransition name={monitorTransitionName(monitor.id)} enter="none" exit="none">
      <section
        className={cn(
          'flex flex-col gap-6 rounded-card p-6 transition-colors duration-500 sm:p-7',
          meta.fill,
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip status={monitor.status} onColor={onColor} />
          <Chip className={onColor ? 'bg-white/35 text-on-color' : undefined}>
            {TYPE_META[monitor.type].label}
          </Chip>
          <Chip className={onColor ? 'bg-white/35 text-on-color' : undefined}>
            каждые {formatInterval(monitor.intervalSeconds)}
          </Chip>
          {silence && (
            <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-night pr-1 pl-3 text-[13px] font-semibold text-white">
              <BellOff className="size-3.5" aria-hidden />
              {silence.monitorId ? 'Тишина' : 'Тишина для всех'} до{' '}
              {formatTime(silence.endsAt).slice(0, 5)}
              <button
                type="button"
                aria-label="Снова присылать уведомления"
                onClick={() => endSilence.mutate(silence.id)}
                className="grid size-6 place-items-center rounded-full hover:bg-white/15"
              >
                <X className="size-3.5" />
              </button>
            </span>
          )}
        </div>

        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight break-words sm:text-4xl">
            {monitor.name}
          </h1>
          {monitor.type === 'http' ? (
            <a
              href={monitor.config.url}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 font-mono text-sm opacity-80 hover:opacity-100"
            >
              {describeTarget(monitor)} <ExternalLink className="size-3.5" />
            </a>
          ) : (
            <p className="mt-2 font-mono text-sm opacity-80">{describeTarget(monitor)}</p>
          )}
        </div>

        {problem && (
          <p className="rounded-2xl bg-white/55 px-4 py-3 text-sm font-semibold">
            {monitor.lastMessage}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-6">
          <div>
            {monitor.type === 'heartbeat' ? (
              <p className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">
                {monitor.lastHeartbeatAt ? timeAgo(monitor.lastHeartbeatAt, now) : '—'}
              </p>
            ) : (
              <p className="font-display text-5xl font-semibold tracking-tight tabular sm:text-6xl">
                {figure.value}
              </p>
            )}
            <p className="mt-1 text-sm opacity-80">
              {paused
                ? 'Проверки на паузе'
                : monitor.type === 'heartbeat'
                  ? 'последний сигнал'
                  : monitor.type === 'deadline'
                    ? figure.caption
                    : lastSeen}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              variant="night"
              onClick={checkNow}
              loading={runCheck.isPending}
              disabled={paused}
            >
              {!runCheck.isPending && <RefreshCw />} Проверить
            </Button>
            <Button
              variant={onColor ? 'onColor' : 'secondary'}
              size="icon"
              aria-label={paused ? 'Возобновить' : 'Поставить на паузу'}
              title={paused ? 'Возобновить' : 'Поставить на паузу'}
              loading={togglePause.isPending}
              onClick={() =>
                togglePause.mutate(undefined, {
                  onSuccess: (m) =>
                    toast.success(
                      m.status === 'paused' ? 'Мониторинг на паузе' : 'Мониторинг возобновлён',
                    ),
                })
              }
            >
              {!togglePause.isPending && (paused ? <Play /> : <Pause />)}
            </Button>
            <Button
              variant={onColor ? 'onColor' : 'secondary'}
              size="icon"
              aria-label="Изменить"
              title="Изменить"
              onClick={onEdit}
            >
              <Pencil />
            </Button>
            {!silence && (
              <Button
                variant={onColor ? 'onColor' : 'secondary'}
                size="icon"
                aria-label="Тишина"
                title="Не присылать уведомления"
                onClick={() => setSilenceOpen(true)}
              >
                <BellOff />
              </Button>
            )}
            <Button
              variant={onColor ? 'onColor' : 'secondary'}
              size="icon"
              aria-label="Удалить"
              title="Удалить"
              onClick={onDelete}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
        <SilenceDialog
          open={silenceOpen}
          onClose={() => setSilenceOpen(false)}
          monitor={{ id: monitor.id, name: monitor.name }}
        />
      </section>
    </ViewTransition>
  );
}

function StatTile({
  label,
  value,
  hint,
  fill,
  loading,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  fill?: string;
  loading?: boolean;
  icon?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex min-h-36 flex-col rounded-card p-5',
        fill ? `${fill} text-on-color` : 'bg-surface shadow-card',
      )}
    >
      <p className={cn('text-sm font-medium', fill ? 'opacity-80' : 'text-fg-muted')}>{label}</p>
      <div className="mt-auto pt-4">
        {loading ? (
          <Skeleton className="h-9 w-24" />
        ) : (
          <p className="flex items-center gap-2 font-display text-2xl font-semibold tracking-tight tabular sm:text-3xl">
            {icon}
            {value}
          </p>
        )}
        {hint && (
          <p className={cn('mt-1 text-xs tabular', fill ? 'opacity-80' : 'text-fg-subtle')}>
            {hint}
          </p>
        )}
      </div>
    </div>
  );
}

function SslTile({ monitor, now }: { monitor: MonitorDto; now: number }) {
  if (monitor.type !== 'http' || !monitor.config.url.startsWith('https:')) {
    return (
      <StatTile
        label="Тревога после"
        value={`${monitor.failureThreshold} ${monitor.failureThreshold === 1 ? 'сбоя' : 'сбоев'}`}
        hint="подряд"
        fill="bg-pink"
      />
    );
  }
  if (!monitor.sslExpiresAt) {
    return (
      <StatTile
        label="SSL-сертификат"
        value="—"
        hint="Проверим при следующем запуске"
        fill="bg-pink"
      />
    );
  }
  const daysLeft = Math.floor((new Date(monitor.sslExpiresAt).getTime() - now) / 86_400_000);
  const fill = daysLeft <= 7 ? 'bg-tomato' : daysLeft <= 21 ? 'bg-sun' : 'bg-pink';
  return (
    <StatTile
      label="SSL-сертификат"
      value={`${daysLeft} дн.`}
      icon={daysLeft > 21 ? <ShieldCheck className="size-6" aria-hidden /> : undefined}
      hint={`до ${formatDateTime(monitor.sslExpiresAt)}`}
      fill={fill}
    />
  );
}

function ResponseTimeCard({ monitorId }: { monitorId: string }) {
  const [hours, setHours] = useState(24);
  const query = useQuery(responseTimesQuery(monitorId, hours));

  return (
    <section className="rounded-card bg-night p-5 text-white sm:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Время ответа</h2>
          <p className="text-sm text-white/50">
            Линия — медиана, полоса над ней — p95. Красным отмечены сбои.
          </p>
        </div>
        <Segmented
          size="sm"
          tone="dark"
          label="Период"
          value={hours}
          onChange={setHours}
          options={RANGES}
        />
      </header>
      {query.isPending ? (
        <div className="h-[220px] animate-pulse rounded-2xl bg-white/5" />
      ) : query.data ? (
        <ResponseChart buckets={query.data} />
      ) : (
        <LoadError title="Не удалось загрузить график" query={query} />
      )}
    </section>
  );
}

function RecentChecks({ monitorId }: { monitorId: string }) {
  const query = useQuery(checksQuery(monitorId));
  const checks = query.data;

  return (
    <Card className="min-w-0 pb-2">
      <CardHeader title="Последние проверки" description="Обновляются сами" />
      {query.isPending ? (
        <div className="space-y-2 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : !checks ? (
        <LoadError title="Не удалось загрузить проверки" query={query} />
      ) : checks.length === 0 ? (
        <p className="px-6 py-10 text-center text-fg-muted">Проверок ещё не было.</p>
      ) : (
        <ol className="mt-3 max-h-[26rem] space-y-1 overflow-auto px-3 pb-3">
          {checks.map((check) => (
            <li
              key={check.id}
              className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-2xl px-3 py-2.5 hover:bg-surface-muted"
            >
              <StatusDot status={check.status} />
              <div className="min-w-0">
                <p className="text-sm font-semibold">
                  {check.statusCode ? `HTTP ${check.statusCode}` : STATUS_META[check.status].label}
                  <span className="ml-2 font-normal text-fg-subtle tabular">
                    {formatTime(check.checkedAt)}
                  </span>
                </p>
                {check.message && (
                  <p className="truncate text-xs text-fg-muted" title={check.message}>
                    {check.message}
                  </p>
                )}
              </div>
              <span className="text-sm font-semibold tabular">{formatMs(check.responseMs)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function MonitorIncidents({ monitorId }: { monitorId: string }) {
  const now = useNow();
  const query = useQuery(monitorIncidentsQuery(monitorId));
  const incidents = query.data;

  return (
    <Card className="min-w-0 pb-2">
      <CardHeader title="Инциденты" />
      {query.isPending ? (
        <div className="p-5">
          <Skeleton className="h-16" />
        </div>
      ) : !incidents ? (
        <LoadError title="Не удалось загрузить инциденты" query={query} />
      ) : incidents.length === 0 ? (
        <p className="px-6 py-10 text-center text-fg-muted">Сбоев не было. Так держать.</p>
      ) : (
        <ol className="mt-3 max-h-[26rem] space-y-2 overflow-auto px-3 pb-3">
          {incidents.map((incident) => {
            const ongoing = incident.resolvedAt === null;
            const end = incident.resolvedAt ? new Date(incident.resolvedAt).getTime() : now;
            return (
              <li
                key={incident.id}
                className={cn(
                  'rounded-3xl px-4 py-3',
                  ongoing ? 'bg-tomato text-on-color' : 'bg-surface-muted',
                )}
              >
                <div className="flex items-center justify-between gap-2 text-sm font-bold">
                  <span>{ongoing ? 'Продолжается' : 'Устранён'}</span>
                  <span className="tabular">
                    {formatDuration(end - new Date(incident.startedAt).getTime())}
                  </span>
                </div>
                <p
                  className={cn(
                    'mt-0.5 truncate text-xs',
                    ongoing ? 'opacity-80' : 'text-fg-muted',
                  )}
                >
                  {incident.cause ?? 'Без подробностей'}
                </p>
                <p
                  className={cn(
                    'mt-0.5 text-xs tabular',
                    ongoing ? 'opacity-80' : 'text-fg-subtle',
                  )}
                >
                  {formatDateTime(incident.startedAt)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

function DeleteDialog({
  monitor,
  open,
  onClose,
}: {
  monitor: MonitorDto;
  open: boolean;
  onClose: () => void;
}) {
  const remove = useDeleteMonitor();
  const navigate = useNavigate();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Удалить «${monitor.name}»?`}
      description="История проверок, статистика и инциденты удалятся вместе с ним — это нельзя отменить. Если нужно просто остановить проверки, поставьте монитор на паузу."
    >
      <div className="flex justify-end gap-2 px-6 pt-2 pb-6">
        <Button onClick={onClose}>Отмена</Button>
        <Button
          variant="danger"
          loading={remove.isPending}
          onClick={() =>
            remove.mutate(monitor.id, {
              onSuccess: () => {
                toast.success(`«${monitor.name}» удалён`);
                navigate('/admin', { replace: true });
              },
              onError: (error) => toast.error(error.message),
            })
          }
        >
          Удалить
        </Button>
      </div>
    </Dialog>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-40 rounded-full" />
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Skeleton className="h-80 rounded-card" />
        <div className="grid grid-cols-2 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-card" />
          ))}
        </div>
      </div>
      <Skeleton className="h-72 rounded-card" />
    </div>
  );
}

const REPEAT_TEXT = { none: 'Один раз', monthly: 'Каждый месяц', yearly: 'Каждый год' } as const;

function DeadlineTiles({ monitor }: { monitor: Extract<MonitorDto, { type: 'deadline' }> }) {
  const { config } = monitor;
  return (
    <>
      <StatTile
        label="Дата"
        value={monitor.dueAt ? formatDate(monitor.dueAt) : '—'}
        hint={config.source === 'domain' ? 'из реестра доменов' : REPEAT_TEXT[config.repeat]}
        fill="bg-peach"
      />
      <StatTile
        label="Предупредит"
        value={`за ${config.warnDays} дн.`}
        hint="жёлтый статус и сообщение"
      />
      <StatTile
        label="Тревога"
        value={`за ${config.alertDays} дн.`}
        hint="красный статус и сообщение"
      />
      <StatTile
        label="Проверяется"
        value={`раз в ${formatInterval(monitor.intervalSeconds)}`}
        hint={
          monitor.lastCheckedAt
            ? `последний раз ${formatTime(monitor.lastCheckedAt).slice(0, 5)}`
            : undefined
        }
        fill="bg-mint"
      />
    </>
  );
}

function RegionsCard({ monitorId }: { monitorId: string }) {
  const now = useNow();
  const { data: regions } = useQuery(regionsQuery(monitorId));
  if (!regions || regions.length === 0) return null;

  return (
    <Card className="pb-2">
      <CardHeader
        title="Из других регионов"
        description="Если отсюда работает, а из региона нет — похоже на блокировку"
      />
      <ul className="mt-3 grid gap-2 px-3 pb-3 sm:grid-cols-2">
        {regions.map((region) => (
          <li
            key={region.probeId}
            className={cn(
              'flex items-center gap-3 rounded-3xl px-4 py-3',
              region.confirmedDown ? 'bg-tomato text-on-color' : 'bg-surface-muted',
            )}
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/55 text-xs font-bold uppercase">
              {region.region}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {region.probeName} ·{' '}
                {region.confirmedDown
                  ? 'недоступен'
                  : STATUS_META[region.status].label.toLowerCase()}
              </p>
              <p
                className={cn(
                  'truncate text-xs',
                  region.confirmedDown ? 'opacity-80' : 'text-fg-muted',
                )}
              >
                {region.message ?? formatMs(region.responseMs)} · {timeAgo(region.checkedAt, now)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
