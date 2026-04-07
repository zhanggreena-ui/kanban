import type { DropResult } from "@hello-pangea/dnd";
import { createShortTaskId } from "@runtime-task-id";
import * as runtimeTaskState from "@runtime-task-state";
import { createInitialBoardData } from "@/data/board-data";
import type { RuntimeBoardCard, RuntimeBoardColumn, RuntimeBoardColumnId, RuntimeBoardData } from "@/runtime/types";
import { isAllowedCrossColumnCardMove, type ProgrammaticCardMoveInFlight } from "@/state/drag-rules";
import {
	type BoardCard,
	type BoardColumn,
	type BoardColumnId,
	type BoardCompletionState,
	type BoardData,
	type BoardDependency,
	type CardSelection,
	DEFAULT_TASK_AUTO_REVIEW_MODE,
	isTerminalBoardColumnId,
	resolveTaskAutoReviewMode,
	type TaskAutoReviewMode,
	type TaskImage,
} from "@/types";

export interface TaskDraft {
	prompt: string;
	startInPlanMode?: boolean;
	autoReviewEnabled?: boolean;
	autoReviewMode?: TaskAutoReviewMode;
	images?: TaskImage[];
	baseRef: string;
	dimaId?: string;
}

export interface TaskMoveEvent {
	taskId: string;
	fromColumnId: BoardColumnId;
	toColumnId: BoardColumnId;
}

function reorder<T>(list: T[], startIndex: number, endIndex: number): T[] {
	const result = Array.from(list);
	const [removed] = result.splice(startIndex, 1);
	if (removed !== undefined) {
		result.splice(endIndex, 0, removed);
	}
	return result;
}

function updateTaskTimestamp(task: BoardCard): BoardCard {
	return {
		...task,
		updatedAt: Date.now(),
	};
}

function withUpdatedColumns(board: BoardData, columns: BoardColumn[]): BoardData {
	return {
		...board,
		columns,
	};
}

function normalizeColumnId(id: string): BoardColumnId | null {
	if (
		id === "backlog" ||
		id === "in_progress" ||
		id === "review" ||
		id === "done" ||
		id === "cancelled" ||
		id === "trash"
	) {
		return id;
	}
	return null;
}

function resolveLocalColumnId(columnId: BoardColumnId): BoardColumnId {
	return columnId === "trash" ? "cancelled" : columnId;
}

function getColumnCompletionState(columnId: BoardColumnId): BoardCompletionState | undefined {
	return columnId === "done" || columnId === "cancelled" ? columnId : undefined;
}

function toRuntimeColumnId(columnId: BoardColumnId): RuntimeBoardColumnId {
	if (columnId === "done" || columnId === "cancelled" || columnId === "trash") {
		return "trash";
	}
	return columnId;
}

function normalizeRuntimeCard(card: RuntimeBoardCard, completionState?: BoardCompletionState): BoardCard {
	return {
		...card,
		...(completionState ? { completionState } : {}),
	};
}

function createEmptyColumns(): BoardColumn[] {
	return createInitialBoardData().columns.map((column) => ({ ...column, cards: [] as BoardCard[] }));
}

function deserializeRuntimeBoard(board: RuntimeBoardData): BoardData {
	const columns = createEmptyColumns();
	const columnById = new Map(columns.map((column) => [column.id, column]));

	for (const column of board.columns) {
		if (column.id === "trash") {
			for (const card of column.cards) {
				const completionState = card.completionState === "done" ? "done" : "cancelled";
				columnById.get(completionState)?.cards.push(normalizeRuntimeCard(card, completionState));
			}
			continue;
		}
		const localColumn = columnById.get(column.id);
		if (!localColumn) {
			continue;
		}
		localColumn.cards = column.cards.map((card) => normalizeRuntimeCard(card));
	}

	return {
		columns,
		dependencies: board.dependencies.map((dependency) => ({ ...dependency })),
	};
}

function serializeRuntimeCard(card: BoardCard, completionState?: BoardCompletionState): RuntimeBoardCard {
	return {
		id: card.id,
		prompt: card.prompt,
		startInPlanMode: card.startInPlanMode,
		autoReviewEnabled: card.autoReviewEnabled,
		autoReviewMode: card.autoReviewMode,
		images: card.images,
		baseRef: card.baseRef,
		...(completionState
			? { completionState }
			: card.completionState
				? { completionState: card.completionState }
				: {}),
		createdAt: card.createdAt,
		updatedAt: card.updatedAt,
	};
}

