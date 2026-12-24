"use server"

import { NewProjectInformation } from "@/atoms/new_project_atom";
import { createActionClient } from "@/utils/supabase/actions";
import { z } from "zod";
import { format } from "date-fns";
import { isProjectColor, normalizeProjectColor } from "@/lib/projects/colors";

export async function createNewProject( data: NewProjectInformation, work_days: number[], daily_time_goal: string, requestId: string ) {

    if (!z.string().uuid().safeParse(requestId).success) throw new Error("プロジェクトを作成できませんでした。もう一度お試しください。");
    const supabase = await createActionClient();

    const { data: { user } } = await supabase.auth.getUser();

    if( !user ) {
        throw new Error( "ログインしていません。ログインし直してください。" );
    }

    if( !isProjectColor( data.color ) ) throw new Error( "プロジェクトのカラーが正しくありません。" );

    const { data: projectId, error } = await supabase.rpc( "create_roadmap_project", {
        p_project: {
            ...data,
            color: normalizeProjectColor( data.color ),
            achieve_date_goal: format( data.achieve_date_goal, "yyyy-MM-dd" ),
            work_days,
            daily_time_goal,
        },
        p_request_id: requestId,
    } );
    if( error ) throw error;
    return { id: projectId as string };

}
