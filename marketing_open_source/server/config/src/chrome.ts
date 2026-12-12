import { existsSync } from "fs";
import * as path from "path";

/**
 * Browser for whatsapp-web.js. The compiled worker binary doesn't ship one, so use
 * CHROME_PATH when set, otherwise the first installed Chrome / Edge / Chromium found
 * in the usual places. Returns undefined to let puppeteer use its own download.
 */
export const resolveChromePath = (): string | undefined => {
    const fromEnv = process.env.CHROME_PATH?.trim();
    if (fromEnv) return fromEnv;

    const candidates: string[] = [];
    if (process.platform === "win32") {
        const roots = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean) as string[];
        for (const root of roots) {
            candidates.push(
                path.join(root, "Google", "Chrome", "Application", "chrome.exe"),
                path.join(root, "Microsoft", "Edge", "Application", "msedge.exe"),
                path.join(root, "Chromium", "Application", "chrome.exe"),
            );
        }
    } else if (process.platform === "darwin") {
        candidates.push(
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        );
    } else {
        candidates.push(
            "/usr/bin/chromium",
            "/usr/bin/chromium-browser",
            "/usr/bin/google-chrome",
            "/usr/bin/google-chrome-stable",
            "/usr/bin/microsoft-edge",
            "/snap/bin/chromium",
        );
    }
    return candidates.find((p) => existsSync(p));
};