function serializeBoardToRuntime(board: BoardData): RuntimeBoardData {
	const runtimeColumns: RuntimeBoardColumn[] = [
		{ id: "backlog", title: "待开始", cards: [] },
		{ id: "in_progress", title: "进行中", cards: [] },
		{ id: "review", title: "待审核", cards: [] },
		{ id: "trash", title: "回收站", cards: [] },
	];
	const runtimeColumnById = new Map(runtimeColumns.map((column) => [column.id, column]));

	for (const column of board.columns) {
		const resolvedColumnId = resolveLocalColumnId(column.id);
		if (resolvedColumnId === "done" || resolvedColumnId === "cancelled") {
			const trashColumn = runtimeColumnById.get("trash");
			if (!trashColumn) {
				continue;
			}
			for (const card of column.cards) {
				trashColumn.cards.push(serializeRuntimeCard(card, resolvedColumnId));
			}
			continue;
		}

		const runtimeColumn = runtimeColumnById.get(toRuntimeColumnId(resolvedColumnId));
		if (!runtimeColumn) {
			continue;
		}
		runtimeColumn.cards = column.cards.map((card) => serializeRuntimeCard(card));
	}

	return {
		columns: runtimeColumns,
		dependencies: board.dependencies.map((dependency) => ({ ...dependency })),
	};
}

function updateBoardDependencies(board: BoardData): BoardData {
	return deserializeRuntimeBoard(runtimeTaskState.updateTaskDependencies(serializeBoardToRuntime(board)));
}

function createBrowserUuid(): string {
	if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
		return crypto.randomUUID();
	}
	return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function normalizeTaskImages(rawImages: unknown): TaskImage[] | undefined {
	if (!Array.isArray(rawImages)) {
		return undefined;
	}
	const images: TaskImage[] = [];
	for (const rawImage of rawImages) {
		if (!rawImage || typeof rawImage !== "object") {
			continue;
		}
		const image = rawImage as { id?: unknown; data?: unknown; mimeType?: unknown; name?: unknown };
		if (typeof image.id !== "string" || typeof image.data !== "string" || typeof image.mimeType !== "string") {
			continue;
		}
		images.push({
			id: image.id,
			data: image.data,
			mimeType: image.mimeType,
			...(typeof image.name === "string" ? { name: image.name } : {}),
		});
	}
	return images.length > 0 ? images : undefined;
}

function normalizeCard(rawCard: unknown): BoardCard | null {
	if (!rawCard || typeof rawCard !== "object") {
		return null;
	}

	const card = rawCard as {
		id?: unknown;
		prompt?: unknown;
		startInPlanMode?: unknown;
		autoReviewEnabled?: unknown;
		autoReviewMode?: unknown;
		images?: unknown;
		baseRef?: unknown;
		completionState?: unknown;
		createdAt?: unknown;
		updatedAt?: unknown;
	};
	const prompt = typeof card.prompt === "string" ? card.prompt.trim() : "";
	if (!prompt) {
		return null;
	}
	const baseRef = typeof card.baseRef === "string" ? card.baseRef.trim() : "";
	if (!baseRef) {
		return null;
	}

	const now = Date.now();

	return {
		id: typeof card.id === "string" && card.id ? card.id : createShortTaskId(createBrowserUuid),
		prompt,
		startInPlanMode: typeof card.startInPlanMode === "boolean" ? card.startInPlanMode : false,
		autoReviewEnabled: typeof card.autoReviewEnabled === "boolean" ? card.autoReviewEnabled : false,
		autoReviewMode: resolveTaskAutoReviewMode(
			typeof card.autoReviewMode === "string" ? (card.autoReviewMode as TaskAutoReviewMode) : undefined,
		),
		images: normalizeTaskImages(card.images),
		baseRef,
		completionState:
			card.completionState === "done" || card.completionState === "cancelled" ? card.completionState : undefined,
		createdAt: typeof card.createdAt === "number" ? card.createdAt : now,
		updatedAt: typeof card.updatedAt === "number" ? card.updatedAt : now,
	};
}

