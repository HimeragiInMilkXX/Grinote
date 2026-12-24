"use client";

import { useEffect } from "react";

/**
 * Replaces the root layout when it fails, so it brings its own <html> and self-contained inline styles
 * matching Figma `Page / System / Error` (2246:7555) without relying on globals.css.
 */
export default function GlobalError( { error, reset }: { error: Error & { digest?: string }; reset: () => void } ) {

    useEffect( () => {

        console.error( error );

    }, [ error ] );

    return (
        <html lang="ja">
            <body
                style={{
                    margin: 0,
                    minHeight: "100dvh",
                    backgroundColor: "#71385f",
                    color: "#ffffff",
                    fontFamily: '"Noto Sans JP", system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
                    position: "relative",
                    overflow: "hidden",
                }}
            >
                <div aria-hidden style={{ position: "fixed", inset: 0, zIndex: 0, pointerEvents: "none", overflow: "hidden" }}>
                    {/* eslint-disable @next/next/no-img-element */}
                    <img src="/shell/background/trapezium-left.svg" alt="" style={{ position: "absolute", top: 0, bottom: 0, right: 0, left: "21.2%", width: "78.8%", height: "100%", objectFit: "cover" }} />
                    <img src="/shell/background/trapezium-mid.svg" alt="" style={{ position: "absolute", top: 0, bottom: 0, right: 0, left: "34.84%", width: "65.16%", height: "100%", objectFit: "cover" }} />
                    <img src="/shell/background/trapezium-right.svg" alt="" style={{ position: "absolute", top: 0, bottom: 0, right: 0, left: "48.8%", width: "51.2%", height: "100%", objectFit: "cover" }} />
                    {/* eslint-enable @next/next/no-img-element */}
                </div>

                <a
                    href="/"
                    aria-label="Grinote サイトトップ"
                    style={{
                        position: "fixed",
                        top: "clamp(16px, 5.93vh, 64px)",
                        left: "clamp(16px, 4.22vw, 81px)",
                        zIndex: 10,
                        width: "clamp(36px, 3.125vw, 60px)",
                        display: "block",
                    }}
                >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/shell/nav/logo.svg" alt="" style={{ display: "block", width: "100%", height: "auto" }} />
                </a>

                <main
                    style={{
                        position: "relative",
                        zIndex: 5,
                        minHeight: "100dvh",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        padding: "96px clamp(24px, 4.22vw, 81px)",
                        boxSizing: "border-box",
                    }}
                >
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-end",
                            gap: "clamp(20px, 1.46vw, 28px)",
                            maxWidth: 600,
                            textAlign: "right",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 16 }}>
                            <svg aria-hidden width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#ff5656" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "clamp(32px, 2.5vw, 48px)", height: "clamp(32px, 2.5vw, 48px)", flexShrink: 0 }}>
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                            <h1 style={{ margin: 0, fontSize: "clamp(28px, 2.5vw, 48px)", fontWeight: 500, lineHeight: 1.25 }}>
                                問題が発生しました
                            </h1>
                        </div>

                        <div style={{ fontSize: "clamp(14px, 0.94vw, 18px)", lineHeight: 1.6, color: "rgba(255, 255, 255, 0.85)" }}>
                            <p style={{ margin: 0 }}>しばらくしてからもう一度お試しください</p>
                            <p style={{ margin: 0 }}>解決しない場合はページを再読み込みしてください</p>
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "clamp(12px, 1.04vw, 20px)" }}>
                            <button
                                type="button"
                                onClick={() => window.location.assign( "/dashboard" )}
                                style={{
                                    height: "clamp(44px, 2.92vw, 56px)",
                                    minWidth: "clamp(176px, 14.3vw, 275px)",
                                    padding: "0 clamp(20px, 1.67vw, 32px)",
                                    backgroundColor: "#2c1825",
                                    color: "#ffffff",
                                    border: "none",
                                    fontSize: "clamp(16px, 1.25vw, 24px)",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                }}
                            >
                                ダッシュボードへ戻る
                            </button>
                            <button
                                type="button"
                                onClick={reset}
                                style={{
                                    height: "clamp(44px, 2.92vw, 56px)",
                                    minWidth: "clamp(144px, 11.5vw, 220px)",
                                    padding: "0 clamp(20px, 1.67vw, 32px)",
                                    backgroundColor: "#00bd9d",
                                    color: "#ffffff",
                                    border: "none",
                                    fontSize: "clamp(16px, 1.25vw, 24px)",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                }}
                            >
                                もう一度試す
                            </button>
                        </div>
                    </div>
                </main>
            </body>
        </html>
    );

}
