import {
    ApplicationCommandInputType,
    ApplicationCommandOptionType,
    findOption,
    sendBotMessage
} from "@api/Commands";
import { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { findByPropsLazy } from "@webpack";
import { FluxDispatcher, Menu, UserStore } from "@webpack/common";

const RelationshipStore = findByPropsLazy("getRelationships", "isFriend", "getRelationshipType");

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
        description: "قائمة آيديات الأصدقاء الوهميين (مفصولة بفاصلة)",
        default: ""
    },
    fakeIncomingRequests: {
        type: OptionType.STRING,
        description: "قائمة آيديات طلبات الصداقة الواردة الوهمية (مفصولة بفاصلة)",
        default: ""
    },
    fakeOutgoingRequests: {
        type: OptionType.STRING,
        description: "قائمة آيديات طلبات الصداقة الصادرة الوهمية (مفصولة بفاصلة)",
        default: ""
    }
});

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

    FluxDispatcher.dispatch({
        type: "USER_UPDATE",
        user: fakeUser
    });

    return UserStore.getUser(input.id) ?? fakeUser;
}

function dispatchRelationship(input: FakeUserInput, type: RelationshipType) {
    const user = ensureUserInStore(input);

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

    const current = RelationshipStore.getRelationships?.();
    if (current && typeof current === "object") {
        FluxDispatcher.dispatch({
            type: "LOAD_RELATIONSHIPS_SUCCESS",
            relationships: Object.entries(current).map(([id, relType]) => ({
                id,
                type: relType
            }))
        });
    }
}

function removeRelationship(userId: string) {
    FluxDispatcher.dispatch({
        type: "RELATIONSHIP_REMOVE",
        relationship: { id: userId }
    });
}

function parseIds(raw: string): string[] {
    return raw
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
}

const userContextPatch: NavContextMenuPatchCallback = (children, { user }: { user?: { id: string; username?: string; globalName?: string; avatar?: string | null; }; }) => {
    if (!user?.id) return;

    children.push(
        <Menu.MenuGroup label="FakeRelationships">
            <Menu.MenuItem
                id="fake-rel-add-friend"
                label="Add Fake Friend"
                action={() => dispatchRelationship({
                    id: user.id,
                    username: user.username,
                    globalName: user.globalName,
                    avatar: user.avatar
                }, 1)}
            />
            <Menu.MenuItem
                id="fake-rel-add-incoming"
                label="Add Fake Friend Request (Incoming)"
                action={() => dispatchRelationship({
                    id: user.id,
                    username: user.username,
                    globalName: user.globalName,
                    avatar: user.avatar
                }, 3)}
            />
            <Menu.MenuItem
                id="fake-rel-add-outgoing"
                label="Add Fake Friend Request (Outgoing)"
                action={() => dispatchRelationship({
                    id: user.id,
                    username: user.username,
                    globalName: user.globalName,
                    avatar: user.avatar
                }, 4)}
            />
            <Menu.MenuItem
                id="fake-rel-remove"
                label="Remove Fake Relationship"
                color="danger"
                action={() => removeRelationship(user.id)}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "FakeRelationships",
    description: "إضافة أصدقاء وهميين وطلبات صداقة واردة/صادرة محلياً على Vesion.",
    authors: [{ name: "joji", id: 0n }],
    settings,

    contextMenus: {
        "user-context": userContextPatch
    },

    commands: [
        {
            name: "fakefriend",
            description: "إضافة صديق وهمي (حتى لو غير موجود في الكاش)",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "آيدي المستخدم", type: ApplicationCommandOptionType.STRING, required: true },
                { name: "username", description: "اسم مستخدم وهمي (اختياري)", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "avatar", description: "رابط صورة (اختياري)", type: ApplicationCommandOptionType.STRING, required: false }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                const username = findOption<string>(args, "username");
                const avatar = findOption<string>(args, "avatar");
                dispatchRelationship({ id, username, avatar }, 1);
                sendBotMessage(ctx.channel.id, { content: `تمت إضافة <@${id}> كصديق وهمي.` });
            }
        },
        {
            name: "fakerequest",
            description: "إضافة طلب صداقة وهمي (incoming أو outgoing)",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "آيدي المستخدم", type: ApplicationCommandOptionType.STRING, required: true },
                { name: "direction", description: "incoming (وارد) أو outgoing (صادر)", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "username", description: "اسم مستخدم وهمي (اختياري)", type: ApplicationCommandOptionType.STRING, required: false },
                { name: "avatar", description: "رابط صورة (اختياري)", type: ApplicationCommandOptionType.STRING, required: false }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                const direction = (findOption(args, "direction", "incoming") || "incoming").toLowerCase();
                const username = findOption<string>(args, "username");
                const avatar = findOption<string>(args, "avatar");
                const type: RelationshipType = direction === "outgoing" ? 4 : 3;

                dispatchRelationship({ id, username, avatar }, type);
                sendBotMessage(ctx.channel.id, {
                    content: `تمت إضافة طلب صداقة وهمي (${type === 4 ? "صادر" : "وارد"}) مع <@${id}>.`
                });
            }
        },
        {
            name: "removefake",
            description: "إزالة صديق أو طلب صداقة وهمي",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [
                { name: "userid", description: "آيدي المستخدم", type: ApplicationCommandOptionType.STRING, required: true }
            ],
            execute: (args, ctx) => {
                const id = findOption(args, "userid", "").trim();
                removeRelationship(id);
                sendBotMessage(ctx.channel.id, { content: `تمت إزالة العلاقة الوهمية مع <@${id}>.` });
            }
        }
    ],

    start() {
        setTimeout(() => {
            for (const id of parseIds(settings.store.fakeFriends)) dispatchRelationship({ id }, 1);
            for (const id of parseIds(settings.store.fakeIncomingRequests)) dispatchRelationship({ id }, 3);
            for (const id of parseIds(settings.store.fakeOutgoingRequests)) dispatchRelationship({ id }, 4);
        }, 3000);
    },

    stop() {
        const ids = [
            ...parseIds(settings.store.fakeFriends),
            ...parseIds(settings.store.fakeIncomingRequests),
            ...parseIds(settings.store.fakeOutgoingRequests)
        ];
        for (const id of ids) removeRelationship(id);
    }
});