function createDependencyId(): string {
	return createBrowserUuid().replaceAll("-", "").slice(0, 8);
}

function collectTaskIds(columns: BoardColumn[]): Set<string> {
	const taskIds = new Set<string>();
	for (const column of columns) {
		for (const card of column.cards) {
			taskIds.add(card.id);
		}
	}
	return taskIds;
}

function normalizeDependency(rawDependency: unknown, taskIds: Set<string>): BoardDependency | null {
	if (!rawDependency || typeof rawDependency !== "object") {
		return null;
	}

	const dependency = rawDependency as {
		id?: unknown;
		fromTaskId?: unknown;
		toTaskId?: unknown;
		createdAt?: unknown;
	};
	const fromTaskId = typeof dependency.fromTaskId === "string" ? dependency.fromTaskId.trim() : "";
	const toTaskId = typeof dependency.toTaskId === "string" ? dependency.toTaskId.trim() : "";
	if (!fromTaskId || !toTaskId || fromTaskId === toTaskId) {
		return null;
	}
	if (!taskIds.has(fromTaskId) || !taskIds.has(toTaskId)) {
		return null;
	}

	return {
		id: typeof dependency.id === "string" && dependency.id ? dependency.id : createDependencyId(),
		fromTaskId,
		toTaskId,
		createdAt: typeof dependency.createdAt === "number" ? dependency.createdAt : Date.now(),
	};
}
function removeDependenciesByTaskIds(board: BoardData, taskIds: Set<string>): BoardData {
	if (taskIds.size === 0 || board.dependencies.length === 0) {
		return board;
	}
	const dependencies = board.dependencies.filter(
		(dependency) => !taskIds.has(dependency.fromTaskId) && !taskIds.has(dependency.toTaskId),
	);
	if (dependencies.length === board.dependencies.length) {
		return board;
	}
	return {
		...board,
		dependencies,
	};
}
export function normalizeBoardData(rawBoard: unknown): BoardData | null {
	if (!rawBoard || typeof rawBoard !== "object") {
		return null;
	}

	const candidateColumns = (rawBoard as { columns?: unknown }).columns;
	const candidateDependencies = (rawBoard as { dependencies?: unknown }).dependencies;
	if (!Array.isArray(candidateColumns)) {
		return null;
	}

	const normalizedColumns = createEmptyColumns();
	const columnById = new Map(normalizedColumns.map((column) => [column.id, column]));

	for (const rawColumn of candidateColumns) {
		if (!rawColumn || typeof rawColumn !== "object") {
			continue;
		}
		const column = rawColumn as { id?: unknown; cards?: unknown };
		if (typeof column.id !== "string") {
			continue;
		}
		const normalizedId = normalizeColumnId(column.id);
		if (!normalizedId) {
			continue;
		}
		if (!Array.isArray(column.cards)) {
			continue;
		}
		for (const rawCard of column.cards) {
			const card = normalizeCard(rawCard);
			if (!card) {
				continue;
			}
			if (normalizedId === "trash") {
				const completionState = card.completionState === "done" ? "done" : "cancelled";
				columnById.get(completionState)?.cards.push({ ...card, completionState });
				continue;
			}
			columnById.get(resolveLocalColumnId(normalizedId))?.cards.push(card);
		}
	}

	const taskIds = collectTaskIds(normalizedColumns);
	const normalizedDependencies: BoardDependency[] = [];
	if (Array.isArray(candidateDependencies)) {
		for (const rawDependency of candidateDependencies) {
			const dependency = normalizeDependency(rawDependency, taskIds);
			if (!dependency) {
				continue;
			}
			normalizedDependencies.push(dependency);
		}
	}

	return updateBoardDependencies({
		columns: normalizedColumns,
		dependencies: normalizedDependencies,
	});
}

export function addTaskToColumn(board: BoardData, columnId: BoardColumnId, draft: TaskDraft): BoardData {
	const prompt = draft.prompt.trim();
	if (!prompt) {
		return board;
	}
	return addTaskToColumnWithResult(board, columnId, draft).board;
}

