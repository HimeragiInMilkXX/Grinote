/** Pages between sign-in and the app: /verify, /welcome, /reset-password. */
export default function GateLayout( { children }: LayoutProps<"/"> ) {
	return (
		<main className="flex min-h-screen items-center justify-center px-4 py-8">
			{children}
		</main>
	);
}
