import { existsSync } from "fs";
import { createRequire } from "module";
import * as path from "path";
import { log } from "./logger";

/**
 * Chrome for whatsapp-web.js, in this order:
 *   1. CHROME_PATH, when set
 *   2. the Chrome puppeteer downloaded during `npm install` (its version matches puppeteer)
 *   3. an installed Chrome / Edge / Chromium, if puppeteer's download is missing
 * Returns undefined (after one log line) when none is found.
 */
export const resolveChromePath = (): string | undefined => {
    const first = chromePaths()[0];
    if (!first) log.error('No Chrome found for WhatsApp. Run "npx puppeteer browsers install chrome" or set CHROME_PATH in .env.local.');
    return first;
};

/**
 * Every Chrome worth trying, best first. CHROME_PATH, when set, is the only one: the owner chose it.
 * Otherwise puppeteer's download, then the browsers installed on this machine, so a download that
 * will not start (macOS can kill an unsigned or quarantined copy on launch) is not the end of it.
 */
export const chromePaths = (): string[] => {
    const fromEnv = process.env.CHROME_PATH?.trim();
    if (fromEnv) return [fromEnv];
    const all = [puppeteerChromePath(), ...installedChromePaths()].filter((p): p is string => !!p);
    return [...new Set(all)];
};

/** The puppeteer whatsapp-web.js itself loads, so the version always matches. */
const puppeteerChromePath = (): string | undefined => {
    try {
        const fromWweb = createRequire(require.resolve("whatsapp-web.js"));
        const puppeteer = fromWweb("puppeteer") as { executablePath: () => string };
        const p = puppeteer.executablePath();
        return p && existsSync(p) ? p : undefined;
    } catch {
        return undefined;
    }
};

const installedChromePaths = (): string[] => {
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
    return candidates.filter((p) => existsSync(p));
};
