import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { showNotice } from "@api/Notices";
import definePlugin from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { Menu, RestAPI } from "@webpack/common";

const RelationshipStore = findByPropsLazy("getRelationships", "getRelationshipType");

function notify(message: string) {
    try {
        showNotice(message, "Dismiss", () => {});
    } catch {
        console.info("[FollowUser]", message);
    }
}

async function followUser(userId: string) {
    try {
        await RestAPI.put({
            url: `/users/@me/relationships/${userId}`,
            body: { type: 5 }
        });
        notify("Follow request sent.");
    } catch (err: any) {
        notify(`Follow failed (${err?.status ?? "unsupported"}).`);
    }
}

async function unfollowUser(userId: string) {
    try {
        await RestAPI.del({ url: `/users/@me/relationships/${userId}` });
        notify("Unfollowed user.");
    } catch (err: any) {
        notify(`Unfollow failed (${err?.status ?? "unsupported"}).`);
    }
}

const userContextPatch: NavContextMenuPatchCallback = (children, { user }: { user?: { id: string; bot?: boolean; }; }) => {
    if (!user?.id || user.bot) return;

    const isFollowing = RelationshipStore.getRelationshipType?.(user.id) === 5;
    children.push(
        <Menu.MenuGroup label="Follow">
            <Menu.MenuItem
                id="vc-follow-user"
                label={isFollowing ? "Unfollow User" : "Follow User"}
                action={() => (isFollowing ? unfollowUser(user.id) : followUser(user.id))}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "FollowUser",
    description: "Adds a Follow/Unfollow User option to the user context menu.",
    authors: [{ name: "joji", id: 0n }],
    contextMenus: {
        "user-context": userContextPatch
    }
});
