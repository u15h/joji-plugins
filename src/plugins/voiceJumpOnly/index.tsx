import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";

const NavigationRouter = findByPropsLazy("transitionTo", "transitionToGuild");
const ChannelStore = findByPropsLazy("getChannel", "getDMFromUserId");
const SelectedChannelStore = findByPropsLazy("getVoiceChannelId");
const ChannelActions = findByPropsLazy("selectVoiceChannel", "selectChannel");

let lastBlockedAt = 0;
let pendingChannelId: string | null = null;

function findChannelFromDom(el: HTMLElement | null): { guildId: string; channelId: string; } | null {
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 10 && cur; i++) {
        const fiberKey = Object.keys(cur).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
        if (fiberKey) {
            let fiber: any = (cur as any)[fiberKey];
            for (let depth = 0; depth < 12 && fiber; depth++) {
                const props = fiber.memoizedProps ?? fiber.pendingProps ?? fiber;
                const ch = props?.channel ?? props?.voiceChannel;
                if (ch?.id) {
                    return { guildId: ch.guild_id ?? "@me", channelId: String(ch.id) };
                }
                const cid = props?.channelId ?? props?.voiceChannelId;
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

function isVoicePopoutClick(target: HTMLElement): boolean {
    if (target.closest('button[aria-label*="Join" i], button[aria-label*="Disconnect" i], [class*="joinButton"]')) {
        return false;
    }
    return Boolean(
        target.closest(
            '[class*="popout"], [class*="tooltip"], [class*="voicePopout"], [class*="VoicePopout"], [class*="voiceStates"], [class*="rtcConnection"]'
        )
    );
}

function onPointerDownCapture(e: PointerEvent) {
    const target = e.target as HTMLElement | null;
    if (!target || !isVoicePopoutClick(target)) return;

    const info = findChannelFromDom(target);
    if (!info) return;

    const currentVoiceId = SelectedChannelStore?.getVoiceChannelId?.();
    if (currentVoiceId === info.channelId) return;

    pendingChannelId = info.channelId;
    lastBlockedAt = Date.now();
    (window as any).__jojiBlockVoiceChannel = info.channelId;
    (window as any).__jojiBlockVoiceAt = lastBlockedAt;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const path = `/channels/${info.guildId}/${info.channelId}`;
    if (typeof NavigationRouter?.transitionTo === "function") {
        NavigationRouter.transitionTo(path);
    } else if (typeof ChannelActions?.selectChannel === "function") {
        ChannelActions.selectChannel({ guildId: info.guildId, channelId: info.channelId });
    }
}

function swallowFollowupEvent(e: Event) {
    if (!pendingChannelId) return;
    if (Date.now() - lastBlockedAt > 800) {
        pendingChannelId = null;
        return;
    }
    const target = e.target as HTMLElement | null;
    if (target && isVoicePopoutClick(target)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
    }
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Single-click on voice popout jumps to the server/channel without joining voice",
    authors: [{ name: "joji", id: 0n }],
    patches: [
        {
            find: "selectVoiceChannel(",
            replacement: {
                match: /(selectVoiceChannel\s*\([^)]*\)\s*\{)/,
                replace: "$1 if (arguments[0] && arguments[0] === window.__jojiBlockVoiceChannel && Date.now() - (window.__jojiBlockVoiceAt || 0) < 900) return false;"
            }
        }
    ],
    start() {
        document.addEventListener("pointerdown", onPointerDownCapture, true);
        document.addEventListener("mousedown", swallowFollowupEvent, true);
        document.addEventListener("click", swallowFollowupEvent, true);
    },
    stop() {
        document.removeEventListener("pointerdown", onPointerDownCapture, true);
        document.removeEventListener("mousedown", swallowFollowupEvent, true);
        document.removeEventListener("click", swallowFollowupEvent, true);
        pendingChannelId = null;
    }
});
