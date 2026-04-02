import dimaLogo from "@/assets/dima_logo.png";

export function ClineIcon({ size = 20, className }: { size?: number; className?: string }): React.ReactElement {
	return <img src={dimaLogo} width={size} height={size} className={className} alt="Dima Kanban" />;
}
