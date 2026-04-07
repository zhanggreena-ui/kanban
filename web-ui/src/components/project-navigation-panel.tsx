import * as Collapsible from "@radix-ui/react-collapsible";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ChevronDown, ChevronUp, Ellipsis, Plus } from "lucide-react";
import { type MouseEvent as ReactMouseEvent, type ReactNode, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogBody,
	AlertDialogCancel,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	Dialog,
	DialogBody,
	DialogFooter,
	DialogHeader,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import type { RuntimeProjectSummary } from "@/runtime/types";
import { LocalStorageKey, readLocalStorageItem, writeLocalStorageItem } from "@/storage/local-storage-store";
import { isMacPlatform, modifierKeyLabel } from "@/utils/platform";
import { useUnmount, useWindowEvent } from "@/utils/react-use";

const COLLAPSED_WIDTH = 48;
const SIDEBAR_COLLAPSE_THRESHOLD = 120;
const SIDEBAR_MIN_EXPANDED_WIDTH = 200;
const SIDEBAR_MAX_EXPANDED_WIDTH = 600;
const SIDEBAR_DEFAULT_EXPANDED_WIDTH_FALLBACK = 280;
const BOARD_SURFACE_HORIZONTAL_PADDING_PX = 16;
const BOARD_SURFACE_COLUMN_GAPS_PX = 24;
const BOARD_SURFACE_HORIZONTAL_CHROME_PX = BOARD_SURFACE_HORIZONTAL_PADDING_PX + BOARD_SURFACE_COLUMN_GAPS_PX;

function clampExpandedSidebarWidth(width: number): number {
	return Math.max(SIDEBAR_MIN_EXPANDED_WIDTH, Math.min(SIDEBAR_MAX_EXPANDED_WIDTH, width));
}

function getDefaultExpandedSidebarWidth(): number {
	if (typeof window === "undefined" || !Number.isFinite(window.innerWidth)) {
		return SIDEBAR_DEFAULT_EXPANDED_WIDTH_FALLBACK;
	}
	const proportionalWidth = Math.round((window.innerWidth - BOARD_SURFACE_HORIZONTAL_CHROME_PX) / 5);
	return clampExpandedSidebarWidth(proportionalWidth);
}

function loadExpandedSidebarWidth(): number {
	const storedValue = readLocalStorageItem(LocalStorageKey.ProjectNavigationPanelWidth);
	if (!storedValue) {
		return getDefaultExpandedSidebarWidth();
	}
	const parsedWidth = Number(storedValue);
	if (!Number.isFinite(parsedWidth)) {
		return getDefaultExpandedSidebarWidth();
	}
	return clampExpandedSidebarWidth(parsedWidth);
}

function loadSidebarCollapsed(): boolean {
	return readLocalStorageItem(LocalStorageKey.ProjectNavigationPanelCollapsed) === "true";
}

interface TaskCountBadge {
	id: string;
	title: string;
	shortLabel: string;
	toneClassName: string;
	count: number;
}

export function ProjectNavigationPanel({
	projects,
	isLoadingProjects = false,
	currentProjectId,
	removingProjectId,
	activeSection,
	onActiveSectionChange,
	canShowAgentSection,
	agentSectionContent,
	onSelectProject,
	onRemoveProject,
	onAddProject,
}: {
	projects: RuntimeProjectSummary[];
	isLoadingProjects?: boolean;
	currentProjectId: string | null;
	removingProjectId: string | null;
	activeSection: "projects" | "agent";
	onActiveSectionChange: (section: "projects" | "agent") => void;
	canShowAgentSection: boolean;
	agentSectionContent?: ReactNode;
	onSelectProject: (projectId: string) => void;
	onRemoveProject: (projectId: string) => Promise<boolean>;
	onAddProject: () => void;
}): React.ReactElement {
	const sortedProjects = [...projects].sort((a, b) => a.path.localeCompare(b.path));

	const [pendingProjectRemoval, setPendingProjectRemoval] = useState<RuntimeProjectSummary | null>(null);
	const isProjectRemovalPending = pendingProjectRemoval !== null && removingProjectId === pendingProjectRemoval.id;
	const pendingProjectTaskCount = pendingProjectRemoval
		? pendingProjectRemoval.taskCounts.backlog +
			pendingProjectRemoval.taskCounts.in_progress +
			pendingProjectRemoval.taskCounts.review +
			pendingProjectRemoval.taskCounts.trash
		: 0;

	const [sidebarWidth, setSidebarWidth] = useState(loadExpandedSidebarWidth);
	const [isCollapsed, setIsCollapsed] = useState(loadSidebarCollapsed);
	const [isDragging, setIsDragging] = useState(false);
	const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
	const previousBodyStyleRef = useRef<{ userSelect: string; cursor: string } | null>(null);

	const setSidebarCollapsed = useCallback((collapsed: boolean) => {
		setIsCollapsed(collapsed);
		writeLocalStorageItem(LocalStorageKey.ProjectNavigationPanelCollapsed, String(collapsed));
	}, []);

	const setExpandedSidebarWidth = useCallback((width: number) => {
		const normalizedWidth = clampExpandedSidebarWidth(width);
		setSidebarWidth(normalizedWidth);
		writeLocalStorageItem(LocalStorageKey.ProjectNavigationPanelWidth, String(normalizedWidth));
	}, []);

	const stopDrag = useCallback(() => {
		setIsDragging(false);
		const previousStyle = previousBodyStyleRef.current;
		if (previousStyle) {
			document.body.style.userSelect = previousStyle.userSelect;
			document.body.style.cursor = previousStyle.cursor;
			previousBodyStyleRef.current = null;
		}
		dragRef.current = null;
	}, []);

	useUnmount(stopDrag);

	const handleMouseMove = useCallback(
		(event: MouseEvent) => {
			if (!isDragging) {
				return;
			}
			const dragState = dragRef.current;
			if (!dragState) {
				return;
			}
			const delta = event.clientX - dragState.startX;
			const newWidth = dragState.startWidth + delta;
			if (newWidth < SIDEBAR_COLLAPSE_THRESHOLD) {
				if (!isCollapsed) {
					setSidebarCollapsed(true);
				}
				return;
			}
			if (isCollapsed) {
				setSidebarCollapsed(false);
			}
			setExpandedSidebarWidth(newWidth);
		},
		[isCollapsed, isDragging, setExpandedSidebarWidth, setSidebarCollapsed],
	);

	const handleMouseUp = useCallback(() => {
		if (!isDragging) {
			return;
		}
		stopDrag();
	}, [isDragging, stopDrag]);

	useWindowEvent("mousemove", isDragging ? handleMouseMove : null);
	useWindowEvent("mouseup", isDragging ? handleMouseUp : null);

	const startDrag = useCallback(
		(e: ReactMouseEvent) => {
			e.preventDefault();
			if (isDragging) {
				stopDrag();
			}
			dragRef.current = { startX: e.clientX, startWidth: isCollapsed ? COLLAPSED_WIDTH : sidebarWidth };
			setIsDragging(true);
			previousBodyStyleRef.current = {
				userSelect: document.body.style.userSelect,
				cursor: document.body.style.cursor,
			};
			document.body.style.userSelect = "none";
			document.body.style.cursor = "ew-resize";
		},
		[isCollapsed, isDragging, sidebarWidth, stopDrag],
	);

	if (isCollapsed) {
		return (
			<aside
				className="relative flex shrink-0 flex-col items-center gap-1.5 overflow-hidden bg-[#0f1217] py-2"
				style={{
					width: COLLAPSED_WIDTH,
					minWidth: COLLAPSED_WIDTH,
					borderRight: "1px solid rgba(255, 255, 255, 0.06)",
				}}
			>
				<div
					role="separator"
					aria-orientation="vertical"
					aria-label="Resize sidebar"
					onMouseDown={startDrag}
					className="absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize z-10 hover:bg-accent/20"
				/>
				{sortedProjects.map((project) => {
					const isCurrent = currentProjectId === project.id;
					const letter = project.name.charAt(0).toUpperCase();
					return (
						<button
							key={project.id}
							type="button"
							title={project.name}
							onClick={() => onSelectProject(project.id)}
							className={cn(
								"w-8 h-8 rounded-md text-xs font-semibold shrink-0 border-0 cursor-pointer flex items-center justify-center",
								isCurrent
									? "bg-accent text-white"
									: "bg-surface-3 text-text-secondary hover:text-text-primary hover:bg-surface-4",
							)}
						>
							{letter}
						</button>
					);
				})}
				<button
					type="button"
					title="添加项目"
					onClick={onAddProject}
					disabled={removingProjectId !== null}
					className="w-8 h-8 rounded-md text-xs shrink-0 border-0 cursor-pointer flex items-center justify-center bg-transparent text-text-tertiary hover:text-text-secondary hover:bg-surface-2 mt-auto"
				>
					<Plus size={16} />
				</button>
			</aside>
		);
	}

	return (
		<aside
			className="relative flex shrink-0 flex-col overflow-hidden bg-[#0f1217]"
			style={{
				width: sidebarWidth,
				minWidth: SIDEBAR_MIN_EXPANDED_WIDTH,
				maxWidth: SIDEBAR_MAX_EXPANDED_WIDTH,
				borderRight: "1px solid rgba(255, 255, 255, 0.06)",
			}}
		>
			<div
				role="separator"
				aria-orientation="vertical"
				aria-label="Resize sidebar"
				onMouseDown={startDrag}
				className="absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize z-10 hover:bg-accent/20"
			/>
			<div style={{ padding: "12px 12px 8px" }}>
				<div>
					<div className="flex items-center gap-3">
						<div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-black">
							<img src="/assets/aidus-logo.png" alt="Aidus" className="h-full w-full object-cover" />
						</div>
						<div className="text-[18px] font-semibold tracking-[0.01em] text-white">Aidus</div>
					</div>
				</div>
				<div className="mt-3 rounded-xl border border-white/6 bg-white/[0.03] p-1">
					<div className="grid grid-cols-2 gap-1">
						<button
							type="button"
							onClick={() => onActiveSectionChange("projects")}
							className={cn(
								"cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium",
								activeSection === "projects"
									? "bg-white/[0.08] text-white"
									: "text-text-secondary hover:text-text-primary",
							)}
						>
							项目
						</button>
						<button
							type="button"
							onClick={() => onActiveSectionChange("agent")}
							disabled={!canShowAgentSection}
							className={cn(
								"cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium",
								activeSection === "agent"
									? "bg-white/[0.08] text-white"
									: "text-text-secondary hover:text-text-primary",
								!canShowAgentSection ? "cursor-not-allowed opacity-50" : null,
							)}
						>
							智能体
						</button>
					</div>
				</div>
				{activeSection === "agent" ? (
					<p className="text-text-tertiary text-xs" style={{ padding: "8px 4px 0" }}>
						添加任务、建立依赖、拆解工作，并管理你的看板。可以先让智能体帮你创建一组任务开始使用。
					</p>
				) : null}
			</div>

			{activeSection === "projects" ? (
				<>
					<div
						className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-1"
						style={{ padding: "4px 12px" }}
					>
						{sortedProjects.length === 0 && isLoadingProjects ? (
							<div style={{ padding: "4px 0" }}>
								{Array.from({ length: 3 }).map((_, index) => (
									<ProjectRowSkeleton key={`project-skeleton-${index}`} />
								))}
							</div>
						) : null}

						{sortedProjects.map((project) => (
							<ProjectRow
								key={project.id}
								project={project}
								isCurrent={currentProjectId === project.id}
								removingProjectId={removingProjectId}
								onSelect={onSelectProject}
								onRemove={(projectId) => {
									const found = sortedProjects.find((item) => item.id === projectId);
									if (!found) {
										return;
									}
									setPendingProjectRemoval(found);
								}}
							/>
						))}

						{!isLoadingProjects ? (
							<button
								type="button"
								className="kb-project-row flex cursor-pointer items-center gap-1.5 rounded-md text-text-secondary hover:text-text-primary"
								style={{ padding: "6px 8px" }}
								onClick={onAddProject}
								disabled={removingProjectId !== null}
							>
								<Plus size={14} className="shrink-0" />
								<span className="text-sm">添加项目</span>
							</button>
						) : null}
					</div>
					<ShortcutsCard />
				</>
			) : (
				<div className="flex flex-1 min-h-0 flex-col">
					<div className="flex min-h-0 flex-1 overflow-hidden bg-[#0f1217] px-2 pb-2 pt-1">
						{agentSectionContent ?? (
							<div className="flex w-full items-center justify-center rounded-xl border border-white/6 bg-white/[0.02] px-3 text-center text-sm text-text-secondary">
								选择一个项目后即可使用智能体。
							</div>
						)}
					</div>
				</div>
			)}
			<AlertDialog
				open={pendingProjectRemoval !== null}
				onOpenChange={(open) => {
					if (!open && !isProjectRemovalPending) {
						setPendingProjectRemoval(null);
					}
				}}
			>
				<AlertDialogHeader>
					<AlertDialogTitle>删除项目</AlertDialogTitle>
				</AlertDialogHeader>
				<AlertDialogBody>
					<AlertDialogDescription asChild>
						<div className="flex flex-col gap-3">
							<p>{pendingProjectRemoval ? pendingProjectRemoval.name : "当前项目"}</p>
							<p className="text-text-primary">
								这会删除该项目下的全部任务（{pendingProjectTaskCount} 个），移除任务工作区，并停止该项目的相关运行进程。
							</p>
							<p className="text-text-primary">此操作不可撤销。</p>
						</div>
					</AlertDialogDescription>
				</AlertDialogBody>
				<AlertDialogFooter>
					<AlertDialogCancel asChild>
						<Button
							variant="default"
							disabled={isProjectRemovalPending}
							onClick={() => {
								if (!isProjectRemovalPending) {
									setPendingProjectRemoval(null);
								}
							}}
						>
							取消
						</Button>
					</AlertDialogCancel>
					<AlertDialogAction asChild>
						<Button
							variant="danger"
							disabled={isProjectRemovalPending}
							onClick={async () => {
								if (!pendingProjectRemoval) {
									return;
								}
								const removed = await onRemoveProject(pendingProjectRemoval.id);
								if (removed) {
									setPendingProjectRemoval(null);
								}
							}}
						>
							{isProjectRemovalPending ? (
								<>
									<Spinner size={14} />
									删除中...
								</>
							) : (
								"确认删除"
							)}
						</Button>
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialog>
		</aside>
	);
}

const MOD = isMacPlatform ? "⌘" : modifierKeyLabel;
const ALT = isMacPlatform ? "⌥" : "Alt";

const ESSENTIAL_SHORTCUTS = [
	{ keys: ["C"], label: "新建任务" },
	{ keys: [MOD, "B"], label: "启动待开始任务" },
	{ keys: [MOD, "Shift", "S"], label: "打开设置" },
	{ keys: ["点击", MOD], label: "按住以创建任务依赖" },
	{ keys: [MOD, "G"], label: "切换代码视图" },
	{ keys: [MOD, "J"], label: "切换终端" },
];

const MORE_SHORTCUTS = [
	{ keys: [MOD, "Shift", "A"], label: "切换 Plan / Act" },
	{ keys: [ALT, "Shift", "Enter"], label: "启动并打开任务" },
	{ keys: [MOD, "M"], label: "展开终端" },
	{ keys: ["Esc"], label: "关闭 / 返回" },
];

function ShortcutHint({ keys, label }: { keys: string[]; label: string }): React.ReactElement {
	return (
		<div className="flex justify-between items-center py-px">
			<span className="text-text-tertiary text-xs">{label}</span>
			<span className="inline-flex items-center gap-0.5">
				{keys.map((key, i) => (
					<Kbd key={`${key}-${i}`}>{key}</Kbd>
				))}
			</span>
		</div>
	);
}

function ShortcutsCard(): React.ReactElement {
	const [expanded, setExpanded] = useState(false);

	return (
		<div style={{ padding: "8px 12px" }}>
			<div style={{ padding: "0 8px" }}>
				<div className="flex flex-col gap-0.5">
					{ESSENTIAL_SHORTCUTS.map((s) => (
						<ShortcutHint key={s.label} keys={s.keys} label={s.label} />
					))}
				</div>
				<Collapsible.Root open={expanded} onOpenChange={setExpanded}>
					<Collapsible.Content>
						<div className="flex flex-col gap-0.5">
							{MORE_SHORTCUTS.map((s) => (
								<ShortcutHint key={s.label} keys={s.keys} label={s.label} />
							))}
						</div>
					</Collapsible.Content>
					<Collapsible.Trigger asChild>
						<button
							type="button"
							className="flex items-center gap-1 mt-1.5 text-xs text-text-tertiary hover:text-text-secondary cursor-pointer bg-transparent border-none p-0"
						>
							{expanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
							{expanded ? "收起" : "查看全部快捷键"}
						</button>
					</Collapsible.Trigger>
				</Collapsible.Root>
			</div>
		</div>
	);
}

function ProjectRowSkeleton(): React.ReactElement {
	return (
		<div
			className="flex items-center gap-1.5"
			style={{
				padding: "6px 8px",
			}}
		>
			<div className="flex-1 min-w-0">
				<div
					className="kb-skeleton"
					style={{
						height: 14,
						width: "58%",
						borderRadius: 3,
						marginBottom: 6,
					}}
				/>
				<div
					className="kb-skeleton font-mono"
					style={{
						height: 10,
						width: "86%",
						borderRadius: 3,
						marginBottom: 6,
					}}
				/>
				<div className="flex gap-1">
					<div className="kb-skeleton" style={{ height: 18, width: 30, borderRadius: 999 }} />
					<div className="kb-skeleton" style={{ height: 18, width: 30, borderRadius: 999 }} />
					<div className="kb-skeleton" style={{ height: 18, width: 30, borderRadius: 999 }} />
				</div>
			</div>
		</div>
	);
}

function ProjectRow({
	project,
	isCurrent,
	removingProjectId,
	onSelect,
	onRemove,
}: {
	project: RuntimeProjectSummary;
	isCurrent: boolean;
	removingProjectId: string | null;
	onSelect: (id: string) => void;
	onRemove: (id: string) => void;
}): React.ReactElement {
	const isRemovingProject = removingProjectId === project.id;
	const hasAnyProjectRemoval = removingProjectId !== null;
	const [isMenuOpen, setIsMenuOpen] = useState(false);
	const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
	const inviteLink =
		typeof window === "undefined"
			? `https://aidus.local/invite?projectId=${project.id}`
			: `${window.location.origin}/invite?projectId=${project.id}`;
	const taskCountBadges: TaskCountBadge[] = [
		{
			id: "backlog",
			title: "待开始",
			shortLabel: "待",
			toneClassName: "bg-text-primary/15 text-text-primary",
			count: project.taskCounts.backlog,
		},
		{
			id: "in_progress",
			title: "进行中",
			shortLabel: "进",
			toneClassName: "bg-accent/20 text-accent",
			count: project.taskCounts.in_progress,
		},
		{
			id: "review",
			title: "待审核",
			shortLabel: "审",
			toneClassName: "bg-status-green/20 text-status-green",
			count: project.taskCounts.review,
		},
		{
			id: "trash",
			title: "终态",
			shortLabel: "终",
			toneClassName: "bg-white/12 text-white/75",
			count: project.taskCounts.trash,
		},
	].filter((item) => item.count > 0);

	return (
		<div
			role="button"
			tabIndex={0}
			onClick={() => onSelect(project.id)}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					onSelect(project.id);
				}
			}}
			className={cn(
				"kb-project-row cursor-pointer rounded-xl border border-transparent",
				isCurrent && "kb-project-row-selected",
			)}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 6,
				padding: "10px 10px",
				background: isCurrent ? "linear-gradient(90deg, #58c8ee 0%, #3f78f6 100%)" : undefined,
				boxShadow: isCurrent ? "0 16px 40px rgba(63, 120, 246, 0.3)" : undefined,
			}}
		>
			<div className="flex-1 min-w-0">
				<div
					className={cn(
						"font-medium whitespace-nowrap overflow-hidden text-ellipsis text-sm",
						isCurrent ? "text-white" : "text-text-primary",
					)}
				>
					{project.name}
				</div>
				{taskCountBadges.length > 0 ? (
					<div className="flex gap-1 mt-1">
						{taskCountBadges.map((badge) => (
							<span
								key={badge.id}
								className={cn(
									"inline-flex items-center gap-1 rounded-full text-[10px] px-1.5 py-px font-medium",
									isCurrent ? "bg-black/15 text-white" : badge.toneClassName,
								)}
								title={badge.title}
							>
								<span>{badge.shortLabel}</span>
								<span style={{ opacity: 0.4 }}>|</span>
								<span>{badge.count}</span>
							</span>
						))}
					</div>
				) : null}
			</div>
			<div className="kb-project-row-actions flex items-center" style={isMenuOpen ? { opacity: 1 } : undefined}>
				<DropdownMenu.Root open={isMenuOpen} onOpenChange={setIsMenuOpen}>
					<DropdownMenu.Trigger asChild>
						<Button
							variant="ghost"
							size="sm"
							icon={isRemovingProject ? <Spinner size={12} /> : <Ellipsis size={14} />}
							disabled={hasAnyProjectRemoval && !isRemovingProject}
							className={
								isCurrent ? "text-white hover:bg-white/20 hover:text-white active:bg-white/30" : undefined
							}
							onClick={(e) => {
								e.stopPropagation();
							}}
							aria-label="项目操作"
						/>
					</DropdownMenu.Trigger>
					<DropdownMenu.Portal>
						<DropdownMenu.Content
							side="bottom"
							align="end"
							sideOffset={4}
							className="z-50 min-w-[140px] rounded-xl border border-white/8 bg-[#0f1217] p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.34)]"
							onCloseAutoFocus={(event) => event.preventDefault()}
						>
							<DropdownMenu.Item
								className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-text-primary outline-none data-[highlighted]:bg-white/[0.06]"
								onSelect={() => setIsInviteDialogOpen(true)}
							>
								邀请成员
							</DropdownMenu.Item>
							<DropdownMenu.Item
								className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-status-red outline-none data-[highlighted]:bg-white/[0.06]"
								onSelect={() => onRemove(project.id)}
							>
								删除项目
							</DropdownMenu.Item>
						</DropdownMenu.Content>
					</DropdownMenu.Portal>
				</DropdownMenu.Root>
			</div>
			<Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen} contentClassName="max-w-xl">
				<DialogHeader title="邀请成员" />
				<DialogBody className="space-y-4">
					<div className="space-y-1">
						<p className="text-sm font-medium text-text-primary">项目名称</p>
						<p className="text-sm text-text-secondary">{project.name}</p>
					</div>
					<div className="space-y-2">
						<p className="text-sm font-medium text-text-primary">邀请链接</p>
						<div className="rounded-xl border border-white/6 bg-white/[0.02] px-3 py-2 text-sm text-text-secondary">
							{inviteLink}
						</div>
						<p className="text-xs text-text-tertiary">
							当前为前端占位页面。后续接入成员体系和 BUC 鉴权后，这里会支持真实邀请、成员加入校验和邀请失效控制。
						</p>
					</div>
					<div className="space-y-2">
						<p className="text-sm font-medium text-text-primary">后续将支持</p>
						<ul className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
							<li>复制和分享邀请链接</li>
							<li>查看已邀请和已加入成员</li>
							<li>按角色设置项目访问权限</li>
						</ul>
					</div>
				</DialogBody>
				<DialogFooter>
					<Button variant="ghost" onClick={() => setIsInviteDialogOpen(false)}>
						关闭
					</Button>
					<Button variant="primary" onClick={() => setIsInviteDialogOpen(false)}>
						复制链接
					</Button>
				</DialogFooter>
			</Dialog>
		</div>
	);
}
