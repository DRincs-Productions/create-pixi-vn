import { timeTracker } from "@drincs/nqtr";

const weekDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

timeTracker.initialize({
    defaultTimeSpent: 1,
    dayStartTime: 0,
    dayEndTime: 24,
    timeSlots: [
        { name: "morning", startTime: 5 },
        { name: "afternoon", startTime: 12 },
        { name: "evening", startTime: 18 },
        { name: "night", startTime: 22 },
    ],
    weekLength: 7,
    weekendStartDay: 6,
    getDayName: (day) => weekDays[day],
});
