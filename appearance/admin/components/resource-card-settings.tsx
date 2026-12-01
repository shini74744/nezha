import { ArrowDown, ArrowUp, GripVertical } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { useServerOrderDrag } from "@/hooks/use-server-order-drag"
import { resourceCardOrder } from "../../shared/resource-cards"
import type { Feature } from "../settings/appearance-config"

export function ResourceCardSettings({ value, labels, onChange }: {
    value: Feature
    labels: Record<string, string>
    onChange: (value: Feature) => void
}) {
    const order = resourceCardOrder(value.order)
    function move(from: number, to: number) {
        if (to === from || to < 0 || to >= order.length) return
        const next = [...order]
        const [card] = next.splice(from, 1)
        next.splice(to, 0, card)
        onChange({ ...value, order: next })
    }
    const drag = useServerOrderDrag(true, (from, target, after) => {
        move(from, target + Number(after) - Number(from < target))
    }, "data-sort-resource")
    return (
        <div ref={drag.listRef} className="divide-y rounded-md border" onPointerMove={drag.onPointerMove}
            onPointerUp={drag.onPointerUp} onPointerCancel={drag.onPointerCancel} onLostPointerCapture={drag.onLostPointerCapture}
            onWheel={drag.onWheel} onScroll={drag.onScroll}>
            {order.map((key, index) => {
                const target = drag.preview?.target
                const marker = target?.id === index && drag.preview?.id !== index
                    ? target.after ? "border-b-2 border-b-primary" : "border-t-2 border-t-primary" : ""
                return <div key={key} data-sort-resource={index} className={`flex items-center gap-2 px-3 py-2 ${marker}`}
                    onPointerDown={event => drag.onPointerDown(event, index)}>
                    <span data-sort-handle className="touch-none cursor-grab text-muted-foreground"><GripVertical size={16}/></span>
                    <span className="min-w-0 flex-1 text-sm font-medium">{labels[key]}</span>
                    <Button type="button" variant="ghost" size="icon" aria-label={`上移${labels[key]}`} disabled={index === 0} onClick={() => move(index, index-1)}><ArrowUp size={15}/></Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`下移${labels[key]}`} disabled={index === order.length-1} onClick={() => move(index, index+1)}><ArrowDown size={15}/></Button>
                    <Switch aria-label={`显示${labels[key]}`} checked={value[key] !== false} onCheckedChange={checked => onChange({ ...value, [key]: checked })}/>
                </div>
            })}
        </div>
    )
}
