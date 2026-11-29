import { FeedbackIcon } from "./feedback"
import { Toaster as Sonner } from "sonner"
import { useTheme } from "@/components/theme-provider"
import "./sonner.css"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = ({ ...props }: ToasterProps) => {
    const { theme } = useTheme()

    return (
        <Sonner
            theme={theme}
            className="toaster group"
            icons={{
                success: <FeedbackIcon tone="success" />,
                error: <FeedbackIcon tone="error" />,
                warning: <FeedbackIcon tone="warning" />,
                info: <FeedbackIcon tone="info" />,
            }}
            toastOptions={{
                classNames: {
                    toast: "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
                    description: "group-[.toast]:text-muted-foreground",
                    actionButton:
                        "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
                    cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
                },
            }}
            {...props}
        />
    )
}

export { Toaster }
