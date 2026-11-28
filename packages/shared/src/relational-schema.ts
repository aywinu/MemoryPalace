import { z } from 'zod';
import { HexColorSchema, IdSchema, Vec3Schema } from './types';
import { PlacementSchema, TargetIdSchema } from './creative-schema';

export const EndpointSchema = z.union([z.object({ targetId: TargetIdSchema }).strict(), z.object({ position: Vec3Schema }).strict()]);
export type Endpoint = z.infer<typeof EndpointSchema>;
export const LinkStyleSchema = z.enum(['cable', 'line', 'dashed', 'arrow', 'double-arrow', 'beam']);
export const LinkSchema = z.object({
  id: IdSchema, from: EndpointSchema, to: EndpointSchema, style: LinkStyleSchema,
  color: HexColorSchema.optional(), label: z.string().max(80).optional(),
  thickness: z.number().min(0.005).max(0.2).optional(), curved: z.number().min(-8).max(8).optional(),
  sag: z.number().min(0).max(8).optional(), animate: z.enum(['grow', 'pulse', 'flow']).optional(), groupId: IdSchema.optional(),
});
export type SceneLink = z.infer<typeof LinkSchema>;
export const PacketSchema = z.object({
  packetId: IdSchema.optional(), path: z.array(TargetIdSchema).min(2).max(60),
  count: z.number().int().min(1).max(20).default(5), intervalMs: z.number().int().min(50).max(10000).default(600),
  speed: z.number().positive().max(20).default(2), reliable: z.boolean().default(false),
  dropRate: z.number().min(0).max(1).default(0), color: HexColorSchema.optional(), label: z.string().max(60).optional(),
  seed: z.number().int().min(0).max(2147483647).default(17),
});
export type PacketRequest = z.infer<typeof PacketSchema>;
export const DiagramNodeSchema = z.object({ id: IdSchema, label: z.string().max(80).optional(), modelKey: z.string().max(120).optional(), assetId: z.string().max(80).optional(), shape: z.enum(['box','sphere','cylinder','monitor','server','router','switch','cloud','person','database']).optional(), color: HexColorSchema.optional() });
export const DiagramSchema = z.object({
  diagramId: IdSchema, nodes: z.array(DiagramNodeSchema).min(1).max(30),
  edges: z.array(z.object({ from: IdSchema, to: IdSchema, label: z.string().max(80).optional(), directed: z.boolean().optional(), style: LinkStyleSchema.optional() })).max(60),
  layout: z.enum(['star','ring','tree','grid','line','layered','force']), center: Vec3Schema.optional(), placement: PlacementSchema.optional(),
  spacing: z.number().min(1.2).max(10).default(1.6), levelGap: z.number().min(1.2).max(10).default(1.6),
});
export type Diagram = z.infer<typeof DiagramSchema>;
export const RelationalCommandParameterSchemas = {
  ARROW: z.object({ arrowId: IdSchema, ...LinkSchema.omit({id:true,style:true,groupId:true,sag:true}).shape }),
  CONNECT: z.object({ linkId: IdSchema, ...LinkSchema.omit({id:true,groupId:true,curved:true,animate:true,thickness:true}).shape }),
  BUILD_DIAGRAM: DiagramSchema,
  SEND_PACKET: PacketSchema,
} as const;
