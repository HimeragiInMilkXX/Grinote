"use client";

import type { CalendarData } from "@/app/calendar/serverActions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { buildDayPanel, pendingCounts } from "@/lib/calendar/day-panel";
import { phaseStatusLabel } from "@/lib/phases/roadmap";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import DayTaskPanel from "./day-task-panel";
import WeeklyCalendar from "./weekly-calendar";

/** Weekly calendar + the panel of the focused day (today until the user picks another day). */
const CalendarView = ( { data }: { data: CalendarData } ) => {

    const [ focusKey, setFocusKey ] = useState( data.todayKey );
    const router = useRouter();
    const project = data.projects.find( item => item.id === data.projectId );
    const phaseLabel = data.phase ? `フェーズ${data.phase.position}：${data.phase.title}（${phaseStatusLabel(data.phase)}）` : "すべてのフェーズ";

    function selectScope( projectId: string | null, phaseId?: string ) {
        const query = new URLSearchParams();
        if( projectId ) query.set( "project", projectId );
        if( phaseId ) query.set( "phase", phaseId );
        router.push( query.size ? `/calendar?${query}` : "/calendar", { scroll: false } );
    }

    const pending = useMemo( () => pendingCounts( data.scheduleEntries, data.todayKey ), [ data.scheduleEntries, data.todayKey ] );

    const panel = useMemo( () => buildDayPanel( {
        projects: data.panelProjects,
        plans: data.plans,
        entries: data.scheduleEntries,
        focusKey,
        todayKey: data.todayKey,
    } ), [ data, focusKey ] );

    return (
        <>
            <div className="flex flex-wrap items-end gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <span id="calendar-project-label" className="text-xs text-muted-foreground">プロジェクト</span>
                    <Select value={data.projectId ?? ""} onValueChange={id => selectScope(id)}>
                        <SelectTrigger aria-labelledby="calendar-project-label" className="max-w-[min(75vw,20rem)]">
                            <SelectValue>{project?.name ?? "すべてのプロジェクト"}</SelectValue>
                        </SelectTrigger>
                        <SelectContent alignItemWithTrigger={false}>
                            <SelectItem value="">すべてのプロジェクト</SelectItem>
                            {data.projects.map( item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem> )}
                        </SelectContent>
                    </Select>
                </div>
                {project && (
                    <div className="flex min-w-0 flex-col gap-1">
                        <span id="calendar-phase-label" className="text-xs text-muted-foreground">フェーズ</span>
                        <Select value={data.phase?.id ?? ""} onValueChange={id => selectScope(project.id, id ?? undefined)}>
                            <SelectTrigger aria-labelledby="calendar-phase-label" className="max-w-[min(75vw,24rem)]">
                                <SelectValue>{phaseLabel}</SelectValue>
                            </SelectTrigger>
                            <SelectContent alignItemWithTrigger={false}>
                                <SelectItem value="">すべてのフェーズ</SelectItem>
                                {data.phases.map( phase => (
                                    <SelectItem key={phase.id} value={phase.id}>
                                        フェーズ{phase.position}：{phase.title}（{phaseStatusLabel(phase)}）
                                    </SelectItem>
                                ) )}
                            </SelectContent>
                        </Select>
                    </div>
                )}
                <p role="status" className="sr-only">{project ? `${project.name}・${phaseLabel}` : "すべてのプロジェクト"}</p>
            </div>
            <WeeklyCalendar weeks={data.weeks} initialIndex={data.weeksAround} legend={data.legend} selectedKey={focusKey} onSelectDay={setFocusKey} pending={pending}/>
            <DayTaskPanel panel={panel} todayKey={data.todayKey} phase={data.phase}/>
        </>
    );

};

export default CalendarView;
