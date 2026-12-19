import definePlugin from "@utils/types";

const SELECTOR = '[class*="voicePopout"] a, [class*="voiceChannel"] [role="button"], [class*="voiceChannel"] a';

function onClickCapture(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const item = target.closest(SELECTOR) as HTMLElement | null;
    if (!item) return;

    // If user explicitly clicked the join/speaker icon, let Discord handle it
    if (target.closest('button[aria-label*="Join" i], [class*="joinButton"]')) return;

    const href = (item as HTMLAnchorElement).getAttribute?.("href");
    if (href && href.includes("/channels/")) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        // Navigate via Discord router if available without calling voice join
        const win = window as any;
        const router = win?.DiscordNative ? null : null;
        window.history.pushState({}, "", href);
        window.dispatchEvent(new PopStateEvent("popstate"));
        void router;
    }
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Single-click voice channel in popout jumps to the server/channel without joining",
    authors: [{ name: "joji", id: 0n }],
    start() {
        document.addEventListener("click", onClickCapture, true);
    },
    stop() {
        document.removeEventListener("click", onClickCapture, true);
    }
});
