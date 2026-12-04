import { createTaskAction } from "@/app/actions";
import { listTasks } from "@/lib/tasks/client";

import { TaskBoard } from "./_components/task-board";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initial = await listTasks();
  return (
    <main id="main-content">
      <section className="hero" aria-labelledby="hero-title">
        <h1 id="hero-title" className="hero-title">
          Task board
        </h1>
        <p className="lead">See every task and add new ones.</p>
      </section>
      <TaskBoard initial={initial} action={createTaskAction} />
    </main>
  );
}
