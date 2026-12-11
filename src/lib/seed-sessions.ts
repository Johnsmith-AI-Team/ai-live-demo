// 老客种子里两场往期场次较多的直播（与原型 core.js 逐条一致）
type At = (dd: number, hr: number, mn?: number) => number;
type Spec = [number, number, number, number, string];
export const SESSION_SPECS: Record<"kitchen" | "spa", (at: At) => Spec[]> = {
  kitchen: (at) => [[at(8, 10), 72, 960, 0.26, "Completed"], [at(15, 9, 30), 95, 1120, 0.3, "Completed"], [at(47, 10), 66, 610, 0.23, "Completed"], [at(41, 9, 30), 90, 1250, 0.29, "Completed"]],
  spa: (at) => [[at(3, 18, 30), 112, 1840, 0.34, "Completed"], [at(17, 18), 120, 2050, 0.36, "Completed"], [at(24, 19), 98, 1310, 0.28, "Completed"], [at(39, 18, 30), 90, 1150, 0.26, "Completed"], [at(57, 18), 110, 1700, 0.32, "Completed"], [at(34, 19), 100, 1500, 0.3, "Completed"], [at(52, 19), 60, 700, 0.2, "Ended early"]],
};
