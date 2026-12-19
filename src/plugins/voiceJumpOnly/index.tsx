import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";

const ChannelRouter = findByPropsLazy("transitionToChannel", "transitionToGuild");
const ChannelStore = findByPropsLazy("getChannel", "getDMFromUserId");
const ChannelActions = findByPropsLazy("selectChannel");

let lastJumpAt = 0;

function extractIds(el: HTMLElement | null): { guildId: string; channelId: string; } | null {
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 12 && cur; i++) {
        const attrId = cur.getAttribute?.("data-channel-id") || cur.dataset?.channelId;
        if (attrId) {
            const ch = ChannelStore?.getChannel?.(attrId);
            return { guildId: ch?.guild_id ?? "@me", channelId: String(attrId) };
        }

        const fiberKey = Object.keys(cur).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
        if (fiberKey) {
            let fiber: any = (cur as any)[fiberKey];
            for (let d = 0; d < 14 && fiber; d++) {
                const p = fiber.memoizedProps ?? fiber.pendingProps ?? fiber;
                const ch = p?.channel ?? p?.voiceChannel;
                if (ch?.id) return { guildId: ch.guild_id ?? "@me", channelId: String(ch.id) };
                const cid = p?.channelId ?? p?.voiceChannelId;
                if (cid) {
                    const resolved = ChannelStore?.getChannel?.(cid);
                    return { guildId: resolved?.guild_id ?? "@me", channelId: String(cid) };
                }
                fiber = fiber.return;
            }
        }
        cur = cur.parentElement;
    }
    return null;
}

function isInVoicePopout(target: HTMLElement): boolean {
    if (target.closest('button[aria-label*="Join" i], button[aria-label*="Disconnect" i], [class*="joinButton"]')) {
        return false;
    }
    return Boolean(
        target.closest('[class*="popout"], [class*="tooltip"], [class*="voicePopout"], [class*="VoicePopout"]')
    );
}

function navigateWithoutJoin(guildId: string, channelId: string) {
    try {
        if (typeof ChannelRouter?.transitionToChannel === "function") {
            ChannelRouter.transitionToChannel(channelId);
            return;
        }
    } catch {}

    try {
        if (typeof ChannelRouter?.transitionToGuild === "function") {
            ChannelRouter.transitionToGuild(guildId, channelId);
            return;
        }
    } catch {}

    try {
        if (typeof ChannelActions?.selectChannel === "function") {
            ChannelActions.selectChannel({ guildId, channelId });
            return;
        }
    } catch {}

    const targetPath = `/channels/${guildId}/${channelId}`;
    window.history.pushState({}, "", targetPath);
    window.dispatchEvent(new PopStateEvent("popstate"));
}

function handleCapture(e: Event) {
    const target = e.target as HTMLElement | null;
    if (!target || !isInVoicePopout(target)) return;

    const info = extractIds(target);
    if (!info) return;

    const now = Date.now();
    if (now - lastJumpAt < 350) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
    }
    lastJumpAt = now;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    navigateWithoutJoin(info.guildId, info.channelId);
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Attempts to jump to server/channel from voice popout on single click",
    authors: [{ name: "joji", id: 0n }],
    start() {
        document.addEventListener("pointerdown", handleCapture, true);
        document.addEventListener("mousedown", handleCapture, true);
        document.addEventListener("click", handleCapture, true);
    },
    stop() {
        document.removeEventListener("pointerdown", handleCapture, true);
        document.removeEventListener("mousedown", handleCapture, true);
        document.removeEventListener("click", handleCapture, true);
    }
});
