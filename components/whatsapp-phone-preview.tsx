"use client"

import { useState, useEffect } from "react"
import { Wifi, Battery, Signal } from "lucide-react"
import type { TemplateType } from "@/lib/templates/message-types"
import { TemplateItemBubble } from "./templates/template-item-bubble"

type WhatsAppPreviewProps = {
    message: string
    mediaUrl?: string | null
    senderName?: string
    /** a poll, event, location or contact card sent after the message */
    item?: { type: TemplateType; payload: Record<string, unknown> } | null
}

const fillSample = (text: string) =>
    text
        .replace(/\{\{name\}\}/gi, "John")
        .replace(/\{\{company_name\}\}/gi, "Acme Inc")
        .replace(/\{\{phone_number\}\}/gi, "+1234567890")
        .replace(/\{\{first_name\}\}/gi, "John")
        .replace(/\{\{last_name\}\}/gi, "Doe")

export function WhatsAppPhonePreview({ message, mediaUrl, senderName = "Nova Relay", item }: WhatsAppPreviewProps) {
    const [currentTime, setCurrentTime] = useState("")
    const [messageTime, setMessageTime] = useState("")

    useEffect(() => {
        const updateTime = () => {
            const now = new Date()
            setCurrentTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }))
            setMessageTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase())
        }
        updateTime()
        const interval = setInterval(updateTime, 60000)
        return () => clearInterval(interval)
    }, [])

    // Process message for preview (replace placeholders with sample data)
    const processedMessage = fillSample(message)
    const special = item && item.type !== "text" ? item : null

    const isImageUrl = mediaUrl && mediaUrl.match(/\.(jpg|jpeg|png|gif|webp)$/i)

    return (
        <div className="relative">
            {/* Phone Frame */}
            <div className="relative mx-auto w-[320px] h-[640px] bg-gray-900 rounded-[3rem] p-2 shadow-2xl">
                {/* Screen */}
                <div className="w-full h-full bg-black rounded-[2.5rem] overflow-hidden relative">
                    {/* Notch */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-28 h-7 bg-black rounded-b-2xl z-20"></div>

                    {/* Status Bar */}
                    <div className="absolute top-0 left-0 right-0 h-10 bg-[#075E54] flex items-center justify-between px-6 pt-1.5 z-10">
                        <span className="text-white text-xs font-medium">{currentTime}</span>
                        <div className="flex items-center gap-1.5">
                            <Signal className="h-3.5 w-3.5 text-white" />
                            <Wifi className="h-3.5 w-3.5 text-white" />
                            <Battery className="h-4 w-4 text-white" />
                        </div>
                    </div>

                    {/* WhatsApp Header */}
                    <div className="absolute top-10 left-0 right-0 h-16 bg-[#075E54] flex items-center gap-3 px-4 z-10">
                        <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center text-gray-600 font-bold">
                            {senderName.charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1">
                            <p className="text-white font-medium">{senderName}</p>
                            <p className="text-white/70 text-xs">online</p>
                        </div>
                    </div>

                    {/* Chat Background */}
                    <div
                        className="absolute top-[104px] left-0 right-0 bottom-16 overflow-y-auto"
                        style={{
                            backgroundColor: '#ECE5DD',
                            backgroundImage: `url("data:image/svg+xml,%3Csvg width='100' height='100' viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M20 20 L30 10 M40 40 L50 30 M60 20 L70 10 M80 40 L90 30 M20 60 L30 50 M40 80 L50 70 M60 60 L70 50 M80 80 L90 70 M10 40 L20 30 M30 60 L40 50 M50 80 L60 70 M70 100 L80 90' stroke='rgba(0,0,0,0.03)' fill='none' stroke-width='1'/%3E%3C/svg%3E")`,
                        }}
                    >
                        <div className="p-4 space-y-3">
                            {/* Date divider */}
                            <div className="flex justify-center">
                                <div className="bg-white/80 px-3 py-1 rounded-lg text-[10px] text-gray-500 shadow-sm">
                                    Today
                                </div>
                            </div>

                            {/* Encryption notice - above message */}
                            <div className="flex justify-center">
                                <div className="bg-[#FFF5C4] px-3 py-1 rounded-lg text-[10px] text-gray-600 shadow-sm">
                                    🔒 Messages are end-to-end encrypted
                                </div>
                            </div>

                            {/* Message Bubble (with a poll / event / card the text is optional and goes first) */}
                            {(!special || processedMessage) && (
                            <div className="flex justify-start">
                                <div className="relative max-w-[85%] bg-white rounded-lg rounded-tl-none shadow-sm overflow-hidden">
                                    {/* Media Preview */}
                                    {mediaUrl && (
                                        <div className="bg-gray-100">
                                            {isImageUrl ? (
                                                // eslint-disable-next-line @next/next/no-img-element -- any URL the user typed; next/image needs known hosts
                                                <img
                                                    src={mediaUrl}
                                                    alt="Media"
                                                    className="w-full h-48 object-cover"
                                                    onError={(e) => {
                                                        e.currentTarget.style.display = 'none'
                                                    }}
                                                />
                                            ) : (
                                                <div className="h-16 flex items-center justify-center gap-2 px-3 bg-gradient-to-r from-[#25D366]/10 to-[#128C7E]/10">
                                                    <div className="h-9 w-9 rounded-lg bg-[#25D366] flex items-center justify-center">
                                                        <span className="text-white text-xs font-bold">DOC</span>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-gray-800 truncate">Document</p>
                                                        <p className="text-xs text-gray-500">Tap to download</p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Message Text - only show if there's actual text OR no media */}
                                    {(processedMessage || !mediaUrl) && (
                                        <div className="p-3 pb-4">
                                            <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                                {processedMessage || (mediaUrl ? '' : 'Type a message to see preview...')}
                                            </p>
                                            {/* Time & Read Receipt */}
                                            <div className="flex items-center justify-end gap-1 mt-1.5">
                                                <span className="text-xs text-gray-400">{messageTime}</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* Time overlay for media-only messages */}
                                    {mediaUrl && !processedMessage && (
                                        <div className="absolute bottom-1 right-2 flex items-center gap-1 bg-black/40 px-1.5 py-0.5 rounded">
                                            <span className="text-[10px] text-white">{messageTime}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                            )}

                            {special && (
                                <div className="flex justify-start">
                                    <div className="relative max-w-[85%] bg-white rounded-lg rounded-tl-none shadow-sm overflow-hidden">
                                        <TemplateItemBubble type={special.type} payload={special.payload} time={messageTime} fill={fillSample} />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Input Area */}
                    <div className="absolute bottom-0 left-0 right-0 h-16 bg-[#F0F0F0] flex items-center gap-2 px-3">
                        <div className="flex-1 bg-white rounded-full h-11 flex items-center px-4">
                            <span className="text-gray-400 text-sm">Type a message</span>
                        </div>
                        <div className="h-11 w-11 rounded-full bg-[#25D366] flex items-center justify-center">
                            <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                            </svg>
                        </div>
                    </div>
                </div>
            </div>

            {/* Preview Label */}
            <div className="text-center mt-4">
                <p className="text-xs font-medium text-muted-foreground">Live Message Preview</p>
                <p className="text-[10px] text-muted-foreground/70">Placeholders replaced with sample data</p>
            </div>
        </div>
    )
}
