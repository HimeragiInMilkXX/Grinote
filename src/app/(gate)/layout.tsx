/** Pages between sign-in and the app: /verify, /welcome, /reset-password. Each draws its own frame (`AuthPage`). */
export default function GateLayout( { children }: LayoutProps<"/"> ) {
	return <>{children}</>;
}
