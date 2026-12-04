import MaterialTabs from "@/components/material/material-tabs"

const ProjectPageMaterial = async ( { params }: PageProps<"/project/[projectId]/materials"> ) => {

    const { projectId } = await params;

    return (

        <div className="h-dvh w-full pl-(--nav-gutter) pr-2">
            <MaterialTabs project_id={projectId}/>
        </div>

    )

}

export default ProjectPageMaterial
