import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

const settings = definePluginSettings({
    userId: {
        type: OptionType.STRING,
        description: "Discord User ID to show the star badge on",
        default: "282134781121265664"
    },
    description: {
        type: OptionType.STRING,
        description: "Badge hover text",
        default: "joji star"
    },
    image: {
        type: OptionType.STRING,
        description: "Direct URL for the star badge image",
        default: "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/2b50.png"
    }
});

let badge: ProfileBadge | null = null;

function mountBadge() {
    unmountBadge();
    const targetId = settings.store.userId.trim();
    const image = settings.store.image.trim();
    if (!targetId || !image) return;

    badge = {
        description: settings.store.description.trim() || "joji star",
        image,
        position: BadgePosition.START,
        shouldShow: ({ userId }) => userId === targetId
    };

    try {
        addProfileBadge(badge);
    } catch (e) {
        console.error("[StarBadge] failed:", e);
    }
}

function unmountBadge() {
    if (!badge) return;
    try {
        removeProfileBadge(badge);
    } catch {}
    badge = null;
}

export default definePlugin({
    name: "StarBadge",
    description: "Adds a custom star profile badge for a configured user ID",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start: mountBadge,
    stop: unmountBadge
});
