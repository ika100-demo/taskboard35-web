import type { ListResult, Task } from "@/lib/tasks/client";
import { EMPTY, LOAD_ERROR, NO_DUE_DATE } from "@/lib/tasks/messages";

export interface TaskListProps {
  initial: ListResult;
  added: Task[];
}

export function TaskList({ initial, added }: TaskListProps) {
  if (!initial.ok) {
    return (
      <p className="state" role="alert">
        {LOAD_ERROR}
      </p>
    );
  }
  const tasks = [...initial.tasks, ...added];
  if (tasks.length === 0) return <p className="state">{EMPTY}</p>;
  return (
    <ol>
      {tasks.map((task) => (
        <li key={task.id}>
          <strong>{task.title}</strong>
          {task.due_date ? <time dateTime={task.due_date}>{task.due_date}</time> : NO_DUE_DATE}
        </li>
      ))}
    </ol>
  );
}
