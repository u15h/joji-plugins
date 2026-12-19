import "./styles.css";

import { addProfileBadge, BadgePosition, ProfileBadge, removeProfileBadge } from "@api/Badges";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

const BODY_CLASS = "joji-starfield-active";
const CANVAS_ID = "joji-starfield-canvas";

const settings = definePluginSettings({
    badgeUserId: {
        type: OptionType.STRING,
        description: "Discord User ID to show the joji star badge on",
        default: ""
    },
    badgeImage: {
        type: OptionType.STRING,
        description: "Direct URL for the star badge image (PNG/SVG/WebP)",
        default: "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/72x72/2b50.png"
    },
    starCount: {
        type: OptionType.NUMBER,
        description: "Number of background stars",
        default: 140
    }
});

let rafId: number | null = null;
let activeBadge: ProfileBadge | null = null;

function mountStarfield() {
    removeStarfield();

    const canvas = document.createElement("canvas");
    canvas.id = CANVAS_ID;
    document.body.prepend(canvas);
    document.body.classList.add(BODY_CLASS);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const count = Math.max(30, Math.min(400, Number(settings.store.starCount) || 140));
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.8 + 0.4,
        alpha: Math.random(),
        speed: (Math.random() * 0.015 + 0.004) * (Math.random() > 0.5 ? 1 : -1),
        driftY: Math.random() * 0.18 + 0.04
    }));

    const onResize = () => {
        if (!document.getElementById(CANVAS_ID)) return;
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);

    const render = () => {
        ctx.clearRect(0, 0, width, height);

        for (const s of stars) {
            s.alpha += s.speed;
            if (s.alpha >= 1) {
                s.alpha = 1;
                s.speed *= -1;
            } else if (s.alpha <= 0.15) {
                s.alpha = 0.15;
                s.speed *= -1;
            }

            s.y -= s.driftY;
            if (s.y < -4) {
                s.y = height + 4;
                s.x = Math.random() * width;
            }

            ctx.beginPath();
            ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(235, 240, 255, ${s.alpha.toFixed(3)})`;
            ctx.fill();
        }

        rafId = requestAnimationFrame(render);
    };

    render();
    (canvas as any)._jojiCleanup = () => window.removeEventListener("resize", onResize);
}

function removeStarfield() {
    if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
    }
    document.body.classList.remove(BODY_CLASS);
    const existing = document.getElementById(CANVAS_ID) as any;
    if (existing?._jojiCleanup) existing._jojiCleanup();
    existing?.remove();
}

function mountBadge() {
    removeBadge();
    const targetId = (settings.store.badgeUserId || "").trim();
    const image = (settings.store.badgeImage || "").trim();
    if (!targetId || !image) return;

    const badge: ProfileBadge = {
        description: "joji star",
        image,
        position: BadgePosition.START,
        shouldShow: ({ userId }) => userId === targetId,
        props: {
            style: {
                borderRadius: "50%",
                transform: "scale(0.92)"
            }
        }
    };

    addProfileBadge(badge);
    activeBadge = badge;
}

function removeBadge() {
    if (activeBadge) {
        removeProfileBadge(activeBadge);
        activeBadge = null;
    }
}

export default definePlugin({
    name: "joji",
    description: "Animated starfield Discord background + custom star profile badge",
    authors: [{ name: "joji", id: 0n }],
    settings,
    start() {
        mountStarfield();
        mountBadge();
    },
    stop() {
        removeStarfield();
        removeBadge();
    }
});
