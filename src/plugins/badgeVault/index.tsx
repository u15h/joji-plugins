import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

const settings = definePluginSettings({
    badgesJson: {
        type: OptionType.STRING,
        description: "JSON array of { userId, description, image }",
        default: '[{"userId":"123456789012345678","description":"Space Crew","image":"https://example.com/badge.png"}]'
    }
});

let registered: ProfileBadge[] = [];

function clearBadges() {
    for (const badge of registered) {
        removeProfileBadge(badge);
    }
    registered = [];
}

function loadBadges() {
    clearBadges();
    try {
        const parsed = JSON.parse(settings.store.badgesJson || "[]");
        if (!Array.isArray(parsed)) return;

        for (const item of parsed) {
            if (!item?.userId || !item?.image) continue;
            const badge: ProfileBadge = {
                description: item.description || "BadgeVault",
                image: item.image,
                position: BadgePosition.START,
                shouldShow: ({ userId }) => userId === String(item.userId),
                props: {
                    style: {
                        borderRadius: "50%",
                        transform: "scale(0.9)"
                    }
                }
            };
            addProfileBadge(badge);
            registered.push(badge);
        }
    } catch (err) {
        console.error("[BadgeVault] Invalid JSON:", err);
    }
}

export default definePlugin({
    name: "BadgeVault",
    description: "Register custom profile badges from a JSON list",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        loadBadges();
    },
    stop() {
        clearBadges();
    }
});
