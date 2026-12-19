import {
    ApplicationCommandInputType,
    ApplicationCommandOptionType,
    findOption,
    sendBotMessage
} from "@api/Commands";
import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { FluxDispatcher, Menu, UserStore } from "@webpack/common";

type RelationshipType = 1 | 3 | 4;

interface FakeUserInput {
    id: string;
    username?: string;
    globalName?: string;
    avatar?: string | null;
}

const settings = definePluginSettings({
    fakeFriends: {
        type: OptionType.STRING,
        description: "Fake friend IDs (comma-separated)",
        default: ""
    },
    fakeIncomingRequests: {
        type: OptionType.STRING,
        description: "Fake incoming friend request IDs (comma-separated)",
        default: ""
    },
    fakeOutgoingRequests: {
        type: OptionType.STRING,
        description: "Fake outgoing friend request IDs (comma-separated)",
        default: ""
    }
});

const localFakeMap = new Map<string, { type: RelationshipType; user: FakeUserInput; }>();

function parseIds(raw: string): string[] {
    return raw.split(",").map(s => s.trim()).filter(Boolean);
}

function saveIdToSetting(
    key: "fakeFriends" | "fakeIncomingRequests" | "fakeOutgoingRequests",
    userId: string,
    add: boolean
) {
    const current = new Set(parseIds(settings.store[key]));
    if (add) current.add(userId);
    else current.delete(userId);
    settings.store[key] = Array.from(current).join(",");
}

function syncSettingsPersistence(userId: string, type: RelationshipType | null) {
    saveIdToSetting("fakeFriends", userId, type === 1);
    saveIdToSetting("fakeIncomingRequests", userId, type === 3);
    saveIdToSetting("fakeOutgoingRequests", userId, type === 4);
}

function ensureUserInStore(input: FakeUserInput) {
    const existing = UserStore.getUser(input.id);
    if (existing) return existing;

    const fakeUser = {
        id: input.id,
        username: input.username ?? `fake_${input.id.slice(-4)}`,
        globalName: input.globalName ?? input.username ?? `Fake User ${input.id.slice(-4)}`,
        discriminator: "0",
        avatar: input.avatar ?? null,
        bot: false,
        system: false,
        flags: 0,
        publicFlags: 0,
        desktop: true,
        mobile: false,
        hasGM: () => false,
        isSystemUser: () => false,
        isVerifiedBot: () => false,
        getAvatarURL: () => input.avatar ?? undefined,
        toString: () => input.username ?? input.id
    };

    FluxDispatcher.dispatch({ type: "USER_UPDATE", user: fakeUser });
    return UserStore.getUser(input.id) ?? fakeUser;
}

function injectFakeRelationship(input: FakeUserInput, type: RelationshipType, persist = true) {
    const user = ensureUserInStore(input);
    localFakeMap.set(input.id, { type, user: input });
    if (persist) syncSettingsPersistence(input.id, type);

    FluxDispatcher.dispatch({
        type: "RELATIONSHIP_ADD",
        relationship: {
            id: input.id,
            type,
            user,
            nickname: null,
            since: new Date().toISOString(),
            isSpamRequest: false,
            originApplicationId: null
        }
    });
}

function removeFakeRelationship(userId: string) {
    localFakeMap.delete(userId);
    syncSettingsPersistence(userId, null);
    FluxDispatcher.dispatch({ type: "RELATIONSHIP_REMOVE", relationship: { id: userId } });
}

function reapplyAllFakeRelationships() {
    for (const [id, entry] of localFakeMap.entries()) {
        injectFakeRelationship({ ...entry.user, id }, entry.type, false);
    }
}

const userContextPatch: NavContextMenuPatchCallback = (
    children,
    { user }: { user?: { id: string; username?: string; globalName?: string; avatar?: string | null; }; }
) => {
    if (!user?.id) return;

    children.push(
        <Menu.MenuGroup label="FakeRelationships">
            <Menu.MenuItem
                id="fake-rel-add-friend"
                label="Fake Friend"
                action={() => injectFakeRelationship({ id: user.id, username: user.username, globalName: user.globalName, avatar: user.avatar }, 1)}
            />
            <Menu.MenuItem
                id="fake-rel-add-incoming"
                label="Fake Friend Request"
                action={() => injectFakeRelationship({ id: user.id, username: user.username, globalName: user.globalName, avatar: user.avatar }, 3)}
            />
            <Menu.MenuItem
                id="fake-rel-add-outgoing"
                label="Fake Outgoing Friend Request"
                action={() => injectFakeRelationship({ id: user.id, username: user.username, globalName: user.globalName, avatar: user.avatar }, 4)}
            />
            <Menu.MenuItem
                id="fake-rel-remove"
                label="Remove Fake Relationship"
                color="danger"
                action={() => removeFakeRelationship(user.id)}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "FakeRelationships",
    description: "Local-only fake friends and friend requests (never sent to the other user).",
    authors: [{ name: "joji", id: 0n }],
    settings,

    contextMenus: {
        "user-context": userContextPatch
    },

    commands: [
        {
            name: "fakefriend",
            description: "Add a local-only fake friend",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "User ID", type: ApplicationCommandOptionType.STRING, required: true },
                { name: "username", description: "Fake username (optional)", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "avatar", description: "Avatar URL (optional)", type: ApplicationCommandOptionType.STRING, required: false }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                const username = findOption<string>(args, "username");
                const avatar = findOption<string>(args, "avatar");
                injectFakeRelationship({ id, username, avatar }, 1);
                sendBotMessage(ctx.channel.id, { content: `Added local fake friend <@${id}>.` });
            }
        },
        {
            name: "fakefriendrequest",
            description: "Add a local-only incoming or outgoing fake friend request",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "User ID", type: ApplicationCommandOptionType.STRING, required: true },
                { name: "direction", description: "incoming or outgoing", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "username", description: "Fake username (optional)", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "avatar", description: "Avatar URL (optional)", type: ApplicationCommandOptionType.STRING, required: false }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                const direction = (findOption(args, "direction", "incoming") || "incoming").toLowerCase();
                const username = findOption<string>(args, "username");
                const avatar = findOption<string>(args, "avatar");
                const type: RelationshipType = direction === "outgoing" ? 4 : 3;
                injectFakeRelationship({ id, username, avatar }, type);
                sendBotMessage(ctx.channel.id, {
                    content: `Added local ${type === 4 ? "outgoing" : "incoming"} fake friend request for <@${id}>.`
                });
            }
        },
        {
            name: "removefake",
            description: "Remove a local fake friend or friend request",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "User ID", type: ApplicationCommandOptionType.STRING, required: true }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                removeFakeRelationship(id);
                sendBotMessage(ctx.channel.id, { content: `Removed local fake relationship for <@${id}>.` });
            }
        }
    ],

    flux: {
        LOAD_RELATIONSHIPS_SUCCESS() {
            setTimeout(() => reapplyAllFakeRelationships(), 100);
        }
    },

    start() {
        setTimeout(() => {
            for (const id of parseIds(settings.store.fakeFriends)) injectFakeRelationship({ id }, 1, false);
            for (const id of parseIds(settings.store.fakeIncomingRequests)) injectFakeRelationship({ id }, 3, false);
            for (const id of parseIds(settings.store.fakeOutgoingRequests)) injectFakeRelationship({ id }, 4, false);
        }, 3000);
    },

    stop() {
        for (const id of Array.from(localFakeMap.keys())) removeFakeRelationship(id);
    }
});
