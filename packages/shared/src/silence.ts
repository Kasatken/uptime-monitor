import { z } from 'zod';

/** "Do not disturb": incidents are still recorded, only notifications are held back. */
export interface SilenceDto {
  id: string;
  /** null = all monitors */
  monitorId: string | null;
  monitorName: string | null;
  endsAt: string;
  reason: string | null;
  createdAt: string;
}

export const SILENCE_PRESETS_MINUTES = [60, 240, 1440] as const;

export const createSilenceSchema = z.object({
  monitorId: z.uuid().nullable().default(null),
  minutes: z
    .number()
    .int()
    .min(5, 'Минимум 5 минут')
    .max(60 * 24 * 14, 'Максимум 14 дней'),
  reason: z.string().trim().max(200).optional(),
});
export type CreateSilenceInput = z.output<typeof createSilenceSchema>;
