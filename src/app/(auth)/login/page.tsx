import LoginForm from "@/components/auth/login-form"
import { redirectIfAuthenticated } from "@/utils/redirectIfAuthenticated"

const LoginPage = async ( { searchParams }: PageProps<"/login"> ) => {

    await redirectIfAuthenticated();

    const { error } = await searchParams;

    return (
        <LoginForm error={error}/>
    )
}

export default LoginPage
