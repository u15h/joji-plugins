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

const userContextPatch: NavContextMenuPatchCallback = (children, props) => {
    const user = props?.user as { id?: string; bot?: boolean; } | undefined;
    if (!user?.id || user.bot || !Array.isArray(children)) return;

    let isFollowing = false;
    try {
        isFollowing = RelationshipStore?.getRelationshipType?.(user.id) === 5;
    } catch {
        isFollowing = false;
    }

    const item = (
        <Menu.MenuGroup label="Follow">
            <Menu.MenuItem
                id="vc-follow-user"
                label={isFollowing ? "Unfollow User" : "Follow User"}
                action={() => (isFollowing ? unfollowUser(user.id!) : followUser(user.id!))}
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
    description: "Adds a Follow/Unfollow User option to the user context menu.",
    authors: [{ name: "joji", id: 0n }],
    contextMenus: {
        "user-context": userContextPatch
    }
});
