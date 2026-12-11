"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage( { error, reset }: { error: Error & { digest?: string }, reset: () => void } ) {

	useEffect( () => {

		console.error( error );

	}, [ error ] );

	return (
		<div className="flex h-dvh w-full flex-col items-center justify-center gap-4 px-4 text-center">
			<h1 className="text-xl font-medium">問題が発生しました</h1>
			<p className="text-sm text-muted-foreground">しばらくしてからもう一度お試しください。解決しない場合はページを再読み込みしてください。</p>
			<div className="flex gap-2">
				<Button onClick={reset}> もう一度試す </Button>
				<Button variant="outline" onClick={ () => window.location.assign( "/dashboard" ) }> ダッシュボードへ戻る </Button>
			</div>
		</div>
	);

}
