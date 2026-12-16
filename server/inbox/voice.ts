// Voice notes recorded in the browser arrive as WebM/Opus (Chrome) or Ogg/Opus (Firefox). WhatsApp plays voice
// notes as Ogg/Opus, so WebM is rewrapped with ffmpeg when it is installed. Without ffmpeg the recording is sent
// as an audio file instead of a voice note.

import { spawn } from "node:child_process";

let ffmpegAvailable: boolean | null = null;

const hasFfmpeg = (): Promise<boolean> => {
    if (ffmpegAvailable !== null) return Promise.resolve(ffmpegAvailable);
    return new Promise((resolve) => {
        const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-version"], { stdio: "ignore" });
        p.on("error", () => resolve((ffmpegAvailable = false)));
        p.on("close", (code) => resolve((ffmpegAvailable = code === 0)));
    });
};

const toOggOpus = (input: Uint8Array): Promise<Uint8Array | null> =>
    new Promise((resolve) => {
        const p = spawn(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", "pipe:0", "-vn", "-c:a", "libopus", "-b:a", "32k", "-ac", "1", "-ar", "48000", "-f", "ogg", "pipe:1"]);
        const chunks: Buffer[] = [];
        p.stdout.on("data", (c: Buffer) => chunks.push(c));
        p.on("error", () => resolve(null));
        p.on("close", (code) => resolve(code === 0 && chunks.length ? new Uint8Array(Buffer.concat(chunks)) : null));
        p.stdin.on("error", () => undefined);
        p.stdin.end(Buffer.from(input));
        setTimeout(() => p.kill("SIGKILL"), 30_000);
    });

/** Prepares a browser recording to go out as a WhatsApp voice note. `voice` is false when it can only go as a file. */
export const prepareVoiceNote = async (bytes: Uint8Array, mime: string): Promise<{ bytes: Uint8Array; mime: string; voice: boolean }> => {
    const base = mime.split(";")[0]!.toLowerCase();
    if (base === "audio/ogg") return { bytes, mime: "audio/ogg; codecs=opus", voice: true };
    if (await hasFfmpeg()) {
        const ogg = await toOggOpus(bytes);
        if (ogg) return { bytes: ogg, mime: "audio/ogg; codecs=opus", voice: true };
    }
    return { bytes, mime: base, voice: false };
};
