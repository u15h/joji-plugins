import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { DataStore } from "@api/index";
import { showNotice } from "@api/Notices";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { Menu, UserStore } from "@webpack/common";

const VoiceStateStore = findByPropsLazy("getVoiceStatesForChannel", "getVoiceStateForUser");
const ChannelActions = findByPropsLazy("selectVoiceChannel", "selectChannel");

const FOLLOWED_KEY = "FollowUser_followedIds";
const AUTO_FOLLOW_KEY = "FollowUser_autoFollowVoice";

let followedIds = new Set<string>();
let autoFollowVoice = true;

const lastChannelByUser = new Map<string, string | null>();
let lastJumpAt = 0;

async function loadState() {
    const savedIds = await DataStore.get<string[]>(FOLLOWED_KEY);
    if (Array.isArray(savedIds)) followedIds = new Set(savedIds);

    const savedAuto = await DataStore.get<boolean>(AUTO_FOLLOW_KEY);
    if (typeof savedAuto === "boolean") autoFollowVoice = savedAuto;
}

async function saveState() {
    await DataStore.set(FOLLOWED_KEY, Array.from(followedIds));
    await DataStore.set(AUTO_FOLLOW_KEY, autoFollowVoice);
}

function notify(message: string) {
    try {
        showNotice(message, "Dismiss", () => {});
    } catch {
        console.info("[FollowUser]", message);
    }
}

function getCurrentUserId(): string | undefined {
    try {
        return UserStore?.getCurrentUser?.()?.id;
    } catch {
        return undefined;
    }
}

function getUserVoiceChannelId(userId: string): string | null {
    try {
        return VoiceStateStore?.getVoiceStateForUser?.(userId)?.channelId ?? null;
    } catch {
        return null;
    }
}

function jumpToVoiceChannel(channelId: string, reason?: string) {
    const now = Date.now();
    if (now - lastJumpAt < 2000) return;

    const myId = getCurrentUserId();
    const myChannelId = myId ? getUserVoiceChannelId(myId) : null;
    if (myChannelId === channelId) return;

    try {
        ChannelActions?.selectVoiceChannel?.(channelId);
        lastJumpAt = now;
        if (reason) notify(reason);
    } catch {
        notify("Could not join voice channel.");
    }
}

async function toggleFollow(userId: string, username?: string) {
    if (followedIds.has(userId)) {
        followedIds.delete(userId);
        await saveState();
        notify(`Unfollowed ${username ?? userId}.`);
    } else {
        followedIds.add(userId);
        await saveState();
        notify(`Following ${username ?? userId}.`);

        const ch = getUserVoiceChannelId(userId);
        if (ch && autoFollowVoice) {
            jumpToVoiceChannel(ch, `Joined ${username ?? "user"}'s voice channel.`);
        }
    }
}

async function toggleAutoFollow() {
    autoFollowVoice = !autoFollowVoice;
    await saveState();
    notify(`Auto-follow voice: ${autoFollowVoice ? "ON" : "OFF"}.`);
}

function jumpToUserVoice(userId: string, username?: string) {
    const channelId = getUserVoiceChannelId(userId);
    if (!channelId) {
        notify("User is not in a voice channel.");
        return;
    }
    jumpToVoiceChannel(channelId, `Joined ${username ?? "user"}'s voice channel.`);
}

const userContextPatch: NavContextMenuPatchCallback = (children, props) => {
    const user = props?.user as { id?: string; username?: string; bot?: boolean; } | undefined;
    if (!user?.id || user.bot || !Array.isArray(children)) return;

    const myId = getCurrentUserId();
    if (user.id === myId) return;

    const isFollowing = followedIds.has(user.id);
    const voiceChannelId = getUserVoiceChannelId(user.id);

    const items = [
        <Menu.MenuItem
            key="vc-follow-toggle"
            id="vc-follow-user"
            label={isFollowing ? "Unfollow User" : "Follow User"}
            action={() => void toggleFollow(user.id!, user.username)}
        />,
        <Menu.MenuCheckboxItem
            key="vc-auto-follow-voice"
            id="vc-auto-follow-voice"
            label="Auto-Follow Voice"
            checked={autoFollowVoice}
            action={() => void toggleAutoFollow()}
        />
    ];

    if (voiceChannelId) {
        items.push(
            <Menu.MenuItem
                key="vc-follow-jump"
                id="vc-jump-voice"
                label="Jump to Voice"
                action={() => jumpToUserVoice(user.id!, user.username)}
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
    description: "Follows users locally and auto-follows their voice channel moves.",
    authors: [{ name: "joji", id: 0n }],
    contextMenus: {
        "user-context": userContextPatch
    },
    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: Array<{ userId: string; channelId?: string | null; }>; }) {
            const myId = getCurrentUserId();

            for (const vs of voiceStates ?? []) {
                if (!vs?.userId || vs.userId === myId || !followedIds.has(vs.userId)) continue;

                const currentChannel = getUserVoiceChannelId(vs.userId) ?? vs.channelId ?? null;
                const prevChannel = lastChannelByUser.get(vs.userId) ?? null;

                if (currentChannel && currentChannel !== prevChannel) {
                    if (autoFollowVoice) {
                        jumpToVoiceChannel(currentChannel, "Auto-followed user to voice channel.");
                    } else {
                        notify("Followed user moved to a voice channel.");
                    }
                }

                lastChannelByUser.set(vs.userId, currentChannel);
            }
        }
    },
    async start() {
        await loadState();
    }
});
