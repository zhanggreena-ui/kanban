/**
 * Dima tRPC API implementation.
 *
 * Creates the `dimaApi` context object consumed by the tRPC router.
 * Each method delegates to `DimaClient` for the actual HTTP call.
 */
import { DimaClient, type DimaClientConfig } from "../dima/dima-client";
import type {
	DimaDetailRequest,
	DimaDetailResponse,
	DimaImportTaskRequest,
	DimaImportTaskResponse,
	DimaQueryRequest,
	DimaQueryResponse,
	DimaSyncUpdateRequest,
	DimaSyncUpdateResponse,
} from "../dima/dima-types";

export interface DimaApiContext {
	queryUserDima: (input: DimaQueryRequest) => Promise<DimaQueryResponse>;
	getDimaDetailById: (input: DimaDetailRequest) => Promise<DimaDetailResponse>;
	syncTask: (input: DimaSyncUpdateRequest) => Promise<DimaSyncUpdateResponse>;
	importTask: (input: DimaImportTaskRequest) => Promise<DimaImportTaskResponse>;
}

export function createDimaApi(config: DimaClientConfig): DimaApiContext {
	const client = new DimaClient(config);

	return {
		queryUserDima: (input) => client.queryUserDima(input),
		getDimaDetailById: (input) => client.getDimaDetailById(input),
		syncTask: (input) => client.syncTask(input),
		importTask: (input) => client.importTask(input),
	};
}
