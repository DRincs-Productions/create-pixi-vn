import "@/content/time-data";
import { timeTracker } from "@drincs/nqtr";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

export function GameClock({ expandable = false }: { expandable?: boolean }) {
    const { t } = useTranslation("ui");
    const { data } = useQuery({
        queryKey: ["nqtr-game-clock"],
        queryFn: () => ({
            time: timeTracker.currentTime,
            date: timeTracker.currentDate,
            weekday: timeTracker.currentDayName,
        }),
    });
    if (!data) return null;

    // NQTR's Ink handler reads HH:MM as HH.MM.
    const [hour, minute] = data.time.toFixed(2).split(".");
    const time = `${hour.padStart(2, "0")}:${minute}`;
    const day = t("gameClockDay", { defaultValue: "Day {{day}}", day: data.date + 1 });
    const weekday = data.weekday ? t(data.weekday, { defaultValue: data.weekday }) : "";

    if (expandable) {
        return (
            <details className="relative z-10 ml-auto text-xs">
                <summary className="cursor-pointer list-none rounded-sm px-2 py-1 font-medium tabular-nums hover:bg-muted focus-visible:outline-2">
                    {time}
                </summary>
                <div className="absolute right-0 top-full mt-2 grid min-w-32 gap-0.5 whitespace-nowrap rounded-md border bg-popover px-3 py-2 text-popover-foreground shadow-md">
                    <span className="font-medium tabular-nums">{time}</span>
                    <span>{weekday ? `${weekday} · ${day}` : day}</span>
                </div>
            </details>
        );
    }

    return (
        <div className="pointer-events-none absolute left-3 top-2 z-10 flex items-baseline gap-2 leading-tight text-white/65 [text-shadow:0_0_3px_black,0_0_6px_black] sm:left-4 sm:top-3">
            <span className="text-base font-medium tabular-nums sm:text-lg">{time}</span>
            <span className="text-xs">{weekday || day}</span>
        </div>
    );
}
