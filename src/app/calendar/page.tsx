import CalendarView from "@/components/calendar/calendar-view";
import { getCalendarData } from "./serverActions";

const CalendarPage = async ( { searchParams }: PageProps<"/calendar"> ) => {

    const query = await searchParams;
    const data = await getCalendarData( query.project, query.phase, query.month );

    // keyed by month: opening another month closes the day sheet
    return <CalendarView key={data.monthKey} data={data}/>;

};

export default CalendarPage;