export function addTaskToColumnWithResult(
	board: BoardData,
	columnId: BoardColumnId,
	draft: TaskDraft,
): { board: BoardData; task: BoardCard } {
	const prompt = draft.prompt.trim();
	if (!prompt) {
		throw new Error("Task prompt is required.");
	}
	const result = runtimeTaskState.addTaskToColumn(
		serializeBoardToRuntime(board),
		toRuntimeColumnId(columnId),
		{
			prompt,
			startInPlanMode: draft.startInPlanMode,
			autoReviewEnabled: draft.autoReviewEnabled,
			autoReviewMode: draft.autoReviewMode,
			images: draft.images,
			baseRef: draft.baseRef,
		},
		createBrowserUuid,
	);
	const normalizedTask = normalizeRuntimeCard(result.task);
	const task: BoardCard = draft.dimaId ? { ...normalizedTask, dimaId: draft.dimaId } : normalizedTask;
	const deserializedBoard = deserializeRuntimeBoard(result.board);
	const boardWithDimaId =
		task !== normalizedTask
			? {
					...deserializedBoard,
					columns: deserializedBoard.columns.map((column) => ({
						...column,
						cards: column.cards.map((card) => (card.id === task.id ? { ...card, dimaId: task.dimaId } : card)),
					})),
				}
			: deserializedBoard;
	return {
		board: boardWithDimaId,
		task,
	};
}

export interface AddTaskDependencyResult {
	board: BoardData;
	added: boolean;
	reason?: NonNullable<runtimeTaskState.RuntimeAddTaskDependencyResult["reason"]>;
	dependency?: BoardDependency;
}

export function addTaskDependency(board: BoardData, fromTaskId: string, toTaskId: string): AddTaskDependencyResult {
	const result = runtimeTaskState.addTaskDependency(serializeBoardToRuntime(board), fromTaskId, toTaskId);
	return { ...result, board: deserializeRuntimeBoard(result.board) };
}

export function canCreateTaskDependency(board: BoardData, fromTaskId: string, toTaskId: string): boolean {
	return runtimeTaskState.canAddTaskDependency(serializeBoardToRuntime(board), fromTaskId, toTaskId);
}

export function removeTaskDependency(board: BoardData, dependencyId: string): { board: BoardData; removed: boolean } {
	const result = runtimeTaskState.removeTaskDependency(serializeBoardToRuntime(board), dependencyId);
	return { ...result, board: deserializeRuntimeBoard(result.board) };
}

export function getReadyLinkedTaskIdsForTaskInTrash(board: BoardData, taskId: string): string[] {
	return runtimeTaskState.getReadyLinkedTaskIdsForTaskInTrash(serializeBoardToRuntime(board), taskId);
}

export function trashTaskAndGetReadyLinkedTaskIds(
	board: BoardData,
	taskId: string,
): { board: BoardData; moved: boolean; readyTaskIds: string[] } {
	const result = runtimeTaskState.trashTaskAndGetReadyLinkedTaskIds(serializeBoardToRuntime(board), taskId);
	const nextBoard = deserializeRuntimeBoard(result.board);
	const movedToCancelled = moveTaskToColumn(nextBoard, taskId, "cancelled", { insertAtTop: true });
	return {
		board: movedToCancelled.board,
		moved: result.moved,
		readyTaskIds: result.readyTaskIds,
	};
}

export function moveTaskToTerminalColumnAndGetReadyLinkedTaskIds(
	board: BoardData,
	taskId: string,
	targetColumnId: "done" | "cancelled",
): { board: BoardData; moved: boolean; readyTaskIds: string[] } {
	const result = runtimeTaskState.trashTaskAndGetReadyLinkedTaskIds(serializeBoardToRuntime(board), taskId);
	const nextBoard = deserializeRuntimeBoard(result.board);
	const movedToTerminal = moveTaskToColumn(nextBoard, taskId, targetColumnId, { insertAtTop: true });
	return {
		board: movedToTerminal.board,
		moved: result.moved,
		readyTaskIds: result.readyTaskIds,
	};
}

