import type { Metadata } from "next";
import { Noto_Sans_JP } from "next/font/google";
import "./globals.css";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import LoadingOverlay from "@/components/miscellaneous/loading-overlay";
import ConfirmDialogHost from "@/components/miscellaneous/confirm-dialog";
import ZodLocale from "@/components/miscellaneous/zod-locale";
import "@/lib/zod-locale";

const notoSansJP = Noto_Sans_JP({
	subsets: ["latin"],
});

export const metadata: Metadata = {
	title: "Grinote - MVP",
	description: "目標達成を支える目標管理アプリ Grinote（MVP版）",
	icons: ['/logo.svg']
};

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html
			lang="ja"
			className={`${notoSansJP.className} dark h-full antialiased`}
		>
			<body className="min-h-full flex flex-col relative">
				<ZodLocale/>
				<LoadingOverlay/>
				<TooltipProvider>{children}</TooltipProvider>
				<Toaster/>
					<ConfirmDialogHost/>
			</body>
		</html>
	);
}
