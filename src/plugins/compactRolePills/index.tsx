import "./styles.css";

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

const CLASS_NAME = "compact-role-pills";

const settings = definePluginSettings({
    maxWidthPx: {
        type: OptionType.NUMBER,
        description: "Max width for role pills in px",
        default: 120
    }
});

function applyStyle() {
    document.documentElement.style.setProperty("--compact-role-max-w", `${settings.store.maxWidthPx}px`);
    document.body?.classList.add(CLASS_NAME);
}

export default definePlugin({
    name: "CompactRolePills",
    description: "Makes profile role pills more compact",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        applyStyle();
    },
    stop() {
        document.body?.classList.remove(CLASS_NAME);
    }
});
