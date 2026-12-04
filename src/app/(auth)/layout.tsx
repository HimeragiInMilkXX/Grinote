export default function AuthLayout({ children }: LayoutProps<"/">) {
	return (
		<main className="flex min-h-screen items-center justify-center px-4 py-8">
            {children}
        </main>
	);
}