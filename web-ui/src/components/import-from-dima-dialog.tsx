import * as RadixCheckbox from "@radix-ui/react-checkbox";
import type { DimaWorkItem } from "@runtime-contract";
import { AlertCircle, Check, Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { getRuntimeTrpcClient } from "@/runtime/trpc-client";

// ---------------------------------------------------------------------------
// Priority badge
// ---------------------------------------------------------------------------

const PRIORITY_COLOR_MAP: Record<string, string> = {
	P0: "bg-status-red/15 text-status-red",
	P1: "bg-status-orange/15 text-status-orange",
	P2: "bg-status-blue/15 text-status-blue",
	P3: "bg-status-green/15 text-status-green",
};

function PriorityBadge({ priority }: { priority: string }): React.ReactElement {
	const colorClass = PRIORITY_COLOR_MAP[priority] ?? "bg-surface-3 text-text-secondary";
	return (
		<span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium", colorClass)}>
			{priority}
		</span>
	);
}

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------

function StatusBadge({ status }: { status: string }): React.ReactElement {
	return (
		<span className="inline-flex items-center rounded bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-text-secondary">
			{status}
		</span>
	);
}

// ---------------------------------------------------------------------------
// Work item row
// ---------------------------------------------------------------------------

function DimaWorkItemRow({
	item,
	selected,
	onToggle,
}: {
	item: DimaWorkItem;
	selected: boolean;
	onToggle: (workItemId: string) => void;
}): React.ReactElement {
	const handleClick = useCallback(() => {
		onToggle(item.workItemId);
	}, [item.workItemId, onToggle]);

	return (
		<button
			type="button"
			className={cn(
				"flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer",
				selected
					? "border-accent/50 bg-accent/5"
					: "border-border bg-surface-2 hover:border-border-bright hover:bg-surface-3",
			)}
			onClick={handleClick}
		>
			<RadixCheckbox.Root
				checked={selected}
				className="mt-0.5 flex h-3.5 w-3.5 shrink-0 cursor-pointer items-center justify-center rounded-sm border border-border-bright bg-surface-3 data-[state=checked]:bg-accent data-[state=checked]:border-accent"
				tabIndex={-1}
			>
				<RadixCheckbox.Indicator>
					<Check size={10} className="text-white" />
				</RadixCheckbox.Indicator>
			</RadixCheckbox.Root>
			<div className="flex min-w-0 flex-1 flex-col gap-1">
				<span className="text-[13px] leading-snug text-text-primary line-clamp-2">{item.subject}</span>
				<div className="flex items-center gap-1.5">
					{item.priority ? <PriorityBadge priority={item.priority} /> : null}
					{item.status ? <StatusBadge status={item.status} /> : null}
				</div>
			</div>
		</button>
	);
}

// ---------------------------------------------------------------------------
// Main dialog
// ---------------------------------------------------------------------------

export function ImportFromDimaDialog({
	open,
	onOpenChange,
	workspaceId,
	onImport,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	workspaceId: string | null;
	onImport: (items: DimaWorkItem[]) => void;
}): React.ReactElement {
	const [items, setItems] = useState<DimaWorkItem[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

	// Fetch dima items when dialog opens
	useEffect(() => {
		if (!open) {
			return;
		}
		setItems([]);
		setSelectedIds(new Set());
		setError(null);
		setIsLoading(true);

		const trpcClient = getRuntimeTrpcClient(workspaceId);
		let cancelled = false;

		trpcClient.dima.queryUserDima
			.query({})
			.then((response) => {
				if (cancelled) {
					return;
				}
				if (!response.ok) {
					setError(response.message ?? "Failed to fetch Dima items");
					setIsLoading(false);
					return;
				}
				setItems(response.tasks);
				setIsLoading(false);
			})
			.catch((fetchError: unknown) => {
				if (cancelled) {
					return;
				}
				setError(fetchError instanceof Error ? fetchError.message : "Failed to fetch Dima items");
				setIsLoading(false);
			});

		return () => {
			cancelled = true;
		};
	}, [open, workspaceId]);

	const handleToggle = useCallback((workItemId: string) => {
		setSelectedIds((prev) => {
			const next = new Set(prev);
			if (next.has(workItemId)) {
				next.delete(workItemId);
			} else {
				next.add(workItemId);
			}
			return next;
		});
	}, []);

	const selectedItems = useMemo(() => items.filter((item) => selectedIds.has(item.workItemId)), [items, selectedIds]);

	const handleImport = useCallback(() => {
		if (selectedItems.length === 0) {
			return;
		}
		onImport(selectedItems);
	}, [onImport, selectedItems]);

	const handleSelectAll = useCallback(() => {
		if (selectedIds.size === items.length) {
			setSelectedIds(new Set());
		} else {
			setSelectedIds(new Set(items.map((item) => item.workItemId)));
		}
	}, [items, selectedIds.size]);

	const isAllSelected = items.length > 0 && selectedIds.size === items.length;

	return (
		<Dialog
			open={open}
			onOpenChange={onOpenChange}
			contentClassName="max-w-xl"
			contentAriaDescribedBy="import-from-dima-description"
		>
			<DialogHeader title="Import From Dima" icon={<Download size={16} />} />
			<DialogBody className="p-0">
				<p id="import-from-dima-description" className="sr-only">
					Select Dima work items to import as backlog tasks
				</p>
				{isLoading ? (
					<div className="flex items-center justify-center py-12">
						<Spinner size={24} />
					</div>
				) : error ? (
					<div className="flex flex-col items-center justify-center gap-2 py-12 text-text-secondary">
						<AlertCircle size={24} className="text-status-red" />
						<p className="text-[13px]">{error}</p>
						<Button
							variant="ghost"
							size="sm"
							onClick={() => {
								// Re-trigger fetch by toggling open state
								onOpenChange(false);
								requestAnimationFrame(() => onOpenChange(true));
							}}
						>
							Retry
						</Button>
					</div>
				) : items.length === 0 ? (
					<div className="flex flex-col items-center justify-center gap-2 py-12 text-text-secondary">
						<Download size={24} className="text-text-tertiary" />
						<p className="text-[13px]">No pending Dima items found</p>
					</div>
				) : (
					<div className="flex flex-col">
						{/* Select all header */}
						<div className="flex items-center gap-2 border-b border-border px-4 py-2">
							<button
								type="button"
								className="flex items-center gap-2 text-[12px] text-text-secondary hover:text-text-primary cursor-pointer"
								onClick={handleSelectAll}
							>
								<RadixCheckbox.Root
									checked={isAllSelected}
									className="flex h-3.5 w-3.5 cursor-pointer items-center justify-center rounded-sm border border-border-bright bg-surface-3 data-[state=checked]:bg-accent data-[state=checked]:border-accent"
									tabIndex={-1}
								>
									<RadixCheckbox.Indicator>
										<Check size={10} className="text-white" />
									</RadixCheckbox.Indicator>
								</RadixCheckbox.Root>
								<span>Select all ({items.length})</span>
							</button>
						</div>
						{/* Item list */}
						<div className="flex flex-col gap-1.5 overflow-y-auto p-3" style={{ maxHeight: 400 }}>
							{items.map((item) => (
								<DimaWorkItemRow
									key={item.workItemId}
									item={item}
									selected={selectedIds.has(item.workItemId)}
									onToggle={handleToggle}
								/>
							))}
						</div>
					</div>
				)}
			</DialogBody>
			<DialogFooter>
				<Button variant="default" onClick={() => onOpenChange(false)}>
					Cancel
				</Button>
				<Button variant="primary" disabled={selectedItems.length === 0} onClick={handleImport}>
					{selectedItems.length > 0 ? `Import (${selectedItems.length})` : "Import"}
				</Button>
			</DialogFooter>
		</Dialog>
	);
}
