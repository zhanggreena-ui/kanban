import * as RadixAlertDialog from "@radix-ui/react-alert-dialog";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { type ComponentPropsWithoutRef, type ElementRef, forwardRef, type ReactNode } from "react";

import { cn } from "@/components/ui/cn";

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */

export function Dialog({
	open,
	onOpenChange,
	children,
	contentClassName,
	contentAriaDescribedBy,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
	contentClassName?: string;
	contentAriaDescribedBy?: string;
}): React.ReactElement {
	return (
		<RadixDialog.Root open={open} onOpenChange={onOpenChange}>
			<RadixDialog.Portal>
				<RadixDialog.Overlay
					className="fixed inset-0 z-50 bg-black/72"
					style={{ animation: "kb-overlay-show 150ms ease" }}
				/>
				<RadixDialog.Content
					aria-describedby={contentAriaDescribedBy}
					className={cn(
						"fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[90vw] max-w-lg flex-col rounded-[14px] border border-white/8 bg-[#0f1217] shadow-[0_24px_64px_rgba(0,0,0,0.42)] focus:outline-none",
						contentClassName,
					)}
					style={{ animation: "kb-dialog-show 150ms ease", transform: "translate(-50%, -50%)" }}
				>
					{children}
				</RadixDialog.Content>
			</RadixDialog.Portal>
		</RadixDialog.Root>
	);
}

export function DialogHeader({
	title,
	icon,
	children,
}: {
	title: string;
	icon?: ReactNode;
	children?: ReactNode;
}): React.ReactElement {
	return (
		<div className="flex shrink-0 items-center justify-between rounded-t-[14px] border-b border-white/6 bg-white/[0.02] px-3 py-2.5">
			<RadixDialog.Title className="flex items-center gap-2 text-sm font-semibold text-text-primary">
				{icon ? <span className="text-text-secondary">{icon}</span> : null}
				{title}
			</RadixDialog.Title>
			{children}
			<RadixDialog.Close className="cursor-pointer rounded-md p-1 text-text-tertiary hover:bg-white/[0.06] hover:text-text-primary">
				<X size={16} />
			</RadixDialog.Close>
		</div>
	);
}

export function DialogBody({ children, className }: { children: ReactNode; className?: string }): React.ReactElement {
	return <div className={cn("min-h-0 flex-1 overflow-y-auto bg-[#0f1217] p-4", className)}>{children}</div>;
}

export function DialogFooter({ children }: { children: ReactNode }): React.ReactElement {
	return (
		<div className="flex shrink-0 justify-end gap-2 rounded-b-[14px] border-t border-white/6 bg-white/[0.02] px-3 py-2.5">
			{children}
		</div>
	);
}

/* ------------------------------------------------------------------ */
/* AlertDialog (for destructive confirmations)                         */
/* ------------------------------------------------------------------ */

export function AlertDialog({
	open,
	onOpenChange,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}): React.ReactElement {
	return (
		<RadixAlertDialog.Root open={open} onOpenChange={onOpenChange}>
			<RadixAlertDialog.Portal>
				<RadixAlertDialog.Overlay
					className="fixed inset-0 z-50 bg-black/72"
					style={{ animation: "kb-overlay-show 150ms ease" }}
				/>
				<RadixAlertDialog.Content
					className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-[90vw] max-w-md flex-col rounded-[14px] border border-white/8 bg-[#0f1217] shadow-[0_24px_64px_rgba(0,0,0,0.42)] focus:outline-none"
					style={{ animation: "kb-dialog-show 150ms ease", transform: "translate(-50%, -50%)" }}
				>
					{children}
				</RadixAlertDialog.Content>
			</RadixAlertDialog.Portal>
		</RadixAlertDialog.Root>
	);
}

export function AlertDialogHeader({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}): React.ReactElement {
	return (
		<div className={cn("shrink-0 rounded-t-[14px] border-b border-white/6 bg-white/[0.02] px-3 py-2.5", className)}>
			{children}
		</div>
	);
}

export function AlertDialogBody({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}): React.ReactElement {
	return (
		<div
			className={cn(
				"flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#0f1217] p-4 text-[13px] text-text-secondary",
				className,
			)}
		>
			{children}
		</div>
	);
}

export function AlertDialogFooter({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}): React.ReactElement {
	return (
		<div
			className={cn(
				"flex shrink-0 justify-end gap-2 rounded-b-[14px] border-t border-white/6 bg-white/[0.02] px-3 py-2.5",
				className,
			)}
		>
			{children}
		</div>
	);
}

export const AlertDialogTitle = forwardRef<
	ElementRef<typeof RadixAlertDialog.Title>,
	ComponentPropsWithoutRef<typeof RadixAlertDialog.Title>
>(function AlertDialogTitle({ className, ...props }, ref) {
	return (
		<RadixAlertDialog.Title
			ref={ref}
			className={cn("text-sm font-semibold text-text-primary", className)}
			{...props}
		/>
	);
});

export const AlertDialogDescription = forwardRef<
	ElementRef<typeof RadixAlertDialog.Description>,
	ComponentPropsWithoutRef<typeof RadixAlertDialog.Description>
>(function AlertDialogDescription({ className, ...props }, ref) {
	return (
		<RadixAlertDialog.Description ref={ref} className={cn("text-[13px] text-text-secondary", className)} {...props} />
	);
});

export const AlertDialogAction = RadixAlertDialog.Action;
export const AlertDialogCancel = RadixAlertDialog.Cancel;
