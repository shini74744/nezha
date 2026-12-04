// Give navigation input a paint and a task boundary between chart commits.
type Job = { start: () => void };
const waiting = new Set<Job>();
let running: Job | undefined;
let scheduled = false;
let holds = 0;

function schedule() {
 if (scheduled || running || holds || !waiting.size) return;
 scheduled = true;
 requestAnimationFrame(() => setTimeout(() => {
  scheduled = false;
  if (running || holds) return;
  const job = waiting.values().next().value;
  if (!job) return;
  waiting.delete(job);
  running = job;
  job.start();
 }, 0));
}

export function queueDetailChart(start: () => void) {
 const job = { start };
 waiting.add(job);
 schedule();
 return () => {
  waiting.delete(job);
  if (running === job) running = undefined;
  schedule();
 };
}

export function holdDetailCharts() {
 holds++;
 let held = true;
 return () => {
  if (!held) return;
  held = false;
  holds--;
  schedule();
 };
}
