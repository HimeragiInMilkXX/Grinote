import SignupForm from "@/components/auth/signup-form";
import { redirectIfAuthenticated } from "@/utils/redirectIfAuthenticated"

const SignupPage = async ( { searchParams }: PageProps<"/signup"> ) => {

    await redirectIfAuthenticated();

    const { error } = await searchParams;

    return (
        <SignupForm error={error}/>
    )
}

export default SignupPage
