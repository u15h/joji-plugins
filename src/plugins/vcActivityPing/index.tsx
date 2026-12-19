import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";

const VoiceStateStore = findByPropsLazy("getVoiceStatesForChannel", "getVoiceStateForUser");
const UserStore = findByPropsLazy("getUser");

const settings = definePluginSettings({
    watchedUserIds: {
        type: OptionType.STRING,
        description: "Comma-separated Discord user IDs to watch in VC",
        default: ""
    }
});

let lastStates = new Map<string, string | null>();
let timer: ReturnType<typeof setInterval> | null = null;

function pollVoiceStates() {
    const raw = settings.store.watchedUserIds || "";
    const ids = raw.split(",").map(s => s.trim()).filter(Boolean);
    if (!ids.length || !VoiceStateStore?.getVoiceStateForUser) return;

    for (const id of ids) {
        const state = VoiceStateStore.getVoiceStateForUser(id);
        const channelId = state?.channelId ?? null;
        const prev = lastStates.get(id) ?? null;

        if (channelId && channelId !== prev) {
            const user = UserStore?.getUser?.(id);
            const name = user?.globalName || user?.username || id;
            showNotification({
                title: "VCActivityPing",
                body: `${name} joined a voice channel`,
                noPersist: false
            });
        }
        lastStates.set(id, channelId);
    }
}

export default definePlugin({
    name: "VCActivityPing",
    description: "Shows a local notification when watched users join VC",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        lastStates.clear();
        pollVoiceStates();
        timer = setInterval(pollVoiceStates, 4000);
    },
    stop() {
        if (timer) clearInterval(timer);
        timer = null;
        lastStates.clear();
    }
});
