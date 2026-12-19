import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";

const ChannelStore = findByPropsLazy("getChannel", "getDMFromUserId");
const SelectedChannelStore = findByPropsLazy("getVoiceChannelId");
const FluxDispatcher = findByPropsLazy("dispatch", "subscribe");
const NavigationUtils = findByPropsLazy("transitionTo", "transitionToGuild");

const settings = definePluginSettings({
    enabledJump: {
        type: OptionType.BOOLEAN,
        description: "Jump to the server/channel on click from the voice popout without joining",
        default: true
    }
});

let lastBlockedAt = 0;
let blockedChannelId: string | null = null;

function resolveChannelFromFiber(el: HTMLElement | null): { guildId: string; channelId: string; } | null {
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 14 && cur; i++) {
        const attrId = cur.getAttribute?.("data-channel-id") || cur.dataset?.channelId;
        if (attrId) {
            const ch = ChannelStore?.getChannel?.(attrId);
            return { guildId: ch?.guild_id ?? "@me", channelId: String(attrId) };
        }

        const key = Object.keys(cur).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
        if (key) {
            let fiber: any = (cur as any)[key];
            for (let d = 0; d < 18 && fiber; d++) {
                const p = fiber.memoizedProps ?? fiber.pendingProps ?? fiber;
                const ch = p?.channel ?? p?.voiceChannel;
                if (ch?.id) {
                    return { guildId: ch.guild_id ?? "@me", channelId: String(ch.id) };
                }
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

function isVoicePopoutTarget(target: HTMLElement): boolean {
    if (target.closest('button[aria-label*="Join" i], button[aria-label*="Disconnect" i], [class*="joinButton"]')) {
        return false;
    }
    return Boolean(
        target.closest(
            '[class*="popout"], [class*="tooltip"], [class*="voicePopout"], [class*="VoicePopout"], [class*="rtcConnection"]'
        )
    );
}

function navigateToChannel(guildId: string, channelId: string) {
    const path = `/channels/${guildId}/${channelId}`;
    try {
        if (typeof NavigationUtils?.transitionTo === "function") {
            NavigationUtils.transitionTo(path);
            return;
        }
    } catch {}

    try {
        if (typeof NavigationUtils?.transitionToGuild === "function" && guildId !== "@me") {
            NavigationUtils.transitionToGuild(guildId, channelId);
            return;
        }
    } catch {}

    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
}

function onPointerDownCapture(e: PointerEvent) {
    if (!settings.store.enabledJump) return;
    const target = e.target as HTMLElement | null;
    if (!target || !isVoicePopoutTarget(target)) return;

    const info = resolveChannelFromFiber(target);
    if (!info) return;

    const currentVoiceId = SelectedChannelStore?.getVoiceChannelId?.();
    if (currentVoiceId === info.channelId) return;

    blockedChannelId = info.channelId;
    lastBlockedAt = Date.now();

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    navigateToChannel(info.guildId, info.channelId);
}

function swallowFollowup(e: Event) {
    if (!settings.store.enabledJump || !blockedChannelId) return;
    if (Date.now() - lastBlockedAt > 900) {
        blockedChannelId = null;
        return;
    }
    const target = e.target as HTMLElement | null;
    if (target && isVoicePopoutTarget(target)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
    }
}

function onVoiceSelectDispatch(payload: any) {
    if (!settings.store.enabledJump || !blockedChannelId) return;
    if (Date.now() - lastBlockedAt > 900) {
        blockedChannelId = null;
        return;
    }
    if (payload?.channelId && String(payload.channelId) === blockedChannelId) {
        blockedChannelId = null;
    }
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Single-click on voice popout jumps to the server/channel without joining voice",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        document.addEventListener("pointerdown", onPointerDownCapture, true);
        document.addEventListener("mousedown", swallowFollowup, true);
        document.addEventListener("click", swallowFollowup, true);
        try {
            FluxDispatcher?.subscribe?.("RTC_CONNECTION_STATE", onVoiceSelectDispatch);
        } catch {}
    },
    stop() {
        document.removeEventListener("pointerdown", onPointerDownCapture, true);
        document.removeEventListener("mousedown", swallowFollowup, true);
        document.removeEventListener("click", swallowFollowup, true);
        try {
            FluxDispatcher?.unsubscribe?.("RTC_CONNECTION_STATE", onVoiceSelectDispatch);
        } catch {}
        blockedChannelId = null;
    }
});
