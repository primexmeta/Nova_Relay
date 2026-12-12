import { MessageMedia } from "whatsapp-web.js";
import { fetchBytes } from "./safeFetch";

/**
 * Replaces MessageMedia.fromUrl for URLs a customer supplied (a template's media URL, a command, an API call): the download
 * goes through safeFetch, so it can never be pointed at the server's own network, and is size-capped.
 */
export const mediaFromUrl = async (url: string): Promise<MessageMedia> => {
    const { bytes, mimetype, filename } = await fetchBytes(url);
    return new MessageMedia(mimetype, Buffer.from(bytes).toString("base64"), filename ?? undefined);
};
