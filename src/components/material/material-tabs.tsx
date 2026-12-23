'use client'

import { Tabs, TabsContent, TabsList } from "../ui/tabs"
import MaterialListTab from "./material-list-tab";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef } from "react";
import { assistantPageContextAtom } from "@/atoms/assistant_page_context_atom";
import { materialQueueCountAtom, memoUnsavedAtom, NEW_MATERIAL_TAB } from "@/atoms/material_atoms";
import { confirmDialog } from "@/components/miscellaneous/confirm-dialog";
import MaterialItemTab from "./material-item-tab";
import MaterialTabTrigger, { NewMaterialIcon } from "./material-tab-trigger";
import { List } from "lucide-react";
import MaterialCreatePanel, { MaterialCreatePanelHandle } from "./create/material-create-panel";
import TrapeziumPanel, { ProjectScene } from "@/components/layout/trapezium-panel";
import { MaterialTypeIcon } from "./material-ui";
import { MaterialType, materialTypeCaptions } from "@/types/materials";

export const openedMaterialTabsAtom = atom<{ id: number, name: string, type?: MaterialType }[]>([

]);

export const currentMaterialTabAtom = atom<string>("list")

/**
 * Figma `Page / Project / Materials`: the plum panel with the open tab on the left and the bookmark rail on the right
 * (資料一覧, the opened materials; 新しいマテリアル is always pinned at the bottom, the bookmarks above it scroll).
 * The diagonal behind it is only decoration (`TrapeziumPanel`, no content).
 */
const MaterialTabs = ( { project_id, project_name }: { project_id: string, project_name: string }) => {

    const [ openedTabs, setOpenedTabs ] = useAtom(openedMaterialTabsAtom)

    const [ currentTab, setCurrentTab ] = useAtom(currentMaterialTabAtom);

    const createRef = useRef<MaterialCreatePanelHandle | null>( null );
    const queueCount = useAtomValue( materialQueueCountAtom );

    // tell the assistant which material is open
    const setPageContext = useSetAtom( assistantPageContextAtom );

    useEffect( () => {

        const id = Number( currentTab );

        setPageContext( { page: "materials", material_id: Number.isFinite( id ) ? id : undefined } );

    }, [ currentTab, setPageContext ] );

    useEffect( () => () => setPageContext( { page: "other" } ), [ setPageContext ] );

    const unsavedMemoIds = useAtomValue( memoUnsavedAtom );

    const closeTab = async ( id: number ) => {

        if( unsavedMemoIds.includes( id ) && !await confirmDialog( {
            title: "保存されていないメモの変更があります",
            description: "閉じると、メモの編集内容が失われます",
            confirmLabel: "破棄して閉じる",
            cancelLabel: "編集に戻る",
            destructive: true,
        } ) ) return;

        setOpenedTabs( ot => ot.filter( tab => tab.id != id ) );
        setCurrentTab( c => c === String( id ) ? "list" : c )

    }

    const closeNewMaterial = async () => {

        const handle = createRef.current;

        if( handle?.isSaving() ) return;

        if( handle && handle.pendingCount() > 0 && !await confirmDialog( {
            title: "新しいマテリアルの入力を破棄しますか？",
            description: "キューに入っている項目は保存されません",
            confirmLabel: "破棄して閉じる",
            cancelLabel: "入力に戻る",
            destructive: true,
        } ) ) return;

        handle?.reset();
        setCurrentTab( "list" );

    }

    return (
        <ProjectScene>

            <TrapeziumPanel shape="materials" className="z-0"/>

            <Tabs className="absolute top-[5.37dvh] right-[4.2vw] bottom-[5.65dvh] left-[calc(var(--nav-left)+var(--nav-pill)+4vw)] z-10 flex-row gap-0" orientation="vertical" value={currentTab} onValueChange={setCurrentTab}>

                <div className="h-full min-w-0 flex-1">

                    <TabsContent value="list" className="h-full">
                        <MaterialListTab project_id={project_id} project_name={project_name} />
                    </TabsContent>

                    {openedTabs?.map(({ id }) => <MaterialItemTab key={project_id + id} material_id={id} project_id={project_id} project_name={project_name} className="h-full" />)}

                    <TabsContent keepMounted value={NEW_MATERIAL_TAB} className="h-full">
                        <MaterialCreatePanel ref={createRef} project_id={project_id} project_name={project_name}/>
                    </TabsContent>

                </div>

                {/* bookmark rail: 資料一覧 + opened materials scroll, 新しいマテリアル stays at the bottom */}
                <TabsList variant="line" className="relative h-full! w-[clamp(11.5rem,12.9vw,15.5rem)] shrink-0 items-stretch justify-start rounded-none bg-transparent p-0">

                    <div className="absolute inset-x-0 top-[74px] bottom-[122px] flex flex-col gap-2 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">

                        <MaterialTabTrigger value="list" title="資料一覧" selected={currentTab === "list"} icon={<List aria-hidden className="size-6 shrink-0 text-white"/>}/>

                        { openedTabs?.map( ( { id, name, type } ) => (
                            <MaterialTabTrigger key={id} value={String(id)} title={name} subtitle={type ? materialTypeCaptions[type] : undefined} selected={currentTab === String(id)}
                                icon={ type ? <MaterialTypeIcon type={type}/> : <List aria-hidden className="size-6 shrink-0 text-white"/> }
                                unsaved={unsavedMemoIds.includes( id )} onClose={() => closeTab( id )}/>
                        ) ) }

                    </div>

                    <div className="absolute inset-x-0 bottom-10">
                        <MaterialTabTrigger value={NEW_MATERIAL_TAB} title="新しいマテリアル" selected={currentTab === NEW_MATERIAL_TAB} icon={<NewMaterialIcon/>}
                            unsaved={queueCount > 0 && currentTab !== NEW_MATERIAL_TAB} unsavedTitle="キューに未保存の項目があります"
                            onClose={currentTab === NEW_MATERIAL_TAB ? closeNewMaterial : undefined} closeLabel="新しいマテリアルを閉じる"/>
                    </div>

                </TabsList>

            </Tabs>

        </ProjectScene>
    )
}

export default MaterialTabs
