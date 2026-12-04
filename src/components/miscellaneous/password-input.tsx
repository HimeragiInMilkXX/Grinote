"use client"

import { useState } from "react";
import { Input } from "../ui/input"
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

const PasswordInput = ( { className, ...props }: React.ComponentProps<"input"> ) => {

    const [ viewing, setViewing ] = useState<boolean>(false);

    return (

        <div className="relative">

            <Input {...props} className={cn( className, "pr-11" )} type={viewing ? 'text' : 'password'} />

            <button
                type="button"
                onClick={() => setViewing( v => !v )}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-0.5 opacity-50 hover:opacity-80 focus-visible:outline-2"
                aria-label={ viewing ? "パスワードを隠す" : "パスワードを表示" }
            >
                { viewing ? <EyeOff size={20}/> : <Eye size={20}/> }
            </button>

        </div>

    )
}

export default PasswordInput
