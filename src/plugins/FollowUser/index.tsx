import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { DataStore } from "@api/index";
import { showNotice } from "@api/Notices";
import definePlugin from "@utils/types";
import { Menu } from "@webpack/common";

const STORAGE_KEY = "FollowUser_followedIds";
let followedIds = new Set<string>();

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
        notify(`Following ${username ?? userId} locally.`);
    }
}

const userContextPatch: NavContextMenuPatchCallback = (children, props) => {
    const user = props?.user as { id?: string; username?: string; bot?: boolean; } | undefined;
    if (!user?.id || user.bot || !Array.isArray(children)) return;

    const isFollowing = followedIds.has(user.id);
    const item = (
        <Menu.MenuGroup label="Follow">
            <Menu.MenuItem
                id="vc-follow-user"
                label={isFollowing ? "Unfollow User" : "Follow User"}
                action={() => void toggleFollow(user.id!, user.username)}
            />
        </Menu.MenuGroup>
    );

    const targetIndex = children.findIndex(c => c?.props?.navId === "user-profile" || c?.key === "user-profile");
    if (targetIndex !== -1 && Array.isArray(children[targetIndex]?.props?.children)) {
        children[targetIndex].props.children.push(item);
    } else {
        children.push(item);
    }
};

export default definePlugin({
    name: "FollowUser",
    description: "Locally follows/unfollows users from the user context menu.",
    authors: [{ name: "joji", id: 0n }],
    contextMenus: {
        "user-context": userContextPatch
    },
    async start() {
        await loadFollowed();
    }
});
