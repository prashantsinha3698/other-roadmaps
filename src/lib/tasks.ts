export type TaskKind = "read" | "watch" | "do" | "quiz" | "project" | "task";

export const taskLabels: Record<TaskKind, string> = {
  read: "Read", watch: "Watch", do: "Do", quiz: "Quiz", project: "Build", task: "Task",
};

/** "1:02:15" -> 3735 */
export const toSeconds = (clock: string) => clock.split(":").reduce((n, p) => n * 60 + Number(p), 0);

/** 3735 -> "1:02:15" */
export function toClock(total: number) {
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
