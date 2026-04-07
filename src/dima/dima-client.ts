/**
 * HTTP client for the Dima external API.
 *
 * Encapsulates all outbound HTTP calls to the Dima service.
 * Each method validates the response with the corresponding Zod schema
 * so callers always receive typed, validated data.
 */

import { generateDimaHeaders } from "./dima-sign";
import type {
	DimaDetailRequest,
	DimaDetailResponse,
	DimaImportTaskRequest,
	DimaImportTaskResponse,
	DimaQueryRequest,
	DimaQueryResponse,
	DimaSyncUpdateRequest,
	DimaSyncUpdateResponse,
} from "./dima-types";
import {
	dimaDetailResponseSchema,
	dimaImportTaskResponseSchema,
	dimaQueryResponseSchema,
	dimaSyncUpdateResponseSchema,
} from "./dima-types";

/** Base URL for the Dima OpenAPI gateway. */
const DIMA_API_BASE_URL = "https://devapi.alipay.com/arkcooprod/openapi";

export interface DimaClientConfig {
	/** Base URL of the Dima service. Defaults to the production gateway. */
	baseUrl?: string;
	/** Staff ID of the requesting user (required for API authentication). */
	staffId: string;
	/** Optional auth token sent as `Authorization: Bearer <token>`. */
	token?: string;
	/** Optional request timeout in milliseconds. Defaults to 30 000. */
	timeoutMs?: number;
}

export class DimaClient {
	private readonly baseUrl: string;
	private readonly staffId: string;
	private readonly token: string | undefined;
	private readonly timeoutMs: number;

	constructor(config: DimaClientConfig) {
		this.baseUrl = (config.baseUrl ?? DIMA_API_BASE_URL).replace(/\/+$/u, "");
		this.staffId = config.staffId;
		this.token = config.token;
		this.timeoutMs = config.timeoutMs ?? 30_000;
	}

	// -----------------------------------------------------------------------
	// Query user's Dima work items (calls /workItem/searchForAi)
	// -----------------------------------------------------------------------

	async queryUserDima(request?: DimaQueryRequest): Promise<DimaQueryResponse> {
		const params = new URLSearchParams();
		params.set("staffId", this.staffId);
		if (request?.keyword) {
			params.set("keyword", request.keyword);
		}

		const url = `${this.baseUrl}/workItem/searchForAi?${params.toString()}`;

		const json = await this.signedFetch<{
			success?: boolean;
			code?: string;
			message?: string;
			data?: {
				list?: Array<{
					workitemId?: string;
					subject?: string;
					content?: string;
					status?: { label?: string };
					priority?: { label?: string };
				}>;
				total?: number;
			};
		}>(url);

		if (!json.success) {
			throw new Error(`${json.message ?? "Unknown API error"} (code: ${json.code ?? "unknown"})`);
		}

		const rawList = json.data?.list ?? [];
		const tasks = rawList.slice(0, 10).map((item) => ({
			workItemId: String(item.workitemId ?? ""),
			subject: String(item.subject ?? ""),
			content: String(item.content ?? ""),
			status: item.status?.label,
			priority: item.priority?.label,
		}));

		return dimaQueryResponseSchema.parse({
			ok: true,
			tasks,
			total: json.data?.total ?? tasks.length,
		});
	}

	// -----------------------------------------------------------------------
	// Get single task detail (calls /workItem/basic/query)
	// -----------------------------------------------------------------------

	async getDimaDetailById(request: DimaDetailRequest): Promise<DimaDetailResponse> {
		const url = `${this.baseUrl}/workItem/basic/query?workItemId=${encodeURIComponent(request.dimaId)}`;

		const json = await this.signedFetch<{
			success?: boolean;
			code?: string;
			message?: string;
			data?: Record<string, unknown>;
		}>(url);

		if (!json.success) {
			throw new Error(`${json.message ?? "Unknown API error"} (code: ${json.code ?? "unknown"})`);
		}

		const data = json.data;
		if (!data) {
			return dimaDetailResponseSchema.parse({ ok: true, task: null });
		}

		// Map the Dima OpenAPI response shape to our internal DimaWorkItem shape
		const task = {
			workItemId: String(data.workItemId ?? ""),
			subject: String(data.subject ?? ""),
			content: (data.workItemDocument as { content?: string } | undefined)?.content ?? String(data.summary ?? ""),
			status: (data.workItemStatus as { statusName?: string } | undefined)?.statusName,
			priority: (data.priority as { fieldDisplayName?: string } | undefined)?.fieldDisplayName,
		};

		return dimaDetailResponseSchema.parse({ ok: true, task });
	}

	// -----------------------------------------------------------------------
	// Sync task
	// -----------------------------------------------------------------------

	async syncTask(request: DimaSyncUpdateRequest): Promise<DimaSyncUpdateResponse> {
		const url = `${this.baseUrl}/api/tasks/${encodeURIComponent(request.dimaId)}/sync`;
		const raw = await this.fetch(url, {
			method: "POST",
			body: JSON.stringify(request),
		});
		return dimaSyncUpdateResponseSchema.parse(raw);
	}

	// -----------------------------------------------------------------------
	// Import task
	// -----------------------------------------------------------------------

	async importTask(request: DimaImportTaskRequest): Promise<DimaImportTaskResponse> {
		const url = `${this.baseUrl}/api/tasks/${encodeURIComponent(request.dimaId)}/import`;
		const raw = await this.fetch(url, { method: "POST" });
		return dimaImportTaskResponseSchema.parse(raw);
	}

	// -----------------------------------------------------------------------
	// Internal helpers
	// -----------------------------------------------------------------------

	/**
	 * Perform a GET request with Dima-signed authentication headers.
	 * Shared by `queryUserDima` and `getDimaDetailById`.
	 */
	private async signedFetch<T>(url: string): Promise<T> {
		const dimaHeaders = await generateDimaHeaders(this.staffId);

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

		try {
			const response = await globalThis.fetch(url, {
				method: "GET",
				headers: {
					Accept: "application/json",
					...dimaHeaders,
				},
				signal: controller.signal,
			});

			if (!response.ok) {
				const text = await response.text().catch(() => "");
				throw new Error(`Dima API error ${response.status}: ${text || response.statusText}`);
			}

			return (await response.json()) as T;
		} finally {
			clearTimeout(timeout);
		}
	}

	/**
	 * Perform an HTTP request with optional Bearer token auth.
	 * Used by non-OpenAPI endpoints (sync, import).
	 */
	private async fetch(url: string, init: RequestInit): Promise<unknown> {
		const headers: Record<string, string> = {
			"Content-Type": "application/json",
			Accept: "application/json",
		};
		if (this.token) {
			headers.Authorization = `Bearer ${this.token}`;
		}

		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

		try {
			const response = await globalThis.fetch(url, {
				...init,
				headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
				signal: controller.signal,
			});

			if (!response.ok) {
				const text = await response.text().catch(() => "");
				throw new Error(`Dima API error ${response.status}: ${text || response.statusText}`);
			}

			return (await response.json()) as unknown;
		} finally {
			clearTimeout(timeout);
		}
	}
}