export function applyDragResult(
	board: BoardData,
	result: DropResult,
	options?: { programmaticCardMoveInFlight?: ProgrammaticCardMoveInFlight | null },
): { board: BoardData; moveEvent?: TaskMoveEvent } {
	const { source, destination, type } = result;

	if (!destination) {
		return { board };
	}

	if (source.droppableId === destination.droppableId && source.index === destination.index) {
		return { board };
	}

	if (type === "COLUMN") {
		return { board };
	}

	const normalizedSourceId = normalizeColumnId(source.droppableId);
	const normalizedDestinationId = normalizeColumnId(destination.droppableId);
	if (!normalizedSourceId || !normalizedDestinationId) {
		return { board };
	}
	const sourceColumnId = resolveLocalColumnId(normalizedSourceId);
	const destinationColumnId = resolveLocalColumnId(normalizedDestinationId);
	const sourceColumnIndex = board.columns.findIndex((column) => column.id === sourceColumnId);
	const destinationColumnIndex = board.columns.findIndex((column) => column.id === destinationColumnId);
	const sourceColumn = board.columns[sourceColumnIndex];
	const destinationColumn = board.columns[destinationColumnIndex];

	if (!sourceColumn || !destinationColumn) {
		return { board };
	}

	if (sourceColumn.id === destinationColumn.id) {
		const movedCards = reorder(sourceColumn.cards, source.index, destination.index);
		const columns = Array.from(board.columns);
		columns[sourceColumnIndex] = {
			...sourceColumn,
			cards: movedCards,
		};
		return { board: withUpdatedColumns(board, columns) };
	}

	const isAllowedCrossColumnMove = isAllowedCrossColumnCardMove(sourceColumn.id, destinationColumn.id, {
		taskId: result.draggableId,
		programmaticCardMoveInFlight: options?.programmaticCardMoveInFlight,
	});
	if (!isAllowedCrossColumnMove) {
		return { board };
	}

	const sourceCards = Array.from(sourceColumn.cards);
	const [movedCard] = sourceCards.splice(source.index, 1);
	if (!movedCard) {
		return { board };
	}

	const destinationCards = Array.from(destinationColumn.cards);
	const destinationInsertIndex = options?.programmaticCardMoveInFlight?.insertAtTop ? 0 : destination.index;
	destinationCards.splice(destinationInsertIndex, 0, {
		...updateTaskTimestamp(movedCard),
		completionState: getColumnCompletionState(destinationColumn.id),
	});

	const columns = Array.from(board.columns);
	columns[sourceColumnIndex] = {
		...sourceColumn,
		cards: sourceCards,
	};
	columns[destinationColumnIndex] = {
		...destinationColumn,
		cards: destinationCards,
	};

	return {
		board: updateBoardDependencies(withUpdatedColumns(board, columns)),
		moveEvent: {
			taskId: movedCard.id,
			fromColumnId: sourceColumn.id,
			toColumnId: destinationColumn.id,
		},
	};
}
export function moveTaskToColumn(
	board: BoardData,
	taskId: string,
	targetColumnId: BoardColumnId,
	options?: { insertAtTop?: boolean },
): { board: BoardData; moved: boolean } {
	const resolvedTargetColumnId = resolveLocalColumnId(targetColumnId);
	const sourceColumnIndex = board.columns.findIndex((column) => column.cards.some((card) => card.id === taskId));
	const targetColumnIndex = board.columns.findIndex((column) => column.id === resolvedTargetColumnId);
	if (sourceColumnIndex === -1 || targetColumnIndex === -1 || sourceColumnIndex === targetColumnIndex) {
		return { board, moved: false };
	}
	const sourceColumn = board.columns[sourceColumnIndex];
	const targetColumn = board.columns[targetColumnIndex];
	if (!sourceColumn || !targetColumn) {
		return { board, moved: false };
	}
	const sourceCards = Array.from(sourceColumn.cards);
	const taskIndex = sourceCards.findIndex((card) => card.id === taskId);
	const [movedTask] = sourceCards.splice(taskIndex, 1);
	if (!movedTask) {
		return { board, moved: false };
	}
	const targetCards = Array.from(targetColumn.cards);
	const nextTask = {
		...updateTaskTimestamp(movedTask),
		completionState: getColumnCompletionState(resolvedTargetColumnId),
	};
	if (options?.insertAtTop || isTerminalBoardColumnId(resolvedTargetColumnId)) {
		targetCards.unshift(nextTask);
	} else {
		targetCards.push(nextTask);
	}
	const columns = Array.from(board.columns);
	columns[sourceColumnIndex] = { ...sourceColumn, cards: sourceCards };
	columns[targetColumnIndex] = { ...targetColumn, cards: targetCards };
	return { board: updateBoardDependencies(withUpdatedColumns(board, columns)), moved: true };
}

