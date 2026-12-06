import { SILENCE_PRESETS_MINUTES } from '@vigil/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Dialog } from '../../components/ui/dialog';
import { Field, Input } from '../../components/ui/field';
import { Segmented } from '../../components/ui/segmented';
import { formatDateTime } from '../../lib/time';
import { useCreateSilence } from './silences.api';

const LABELS: Record<(typeof SILENCE_PRESETS_MINUTES)[number], string> = {
  60: '1 час',
  240: '4 часа',
  1440: 'Сутки',
};

interface SilenceDialogProps {
  open: boolean;
  onClose: () => void;
  /** Leave out for all monitors */
  monitor?: { id: string; name: string };
}

export function SilenceDialog({ open, onClose, monitor }: SilenceDialogProps) {
  const [minutes, setMinutes] = useState<number>(60);
  const [reason, setReason] = useState('');
  const create = useCreateSilence();

  const submit = () =>
    create.mutate(
      { monitorId: monitor?.id ?? null, minutes, reason: reason.trim() || undefined },
      {
        onSuccess: (silence) => {
          toast.success(`Тишина до ${formatDateTime(silence.endsAt)}`);
          setReason('');
          onClose();
        },
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={monitor ? `Тишина для «${monitor.name}»` : 'Не присылать уведомления'}
      description="Проверки и история продолжатся, просто уведомления не придут. Удобно на время работ и переездов."
    >
      <div className="space-y-5 px-6 pb-6">
        <Segmented
          label="Длительность"
          value={minutes}
          onChange={setMinutes}
          options={SILENCE_PRESETS_MINUTES.map((value) => ({ value, label: LABELS[value] }))}
        />
        <Field label="Причина" hint="Необязательно, например «переезд панели»">
          {(props) => (
            <Input
              {...props}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" onClick={submit} loading={create.isPending}>
            Включить тишину
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
