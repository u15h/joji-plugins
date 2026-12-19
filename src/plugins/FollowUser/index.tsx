import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { DataStore } from "@api/index";
import { showNotice } from "@api/Notices";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { Menu } from "@webpack/common";

const VoiceStateStore = findByPropsLazy("getVoiceStatesForChannel", "getVoiceStateForUser");
const ChannelActions = findByPropsLazy("selectVoiceChannel", "selectChannel");
const STORAGE_KEY = "FollowUser_followedIds";

let followedIds = new Set<string>();
const lastChannelByUser = new Map<string, string | null>();

async function loadFollowed() {
    const saved = await DataStore.get<string[]>(STORAGE_KEY);
    if (Array.isArray(saved)) followedIds = new Set(saved);
}

async function saveFollowed() {
    await DataStore.set(STORAGE_KEY, Array.from(followedIds));
}

function notify(message: string) {
    try {
        showNotice(message, "Dismiss", () => {});
    } catch {
        console.info("[FollowUser]", message);
    }
}

async function toggleFollow(userId: string, username?: string) {
    if (followedIds.has(userId)) {
        followedIds.delete(userId);
        await saveFollowed();
        notify(`Unfollowed ${username ?? userId}.`);
    } else {
        followedIds.add(userId);
        await saveFollowed();
        notify(`Following ${username ?? userId}.`);
    }
}

function jumpToUserVoice(userId: string) {
    try {
        const state = VoiceStateStore?.getVoiceStateForUser?.(userId);
        const channelId = state?.channelId;
        if (!channelId) {
            notify("User is not in a voice channel.");
            return;
        }
        ChannelActions?.selectVoiceChannel?.(channelId);
    } catch {
        notify("Could not jump to voice channel.");
    }
}

const userContextPatch: NavContextMenuPatchCallback = (children, props) => {
    const user = props?.user as { id?: string; username?: string; bot?: boolean; } | undefined;
    if (!user?.id || user.bot || !Array.isArray(children)) return;

    const isFollowing = followedIds.has(user.id);
    const voiceChannelId = VoiceStateStore?.getVoiceStateForUser?.(user.id)?.channelId;

    const items = [
        <Menu.MenuItem
            key="vc-follow-toggle"
            id="vc-follow-user"
            label={isFollowing ? "Unfollow User" : "Follow User"}
            action={() => void toggleFollow(user.id!, user.username)}
        />
    ];

    if (voiceChannelId) {
        items.push(
            <Menu.MenuItem
                key="vc-follow-jump"
                id="vc-jump-voice"
                label="Jump to Voice"
                action={() => jumpToUserVoice(user.id!)}
            />
        );
    }

    const group = <Menu.MenuGroup label="Follow">{items}</Menu.MenuGroup>;
    const targetIndex = children.findIndex(c => c?.props?.navId === "user-profile" || c?.key === "user-profile");
    if (targetIndex !== -1 && Array.isArray(children[targetIndex]?.props?.children)) {
        children[targetIndex].props.children.push(group);
    } else {
        children.push(group);
    }
};

export default definePlugin({
    name: "FollowUser",
    description: "Follows users locally and lets you jump to their voice channel.",
    authors: [{ name: "joji", id: 0n }],
    contextMenus: {
        "user-context": userContextPatch
    },
    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: Array<{ userId: string; channelId: string | null; }>; }) {
            for (const vs of voiceStates ?? []) {
                if (!followedIds.has(vs.userId)) continue;
                const prev = lastChannelByUser.get(vs.userId) ?? null;
                if (vs.channelId && vs.channelId !== prev) {
                    notify("Followed user moved to a voice channel.");
                }
                lastChannelByUser.set(vs.userId, vs.channelId);
            }
        }
    },
    async start() {
        await loadFollowed();
    }
});
