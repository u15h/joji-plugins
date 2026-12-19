import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";

const ChannelStore = findByPropsLazy("getChannel", "getDMFromUserId");
const SelectedChannelStore = findByPropsLazy("getVoiceChannelId");
const NavigationRouter = findByPropsLazy("transitionTo", "transitionToGuild");
const FluxDispatcher = findByPropsLazy("dispatch", "subscribe");

const settings = definePluginSettings({
    jumpOnPopoutClick: {
        type: OptionType.BOOLEAN,
        description: "Jump to the voice channel/server on click without joining",
        default: true
    }
});

let pendingJump: { channelId: string; guildId: string; at: number; } | null = null;

function findChannelIds(el: HTMLElement | null): { guildId: string; channelId: string; } | null {
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 16 && cur; i++) {
        const attrId = cur.getAttribute?.("data-channel-id") || cur.dataset?.channelId;
        if (attrId) {
            const ch = ChannelStore?.getChannel?.(attrId);
            return { guildId: ch?.guild_id ?? "@me", channelId: String(attrId) };
        }

        const key = Object.keys(cur).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
        if (key) {
            let fiber: any = (cur as any)[key];
            for (let d = 0; d < 20 && fiber; d++) {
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

function isPopoutClick(target: HTMLElement): boolean {
    if (target.closest('button[aria-label*="Join" i], button[aria-label*="Disconnect" i], [class*="joinButton"]')) {
        return false;
    }
    return Boolean(
        target.closest('[class*="popout"], [class*="tooltip"], [class*="voicePopout"], [class*="VoicePopout"]')
    );
}

function goToChannel(guildId: string, channelId: string) {
    const path = `/channels/${guildId}/${channelId}`;
    try {
        if (typeof NavigationRouter?.transitionTo === "function") {
            NavigationRouter.transitionTo(path);
            return;
        }
    } catch {}

    try {
        if (typeof NavigationRouter?.transitionToGuild === "function" && guildId !== "@me") {
            NavigationRouter.transitionToGuild(guildId, channelId);
            return;
        }
    } catch {}

    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
}

function onVoiceSelect(payload: any) {
    if (!settings.store.jumpOnPopoutClick || !pendingJump) return;
    if (Date.now() - pendingJump.at > 1200) {
        pendingJump = null;
        return;
    }

    const targetChannelId = String(payload?.channelId ?? "");
    if (!targetChannelId || targetChannelId !== pendingJump.channelId) return;

    const prevVoiceId = SelectedChannelStore?.getVoiceChannelId?.();
    if (prevVoiceId && prevVoiceId !== targetChannelId) {
        // Restore previous voice channel if Discord tried to switch into the clicked one
        try {
            FluxDispatcher?.dispatch?.({
                type: "RTC_CONNECTION_STATE",
                state: "DISCONNECTED"
            });
        } catch {}
    }

    goToChannel(pendingJump.guildId, pendingJump.channelId);
    pendingJump = null;
}

function onCaptureClick(e: MouseEvent) {
    if (!settings.store.jumpOnPopoutClick) return;
    const target = e.target as HTMLElement | null;
    if (!target || !isPopoutClick(target)) return;

    const info = findChannelIds(target);
    if (!info) return;

    pendingJump = { ...info, at: Date.now() };
    goToChannel(info.guildId, info.channelId);
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Click a voice channel in the popout to view it without joining",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        document.addEventListener("click", onCaptureClick, true);
        try {
            FluxDispatcher?.subscribe?.("VOICE_CHANNEL_SELECT", onVoiceSelect);
        } catch {}
    },
    stop() {
        document.removeEventListener("click", onCaptureClick, true);
        try {
            FluxDispatcher?.unsubscribe?.("VOICE_CHANNEL_SELECT", onVoiceSelect);
        } catch {}
        pendingJump = null;
    }
});
