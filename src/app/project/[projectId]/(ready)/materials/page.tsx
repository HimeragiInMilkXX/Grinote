import MaterialTabs from "@/components/material/material-tabs"
import { getProject } from "@/lib/projects"

const ProjectPageMaterial = async ( { params }: PageProps<"/project/[projectId]/materials"> ) => {

    const { projectId } = await params;

    // the layout already loaded (and authorised) the project; this only needs its name for the breadcrumb
    const project = await getProject( projectId );

    return <MaterialTabs project_id={projectId} project_name={project.name}/>

}

export default ProjectPageMaterial
