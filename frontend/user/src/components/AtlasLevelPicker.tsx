import * as Menu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useRef } from "react";
import { maxAtlasLevels } from "../../../shared/link-atlas";

type Props = {
	levels: string[];
	value: number;
	label: string;
	onChange: (level: number) => void;
	disabledLevel?: (level: number) => boolean;
	onResetHeading?: () => void;
	onDelete?: () => void;
	canDelete?: boolean;
	onEditName?: (mode: "add" | "rename") => void;
};

export default function AtlasLevelPicker({
	levels,
	value,
	label,
	onChange,
	disabledLevel,
	onEditName,
	onDelete,
	onResetHeading,
	canDelete,
}: Props) {
	const editingName = useRef(false);
	function edit(mode: "add" | "rename") {
		editingName.current = true;
		onEditName?.(mode);
	}
	return (
		<Menu.Root modal={false}>
			<Menu.Trigger
				type="button"
				className="atlas-level-trigger"
				aria-label={label}
			>
				<Layers aria-hidden="true" />
				<span>{levels[value]}</span>
				<ChevronDown aria-hidden="true" />
			</Menu.Trigger>
			<Menu.Portal>
				<Menu.Content
					className="atlas-level-menu"
					aria-label={label}
					align="start"
					sideOffset={5}
					collisionPadding={8}
					onCloseAutoFocus={(event) => {
						if (editingName.current) event.preventDefault();
						editingName.current = false;
					}}
				>
					<Menu.RadioGroup
						value={String(value)}
						onValueChange={(v) => onChange(Number(v))}
					>
						{levels.map((name, i) => (
							<Menu.RadioItem
								className="atlas-level-option"
								key={i}
								value={String(i)}
								disabled={disabledLevel?.(i)}
							>
								<span>{name}</span>
								<Menu.ItemIndicator>
									<Check aria-hidden="true" />
								</Menu.ItemIndicator>
							</Menu.RadioItem>
						))}
					</Menu.RadioGroup>
					{onEditName && (
						<>
							<Menu.Separator className="atlas-menu-divider" />
							<Menu.Item
								className="atlas-level-command"
								onSelect={() => edit("rename")}
							>
								<Pencil aria-hidden="true" />
								重命名当前等级
							</Menu.Item>
							<Menu.Item
								className="atlas-level-command"
								disabled={levels.length >= maxAtlasLevels}
								onSelect={() => edit("add")}
							>
								<Plus aria-hidden="true" />
								添加等级
							</Menu.Item>
							{onResetHeading && (
								<Menu.Item
									className="atlas-level-command"
									onSelect={onResetHeading}
								>
									恢复标题自动对齐
								</Menu.Item>
							)}
							{onDelete && (
								<Menu.Item
									className="atlas-level-command atlas-level-delete"
									disabled={!canDelete}
									onSelect={() => {
										editingName.current = true;
										onDelete();
									}}
								>
									<Trash2 aria-hidden="true" />
									删除当前等级
								</Menu.Item>
							)}
						</>
					)}
				</Menu.Content>
			</Menu.Portal>
		</Menu.Root>
	);
}
