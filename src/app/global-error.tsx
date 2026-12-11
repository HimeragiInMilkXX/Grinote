"use client";

// Replaces the root layout when it fails, so it brings its own <html> and plain styles.
export default function GlobalError( { reset }: { error: Error & { digest?: string }, reset: () => void } ) {

	return (
		<html lang="ja">
			<body style={{ display: "flex", minHeight: "100dvh", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 16, textAlign: "center", fontFamily: "sans-serif" }}>
				<h1 style={{ fontSize: 20, fontWeight: 500 }}>問題が発生しました</h1>
				<p style={{ fontSize: 14, color: "#666" }}>しばらくしてからもう一度お試しください。</p>
				<button onClick={reset} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #ccc", cursor: "pointer" }}>
					もう一度試す
				</button>
			</body>
		</html>
	);

}
