import { z } from 'zod';
import { IdSchema } from './types';
import { BehaviorSchema } from './creative-schema';
export const PalaceAppearanceSchema = z.object({
  islandStyle: z.enum(['meadow','forest','desert','snow','volcanic','tropical','crystal','autumn']).optional(),
  team: z.enum(['blue','red','green','yellow']).optional(),
  landmark: z.enum(['castle','church','tower','market','windmill','library','observatory','temple']).optional(),
  size: z.enum(['small','medium','large']).optional(),
});
export type PalaceAppearance = z.infer<typeof PalaceAppearanceSchema>;
export const DecorationItemSchema = z.object({
  modelKey: z.string().min(1).max(120).regex(/^[a-z0-9][a-z0-9-]*$/).optional(), assetId: z.string().min(1).max(80).optional(),
  count: z.number().int().min(1).max(40).default(1), placement: z.enum(['around','front','behind','edge','random']).default('around'), behavior: BehaviorSchema.optional(),
}).refine(p=>Number(!!p.modelKey)+Number(!!p.assetId)===1,'Choose modelKey or assetId');
export const PalaceDecorationSchema = DecorationItemSchema.safeExtend({ id: IdSchema });
export const TimeOfDaySchema = z.enum(['dawn','day','golden','dusk','night']);
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;
export const CameraParametersSchema = z.object({ action: z.enum(['orbit-left','orbit-right','zoom-in','zoom-out','top-down','close-up','wide','reset','look-at','tour']), target: z.string().min(1).max(161).optional(), durationMs: z.number().int().min(100).max(30000).optional() });
