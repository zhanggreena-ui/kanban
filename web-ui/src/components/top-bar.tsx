import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { ArrowLeft, Bug, ChevronDown, Folder, FolderOpen, Plus, RefreshCw, Settings, Terminal } from "lucide-react";
import type { ReactElement } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import type { RuntimeGitSyncAction, RuntimeProjectShortcut } from "@/runtime/types";
import type { OpenTargetId, OpenTargetOption } from "@/utils/open-targets";
import { formatPathForDisplay } from "@/utils/path-display";

type SettingsSection = "shortcuts";
type CreateShortcutResult = { ok: boolean; message?: string };

function getFolderName(path?: string): string {
	if (!path) {
		return "未关联文件夹";
	}
	const normalized = path.replaceAll("\\", "/").split("/").filter(Boolean);
	return normalized[normalized.length - 1] ?? path;
}

export function TopBar({
	onBack,
	workspacePath,
	isWorkspacePathLoading = false,
	runtimeHint,
	onGitPull,
	onToggleTerminal,
	isTerminalOpen,
	isTerminalLoading,
	onOpenSettings,
	showDebugButton,
	onOpenDebugDialog,
	openTargetOptions,
	selectedOpenTargetId,
	onSelectOpenTarget,
	onOpenWorkspace,
	canOpenWorkspace,
	isOpeningWorkspace,
	hideProjectDependentActions = false,
	hideTaskScopeToggle = false,
}: {
	onBack?: () => void;
	workspacePath?: string;
	isWorkspacePathLoading?: boolean;
	workspaceHint?: string;
	runtimeHint?: string;
	selectedTaskId?: string | null;
	selectedTaskBaseRef?: string | null;
	showHomeGitSummary?: boolean;
	runningGitAction?: RuntimeGitSyncAction | null;
	onGitFetch?: () => void;
	onGitPull?: () => void;
	onGitPush?: () => void;
	onToggleTerminal?: () => void;
	isTerminalOpen?: boolean;
	isTerminalLoading?: boolean;
	onToggleGitHistory?: () => void;
	isGitHistoryOpen?: boolean;
	onOpenSettings?: (section?: SettingsSection) => void;
	showDebugButton?: boolean;
	onOpenDebugDialog?: () => void;
	shortcuts?: RuntimeProjectShortcut[];
	selectedShortcutLabel?: string | null;
	onSelectShortcutLabel?: (shortcutLabel: string) => void;
	runningShortcutLabel?: string | null;
	onRunShortcut?: (shortcutLabel: string) => void;
	onCreateFirstShortcut?: (shortcut: RuntimeProjectShortcut) => Promise<CreateShortcutResult>;
	openTargetOptions: readonly OpenTargetOption[];
	selectedOpenTargetId: OpenTargetId;
	onSelectOpenTarget: (targetId: OpenTargetId) => void;
	onOpenWorkspace: () => void;
	canOpenWorkspace: boolean;
	isOpeningWorkspace: boolean;
	hideProjectDependentActions?: boolean;
	hideTaskScopeToggle?: boolean;
}): ReactElement {
	const folderName = getFolderName(workspacePath ? formatPathForDisplay(workspacePath) : undefined);

	return (
		<nav
			className="kb-top-bar flex h-12 items-center justify-between border-b border-white/6 bg-[#0d1015] px-3"
			style={{
				backgroundImage:
					"linear-gradient(180deg, rgba(95,220,242,0.06), rgba(0,0,0,0) 68%), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
				backgroundSize: "100% 100%, 204px 100%",
			}}
		>
			<div className="flex min-w-0 items-center gap-2">
				{onBack ? (
					<Button
						variant="ghost"
						size="sm"
						icon={<ArrowLeft size={16} />}
						onClick={onBack}
						aria-label="返回看板"
					/>
				) : null}
				{!hideProjectDependentActions && !hideTaskScopeToggle ? (
					<div className="flex items-center rounded-full border border-white/8 bg-white/[0.04] p-1">
						<button
							type="button"
							className="rounded-full bg-white/[0.1] px-3 py-1 text-xs font-medium text-white"
						>
							我的
						</button>
						<button type="button" className="rounded-full px-3 py-1 text-xs font-medium text-text-secondary">
							全部
						</button>
					</div>
				) : null}
				{runtimeHint ? (
					<span className="rounded-full border border-status-orange/25 bg-status-orange/10 px-2.5 py-1 text-[11px] text-status-orange">
						{runtimeHint}
					</span>
				) : null}
			</div>

			<div className="flex shrink-0 items-center gap-2">
				{!hideProjectDependentActions ? (
					<DropdownMenu.Root>
						<DropdownMenu.Trigger asChild>
							<button
								type="button"
								className="inline-flex items-center gap-2 rounded-full border border-white/8 bg-white/[0.04] px-3 py-1.5 text-xs text-text-primary hover:bg-white/[0.08]"
							>
								<Folder size={14} />
								<span className="max-w-[180px] truncate">
									{isWorkspacePathLoading ? "加载中..." : folderName}
								</span>
								<ChevronDown size={12} />
							</button>
						</DropdownMenu.Trigger>
						<DropdownMenu.Portal>
							<DropdownMenu.Content
								side="bottom"
								align="end"
								sideOffset={8}
								className="z-50 min-w-[240px] rounded-xl border border-white/8 bg-[#121217] p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
							>
								{openTargetOptions.map((option) => (
									<DropdownMenu.Item
										key={option.id}
										className={cn(
											"group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-text-primary outline-none data-[highlighted]:bg-white/[0.08]",
											selectedOpenTargetId === option.id && "bg-white/[0.06]",
										)}
										onSelect={() => onSelectOpenTarget(option.id)}
									>
										<FolderOpen size={14} />
										<span className="flex-1 truncate">{option.label}</span>
										{onGitPull ? (
											<button
												type="button"
												className="inline-flex h-7 w-7 items-center justify-center rounded-md text-text-tertiary opacity-0 transition-opacity hover:bg-white/[0.08] hover:text-text-primary group-hover:opacity-100"
												aria-label={`从仓库更新 ${option.label}`}
												title="从仓库更新"
												onClick={(event) => {
													event.preventDefault();
													event.stopPropagation();
													onGitPull();
												}}
											>
												<RefreshCw size={14} />
											</button>
										) : null}
									</DropdownMenu.Item>
								))}
								<DropdownMenu.Separator className="my-1 h-px bg-white/8" />
								<DropdownMenu.Item
									className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-text-primary outline-none data-[highlighted]:bg-white/[0.08]"
									onSelect={() => onOpenWorkspace()}
									disabled={!canOpenWorkspace || isOpeningWorkspace}
								>
									{isOpeningWorkspace ? <Terminal size={14} className="animate-pulse" /> : <Plus size={14} />}
									<span>{canOpenWorkspace ? "关联代码仓库" : "当前不可关联"}</span>
								</DropdownMenu.Item>
							</DropdownMenu.Content>
						</DropdownMenu.Portal>
					</DropdownMenu.Root>
				) : null}

				{onToggleTerminal ? (
					<Button
						variant={isTerminalOpen ? "primary" : "ghost"}
						size="sm"
						icon={<Terminal size={16} className={isTerminalLoading ? "animate-pulse" : undefined} />}
						onClick={onToggleTerminal}
						aria-label="终端"
					/>
				) : null}
				{showDebugButton && onOpenDebugDialog ? (
					<Button
						variant="ghost"
						size="sm"
						icon={<Bug size={15} />}
						onClick={onOpenDebugDialog}
						aria-label="调试"
					/>
				) : null}
				{onOpenSettings ? (
					<Button
						variant="ghost"
						size="sm"
						icon={<Settings size={16} />}
						onClick={() => onOpenSettings()}
						aria-label="设置"
					/>
				) : null}
			</div>
		</nav>
	);
}
