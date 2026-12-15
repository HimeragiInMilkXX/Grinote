"use client"

import { Document, Font, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer"
import { exportFileName, messageToExport } from "@/lib/assistant/export-chat"

const FONT = "NotoSansJP"
let registered = false

function registerFonts() {
    if (registered) return
    registered = true
    Font.register({ family: FONT, fonts: [
        { src: "/fonts/NotoSansJP-Regular.otf", fontWeight: 400 },
        { src: "/fonts/NotoSansJP-Bold.otf", fontWeight: 700 },
    ] })
    // Japanese has no spaces: allow a break between any two characters
    Font.registerHyphenationCallback(word => Array.from(word))
}

const styles = StyleSheet.create({
    page: { padding: 40, fontFamily: FONT, fontSize: 10, lineHeight: 1.6 },
    title: { fontSize: 16, fontWeight: 700, marginBottom: 4 },
    meta: { fontSize: 9, color: "#666", marginBottom: 14 },
    message: { marginBottom: 12 },
    role: { fontSize: 9, fontWeight: 700, color: "#444", marginBottom: 2 },
    heading: { fontWeight: 700, marginTop: 4 },
    bullet: { flexDirection: "row", marginLeft: 8 },
    code: { backgroundColor: "#f3f3f3", padding: 4, fontSize: 9 },
    step: { fontSize: 8, color: "#888" },
})

type ChatLike = { role: string; parts?: { type: string; text?: string }[] }

/** Builds the PDF in the browser and downloads it. @react-pdf/renderer is loaded only when this runs. */
export async function downloadChatPdf(messages: ChatLike[], projectName: string) {

    // the Japanese font is a static file in public/fonts; without it the PDF would be unreadable
    const font = await fetch("/fonts/NotoSansJP-Regular.otf", { method: "HEAD" }).catch(() => null)
    if (!font?.ok) throw new Error("font-missing")

    registerFonts()

    const now = new Date()
    const items = messages.map(messageToExport).filter(message => message.role !== "system" && (message.blocks.length || message.steps.length))

    const doc = (
        <Document title="Grinoteアシスタントのチャット">
            <Page size="A4" style={styles.page}>
                <Text style={styles.title}>Grinoteアシスタントのチャット</Text>
                <Text style={styles.meta}>プロジェクト：{projectName}　／　{now.toLocaleString("ja-JP")}</Text>
                {items.map((message, index) => (
                    <View key={index} style={styles.message}>
                        <Text style={styles.role}>{message.role === "user" ? "あなた" : "アシスタント"}</Text>
                        {message.steps.map(step => <Text key={step} style={styles.step}>{step}</Text>)}
                        {message.blocks.map((block, i) => block.kind === "bullet"
                            ? <View key={i} style={styles.bullet}><Text>・</Text><Text style={{ flex: 1 }}>{block.text}</Text></View>
                            : <Text key={i} style={block.kind === "heading" ? styles.heading : block.kind === "code" ? styles.code : undefined}>{block.text}</Text>)}
                    </View>
                ))}
            </Page>
        </Document>
    )

    const blob = await pdf(doc).toBlob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = exportFileName(now)
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)

}
