import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "./alert-dialog"
import type { ConfirmTone } from "./feedback"

type Ask = (message: string, tone: ConfirmTone, signal: AbortSignal) => Promise<boolean>
const ConfirmContext = createContext<Ask>(async () => false)

export function AdminConfirmProvider({ children }: { children: ReactNode }) {
    const { t } = useTranslation()
    const [question, setQuestion] = useState<{ message: string; tone: ConfirmTone } | null>(null)
    const pending = useRef<((answer: boolean) => void) | null>(null)
    const trigger = useRef<HTMLElement | null>(null)

    const ask = useCallback<Ask>((message, tone, signal) => {
        if (signal.aborted || pending.current) return Promise.resolve(false)
        trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
        return new Promise(resolve => {
            const cancel = () => pending.current?.(false)
            pending.current = answer => {
                pending.current = null
                signal.removeEventListener("abort", cancel)
                setQuestion(null)
                resolve(answer)
            }
            signal.addEventListener("abort", cancel, { once: true })
            setQuestion({ message, tone })
        })
    }, [])
    useEffect(() => () => pending.current?.(false), [])

    return <ConfirmContext.Provider value={ask}>
        {children}
        <AlertDialog open={!!question} onOpenChange={open => { if (!open) pending.current?.(false) }}>
            <AlertDialogContent tone={question?.tone} onCloseAutoFocus={event => {
                event.preventDefault()
                if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
            }}>
                <AlertDialogHeader>
                    <AlertDialogTitle>{t("Confirm")}</AlertDialogTitle>
                    <AlertDialogDescription>{question?.message}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => pending.current?.(true)}>{t("Confirm")}</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </ConfirmContext.Provider>
}

export function useAdminConfirm() {
    const ask = useContext(ConfirmContext)
    const owner = useRef<AbortController | null>(null)
    useEffect(() => {
        const controller = new AbortController()
        owner.current = controller
        return () => controller.abort()
    }, [])
    return useCallback((tone: ConfirmTone, message: string) => {
        return owner.current ? ask(message, tone, owner.current.signal) : Promise.resolve(false)
    }, [ask])
}