export function updateTask(board: BoardData, taskId: string, draft: TaskDraft): { board: BoardData; updated: boolean } {
	const prompt = draft.prompt.trim();
	if (!prompt) {
		return { board, updated: false };
	}
	const baseRef = draft.baseRef.trim();
	if (!baseRef) {
		return { board, updated: false };
	}

	let updated = false;
	const columns = board.columns.map((column) => {
		let columnUpdated = false;
		const cards = column.cards.map((card) => {
			if (card.id !== taskId) {
				return card;
			}
			columnUpdated = true;
			updated = true;
			return {
				...card,
				prompt,
				startInPlanMode: Boolean(draft.startInPlanMode),
				autoReviewEnabled: Boolean(draft.autoReviewEnabled),
				autoReviewMode: resolveTaskAutoReviewMode(draft.autoReviewMode ?? DEFAULT_TASK_AUTO_REVIEW_MODE),
				images:
					draft.images === undefined
						? card.images
						: draft.images.length > 0
							? draft.images.map((image) => ({ ...image }))
							: undefined,
				baseRef,
				updatedAt: Date.now(),
			};
		});
		return columnUpdated ? { ...column, cards } : column;
	});

	if (!updated) {
		return { board, updated: false };
	}
	return { board: withUpdatedColumns(board, columns), updated: true };
}

export function disableTaskAutoReview(board: BoardData, taskId: string): { board: BoardData; updated: boolean } {
	const selection = findCardSelection(board, taskId);
	if (!selection) {
		return { board, updated: false };
	}

	return updateTask(board, taskId, {
		prompt: selection.card.prompt,
		startInPlanMode: selection.card.startInPlanMode,
		autoReviewEnabled: false,
		autoReviewMode: DEFAULT_TASK_AUTO_REVIEW_MODE,
		images: selection.card.images,
		baseRef: selection.card.baseRef,
	});
}

export function removeTask(board: BoardData, taskId: string): { board: BoardData; removed: boolean } {
	let removed = false;
	const columns = board.columns.map((column) => {
		const nextCards = column.cards.filter((card) => card.id !== taskId);
		if (nextCards.length !== column.cards.length) {
			removed = true;
			return { ...column, cards: nextCards };
		}
		return column;
	});
	if (!removed) {
		return { board, removed: false };
	}
	const boardWithUpdatedColumns = withUpdatedColumns(board, columns);
	return {
		board: removeDependenciesByTaskIds(boardWithUpdatedColumns, new Set([taskId])),
		removed: true,
	};
}

export function clearColumnTasks(
	board: BoardData,
	columnId: BoardColumnId,
): { board: BoardData; clearedTaskIds: string[] } {
	const resolvedColumnId = resolveLocalColumnId(columnId);
	const targetColumn = board.columns.find((column) => column.id === resolvedColumnId);
	if (!targetColumn || targetColumn.cards.length === 0) {
		return { board, clearedTaskIds: [] };
	}

	const clearedTaskIds = targetColumn.cards.map((card) => card.id);
	const columns = board.columns.map((column) => (column.id === resolvedColumnId ? { ...column, cards: [] } : column));
	const boardWithUpdatedColumns = withUpdatedColumns(board, columns);

	return {
		board: removeDependenciesByTaskIds(boardWithUpdatedColumns, new Set(clearedTaskIds)),
		clearedTaskIds,
	};
}

export function findCardSelection(board: BoardData, taskId: string): CardSelection | null {
	for (const column of board.columns) {
		const card = column.cards.find((task) => task.id === taskId);
		if (card) {
			return {
				card,
				column,
				allColumns: board.columns,
			};
		}
	}
	return null;
}

export function getTaskColumnId(board: BoardData, taskId: string): BoardColumnId | null {
	for (const column of board.columns) {
		if (column.cards.some((card) => card.id === taskId)) {
			return column.id;
		}
	}
	return null;
}
