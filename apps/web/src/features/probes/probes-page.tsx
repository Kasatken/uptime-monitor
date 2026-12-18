import { useQuery } from '@tanstack/react-query';
import type { CreatedProbeDto, ProbeDto } from '@vigil/shared';
import { Check, Copy, RadioTower, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Card, CardHeader, Skeleton } from '../../components/ui/card';
import { Dialog } from '../../components/ui/dialog';
import { Field, Input } from '../../components/ui/field';
import { LoadError } from '../../components/ui/load-error';
import { ApiError } from '../../lib/api-client';
import { cn } from '../../lib/cn';
import { timeAgo, useNow } from '../../lib/time';
import { probesQuery, useCreateProbe, useDeleteProbe } from './probes.api';

const ONLINE_WINDOW_MS = 3 * 60_000;

export function ProbesPage() {
  const now = useNow();
  const query = useQuery(probesQuery);
  const probes = query.data;
  const [deleting, setDeleting] = useState<ProbeDto | null>(null);
  const [created, setCreated] = useState<CreatedProbeDto | null>(null);

  return (
    <div className="space-y-8">
      <div>
        <p className="font-medium text-fg-muted">Проверки из других стран</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight sm:text-5xl">
          Регионы
        </h1>
        <p className="mt-3 max-w-2xl text-fg-muted">
          Точка проверки — маленькая программа на сервере в другой стране, например в России. Она
          проверяет ваши сайты, порты и DNS оттуда. Если отовсюду всё работает, а из одной страны
          нет — это похоже на блокировку, и придёт отдельное уведомление.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <NewProbeCard onCreated={setCreated} />
        {created ? (
          <InstallCard probe={created} onDone={() => setCreated(null)} />
        ) : (
          <Card className="pb-2">
            <CardHeader title="Точки проверки" />
            {query.isPending ? (
              <div className="space-y-2 p-5">
                <Skeleton className="h-14" />
              </div>
            ) : !probes ? (
              <LoadError title="Не удалось загрузить точки" query={query} />
            ) : probes.length === 0 ? (
              <p className="px-6 py-10 text-center text-fg-muted">
                Пока ни одной. Добавьте первую слева.
              </p>
            ) : (
              <ul className="mt-3 space-y-1 px-3 pb-3">
                {probes.map((probe) => {
                  const online =
                    probe.lastSeenAt &&
                    now - new Date(probe.lastSeenAt).getTime() < ONLINE_WINDOW_MS;
                  return (
                    <li
                      key={probe.id}
                      className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-surface-muted"
                    >
                      <span
                        className={cn(
                          'size-2.5 shrink-0 rounded-full',
                          online ? 'bg-up' : 'bg-paused',
                        )}
                        aria-hidden
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">
                          {probe.name}
                          <span className="ml-2 rounded-full bg-surface-muted px-2 py-0.5 text-xs font-semibold uppercase">
                            {probe.region}
                          </span>
                        </p>
                        <p className="text-xs text-fg-muted">
                          {probe.lastSeenAt
                            ? `На связи ${timeAgo(probe.lastSeenAt, now)}`
                            : 'Ещё не подключалась'}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        aria-label={`Удалить «${probe.name}»`}
                        onClick={() => setDeleting(probe)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
      <DeleteProbeDialog probe={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

function DeleteProbeDialog({ probe, onClose }: { probe: ProbeDto | null; onClose: () => void }) {
  const remove = useDeleteProbe();
  // keeps the name on screen while the dialog fades out
  const [shown, setShown] = useState(probe);
  if (probe && probe !== shown) setShown(probe);

  const confirm = () => {
    if (!shown) return;
    remove.mutate(shown.id, {
      onSuccess: () => {
        toast.success(`«${shown.name}» удалена`);
        onClose();
      },
      onError: (error) => toast.error(error.message),
    });
  };

  return (
    <Dialog
      open={probe !== null}
      onClose={onClose}
      title={`Удалить «${shown?.name}»?`}
      description="Проверки из этого региона прекратятся, а токен перестанет работать. Вернуть его нельзя: понадобится новая точка и перенастройка агента на сервере."
    >
      <div className="flex justify-end gap-2 px-6 pt-2 pb-6">
        <Button onClick={onClose}>Отмена</Button>
        <Button variant="danger" loading={remove.isPending} onClick={confirm}>
          Удалить
        </Button>
      </div>
    </Dialog>
  );
}

function NewProbeCard({ onCreated }: { onCreated: (probe: CreatedProbeDto) => void }) {
  const create = useCreateProbe();
  const [name, setName] = useState('');
  const [region, setRegion] = useState('ru');

  const fieldError = (path: string) =>
    create.error instanceof ApiError
      ? create.error.issues.find((issue) => issue.path === path)?.message
      : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ name, region }, { onSuccess: (probe) => onCreated(probe) });
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-card bg-sky p-6 text-on-color">
      <span className="grid size-12 place-items-center rounded-full bg-white/55">
        <RadioTower className="size-6" aria-hidden />
      </span>
      <h2 className="text-xl font-bold">Новая точка</h2>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field label="Название" error={fieldError('name')}>
          {(props) => (
            <Input
              {...props}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Москва"
              className="bg-white/70"
            />
          )}
        </Field>
        <Field label="Страна" error={fieldError('region')}>
          {(props) => (
            <Input
              {...props}
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              maxLength={2}
              className="bg-white/70 uppercase"
            />
          )}
        </Field>
      </div>
      <Button type="submit" variant="night" loading={create.isPending}>
        Создать и получить команду
      </Button>
    </form>
  );
}

function InstallCard({ probe, onDone }: { probe: CreatedProbeDto; onDone: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const origin = window.location.origin;
  const steps = [
    {
      id: 'download',
      label: 'Скачать агент (нужен Node.js 24)',
      code: `curl -fsSo vigil-probe.mjs ${origin}/api/probe/agent.mjs`,
    },
    {
      id: 'run',
      label: 'Запустить',
      code: `VIGIL_URL=${origin} PROBE_TOKEN=${probe.token} node vigil-probe.mjs`,
    },
  ];

  const copy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  };

  return (
    <Card className="space-y-5 p-6">
      <div>
        <h2 className="text-lg font-bold">«{probe.name}» создана</h2>
        <p className="mt-1 text-sm text-fg-muted">
          Выполните на сервере в этой стране. <b className="text-fg">Токен показывается один раз</b>{' '}
          — сохраните команду. Сервер должен видеть Vigil по адресу {origin} (например, через
          Tailscale).
        </p>
      </div>
      {steps.map((step) => (
        <div key={step.id} className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">{step.label}</span>
            <Button size="sm" variant="ghost" onClick={() => copy(step.id, step.code)}>
              {copied === step.id ? <Check className="text-up" /> : <Copy />}
              {copied === step.id ? 'Скопировано' : 'Копировать'}
            </Button>
          </div>
          <pre className="overflow-x-auto rounded-2xl bg-night p-3 font-mono text-xs leading-relaxed text-lime">
            {step.code}
          </pre>
        </div>
      ))}
      <p className="text-sm text-fg-muted">
        Для постоянной работы оформите запуск как сервис systemd — пример в docs/SETUP.ru.md.
      </p>
      <Button variant="primary" onClick={onDone}>
        Готово
      </Button>
    </Card>
  );
}
