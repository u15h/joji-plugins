import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";

const NavigationRouter = findByPropsLazy("transitionTo", "transitionToGuild");
const ChannelStore = findByPropsLazy("getChannel", "getDMFromUserId");
const SelectedChannelStore = findByPropsLazy("getVoiceChannelId");

function extractIdsFromElement(el: HTMLElement | null): { guildId?: string; channelId?: string; } {
    let cur: HTMLElement | null = el;
    for (let i = 0; i < 8 && cur; i++) {
        const fiberKey = Object.keys(cur).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactProps$"));
        if (fiberKey) {
            const val = (cur as any)[fiberKey];
            const channel = val?.channel ?? val?.memoizedProps?.channel ?? val?.return?.memoizedProps?.channel;
            if (channel?.id) {
                return { guildId: channel.guild_id ?? "@me", channelId: channel.id };
            }
            const channelId = val?.channelId ?? val?.memoizedProps?.channelId;
            if (channelId) {
                const ch = ChannelStore?.getChannel?.(channelId);
                return { guildId: ch?.guild_id ?? "@me", channelId };
            }
        }

        const dataChannel = cur.getAttribute?.("data-channel-id");
        if (dataChannel) {
            const ch = ChannelStore?.getChannel?.(dataChannel);
            return { guildId: ch?.guild_id ?? "@me", channelId: dataChannel };
        }
        cur = cur.parentElement;
    }
    return {};
}

function isInVoicePopout(target: HTMLElement): boolean {
    return Boolean(
        target.closest(
            '[class*="popout"], [class*="tooltip"], [class*="voicePopout"], [class*="VoicePopout"], [class*="voiceStates"]'
        )
    );
}

function onClickCapture(e: MouseEvent) {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    // Leave explicit join/disconnect/mute buttons alone
    if (target.closest('button[aria-label*="Join" i], button[aria-label*="Disconnect" i], [class*="joinButton"]')) {
        return;
    }

    // Check if click is inside the "In Voice Chat" popout/row
    const textContainer = target.closest('[class*="voiceChannel"], [class*="channelName"], [class*="guildName"], [role="menuitem"], [role="button"]') as HTMLElement | null;
    if (!textContainer && !isInVoicePopout(target)) return;

    const { guildId, channelId } = extractIdsFromElement(textContainer || target);
    if (!channelId) return;

    // Only intercept if it's NOT already the active voice channel we're trying to leave
    const currentVoiceId = SelectedChannelStore?.getVoiceChannelId?.();
    if (currentVoiceId === channelId) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const path = `/channels/${guildId || "@me"}/${channelId}`;
    if (typeof NavigationRouter?.transitionTo === "function") {
        NavigationRouter.transitionTo(path);
    } else {
        window.history.pushState({}, "", path);
        window.dispatchEvent(new PopStateEvent("popstate"));
    }
}

export default definePlugin({
    name: "VoiceJumpOnly",
    description: "Single-click on voice popout jumps to the server/channel without joining voice",
    authors: [{ name: "joji", id: 0n }],
    start() {
        document.addEventListener("click", onClickCapture, true);
    },
    stop() {
        document.removeEventListener("click", onClickCapture, true);
    }
});
