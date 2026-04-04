/**
 * Dima external API types and Zod schemas.
 *
 * Defines the request/response shapes for communicating with the Dima service.
 * All schemas follow the same conventions as `api-contract.ts`:
 * - Zod schemas for runtime validation
 * - Inferred TypeScript types for compile-time safety
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Dima work item (the external representation coming from the Dima service)
// ---------------------------------------------------------------------------

export const dimaWorkItemSchema = z.object({
	workItemId: z.string(),
	subject: z.string(),
	content: z.string().optional(),
	status: z.string().optional(),
	priority: z.string().optional(),
	assignee: z.string().optional(),
	labels: z.array(z.string()).optional(),
	createdAt: z.string().optional(),
	updatedAt: z.string().optional(),
});
export type DimaWorkItem = z.infer<typeof dimaWorkItemSchema>;

// ---------------------------------------------------------------------------
// Query tasks
// ---------------------------------------------------------------------------

export const dimaQueryRequestSchema = z.object({
	/** Optional filter by status. */
	status: z.string().optional(),
	/** Optional search query. */
	query: z.string().optional(),
	/** Optional keyword for Dima search API. */
	keyword: z.string().optional(),
	/** Page number (1-based). */
	page: z.number().int().positive().optional(),
	/** Items per page. */
	pageSize: z.number().int().positive().optional(),
});
export type DimaQueryRequest = z.infer<typeof dimaQueryRequestSchema>;

export const dimaQueryResponseSchema = z.object({
	ok: z.boolean(),
	tasks: z.array(dimaWorkItemSchema),
	total: z.number().int().nonnegative(),
	message: z.string().optional(),
});
export type DimaQueryResponse = z.infer<typeof dimaQueryResponseSchema>;

// ---------------------------------------------------------------------------
// Get dima detail
// ---------------------------------------------------------------------------

export const dimaDetailRequestSchema = z.object({
	dimaId: z.string(),
});
export type DimaDetailRequest = z.infer<typeof dimaDetailRequestSchema>;

export const dimaDetailResponseSchema = z.object({
	ok: z.boolean(),
	task: dimaWorkItemSchema.nullable(),
	message: z.string().optional(),
});
export type DimaDetailResponse = z.infer<typeof dimaDetailResponseSchema>;

// ---------------------------------------------------------------------------
// Sync task (push local task state to Dima)
// ---------------------------------------------------------------------------

export const dimaSyncUpdateRequestSchema = z.object({
	dimaId: z.string(),
	localTaskId: z.string(),
	status: z.string().optional(),
	prompt: z.string().optional(),
});
export type DimaSyncUpdateRequest = z.infer<typeof dimaSyncUpdateRequestSchema>;

export const dimaSyncUpdateResponseSchema = z.object({
	ok: z.boolean(),
	message: z.string().optional(),
});
export type DimaSyncUpdateResponse = z.infer<typeof dimaSyncUpdateResponseSchema>;

// ---------------------------------------------------------------------------
// Import task (pull a Dima task into the local board)
// ---------------------------------------------------------------------------

export const dimaImportTaskRequestSchema = z.object({
	dimaId: z.string(),
});
export type DimaImportTaskRequest = z.infer<typeof dimaImportTaskRequestSchema>;

export const dimaImportTaskResponseSchema = z.object({
	ok: z.boolean(),
	task: dimaWorkItemSchema.nullable(),
	message: z.string().optional(),
});
export type DimaImportTaskResponse = z.infer<typeof dimaImportTaskResponseSchema>;
