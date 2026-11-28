import { z } from 'zod';

/**
 * Version of every contract in this package. Bump it (and add a migration)
 * whenever a breaking change is made to a schema. See docs/API_CONTRACTS.md.
 */
export const SCHEMA_VERSION = 1 as const;
export const SchemaVersionSchema = z.literal(SCHEMA_VERSION);

/** Stable identifiers: lowercase letters, digits and dashes. */
export const IdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z0-9][a-z0-9-]*$/, 'ids are lowercase kebab-case');

export const IsoDateSchema = z.string().min(1);

export const Vec3Schema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
});
export type Vec3 = z.infer<typeof Vec3Schema>;

export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'colors are #rrggbb');

export interface ContractError {
  code: 'CONFIRMATION_REQUIRED' | 'INVALID' | 'NOT_FOUND' | 'AMBIGUOUS' | 'CONFLICT' | 'UNSUPPORTED' | 'CANCELLED' | 'INTERNAL';
  message: string;
  /** Names the agent can offer the user when a lookup is ambiguous. */
  candidates?: string[];
}

/** Turns free text ("My Physics Palace!") into a stable id fragment ("my-physics-palace"). */
export function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'item'
  );
}

let counter = 0;
/**
 * Short unique id. Does not depend on crypto.randomUUID, which is missing in
 * insecure contexts (e.g. a phone opening http://192.168.x.x).
 */
export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  const random = Math.random().toString(36).slice(2, 8);
  return `${slugify(prefix)}-${Date.now().toString(36)}-${counter.toString(36)}${random}`;
}

/** Formats a Zod error into one short line suitable for an agent tool result. */
export function formatZodError(error: z.ZodError): string {
  return error.issues
    .slice(0, 4)
    .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('; ');
}
