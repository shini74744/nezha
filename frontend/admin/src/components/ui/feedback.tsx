import { Check, CircleHelp, CircleX, Info, Trash2, TriangleAlert } from "lucide-react"
import "./feedback.css"

const symbols = { success: Check, error: CircleX, warning: TriangleAlert, info: Info, confirm: CircleHelp, danger: Trash2 }
export type FeedbackTone = keyof typeof symbols
export type ConfirmTone = "confirm" | "danger" | "warning" | "success" | "info"

export function FeedbackIcon({ tone }: { tone: FeedbackTone }) {
    const Icon = symbols[tone]
    return <Icon size={17} strokeWidth={2.2} aria-hidden="true" />
}

export function ConfirmHeading({ tone = "confirm", children }: {
    tone?: ConfirmTone
    children: React.ReactNode
}) {
    return <span className="feedback-heading"><span className="feedback-badge" data-feedback-tone={tone}>
        <FeedbackIcon tone={tone} />
    </span><span>{children}</span></span>
}
