import { expect, test } from "vitest"
import { looksLikeBase64, messageText } from "./message-text"

const thumb = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgo"

test("a photo without a caption has no text, not its base64 thumbnail", () => {
    expect(messageText({ type: "image", hasMedia: true, body: thumb })).toBeNull()
    expect(messageText({ type: "image", hasMedia: true, body: thumb, _data: { caption: "Our menu" } })).toBe("Our menu")
})

test("ordinary text is kept, even a long word", () => {
    expect(messageText({ type: "chat", body: "Hello there" })).toBe("Hello there")
    expect(messageText({ type: "chat", body: thumb })).toBe(thumb)
    expect(messageText({ type: "chat", body: "" })).toBeNull()
    expect(looksLikeBase64("https://example.com/a")).toBe(false)
})
