// Same-origin notification only. Never put the account, cookie or token on the bus.
const channelName = "ddnezha:session-ended"

export function announceSessionEnded() {
    try {
        localStorage.setItem(channelName, crypto.randomUUID())
        return
    } catch { /* Storage can be disabled in private browsing. */ }
    try {
        const channel = new BroadcastChannel(channelName)
        channel.postMessage("ended")
        channel.close()
    } catch { /* Session polling remains available. */ }
}

export function onSessionEnded(listener: () => void) {
    const storage = (event: StorageEvent) => {
        if (event.key === channelName && event.newValue) listener()
    }
    window.addEventListener("storage", storage)
    let channel: BroadcastChannel | undefined
    try {
        channel = new BroadcastChannel(channelName)
        channel.onmessage = event => { if (event.data === "ended") listener() }
    } catch { /* The storage event works without BroadcastChannel. */ }
    return () => {
        window.removeEventListener("storage", storage)
        channel?.close()
    }
}
