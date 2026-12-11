import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {

	return (
		<div className="flex h-dvh w-full flex-col items-center justify-center gap-4 px-4 text-center">
			<p className="text-5xl font-semibold text-muted-foreground">404</p>
			<h1 className="text-xl font-medium">ページが見つかりません</h1>
			<p className="text-sm text-muted-foreground">URLが間違っているか、ページが移動または削除された可能性があります。</p>
			<Link href="/dashboard" className={buttonVariants({ variant: "default" })}>
				ダッシュボードへ戻る
			</Link>
		</div>
	);

}
