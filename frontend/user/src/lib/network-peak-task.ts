import { applyPeakSamples, collectPeakSamples, smoothPeakSamples, type ResultItem } from "./network-peak-data";

export function smoothSmallHistory(data: ResultItem[], keys: string[]) {
	const task = smoothPeakSamples(collectPeakSamples(data, keys), data.length);
	let step = task.next();
	while (!step.done) step = task.next();
	return applyPeakSamples(data, keys, step.value);
}

export function startPeakTask(data: ResultItem[], keys: string[], done: (rows: ResultItem[]) => void) {
	let cancelled = false;
	let worker: Worker | undefined;
	let timer: ReturnType<typeof setTimeout>;
	function finish(samples: Float64Array) {
		worker?.terminate();
		if (!cancelled) done(applyPeakSamples(data, keys, samples));
	}
	function fallback() {
		worker?.terminate();
		worker = undefined;
		if (cancelled) return;
		const task = smoothPeakSamples(collectPeakSamples(data, keys), data.length);
		function advance() {
			const until = performance.now() + 5;
			let step = task.next();
			while (!step.done && performance.now() < until) step = task.next();
			if (step.done) finish(step.value);
			else timer = setTimeout(advance, 0);
		}
		timer = setTimeout(advance, 0);
	}

	// Only send the selected delay columns. Tooltips, loss data and original
	// timestamps stay on the main thread and retain their original precision.
	timer = setTimeout(() => {
		try {
			worker = new Worker(new URL("./network-peak.worker.ts", import.meta.url), { type: "module" });
			worker.onmessage = (event: MessageEvent<Float64Array>) => finish(event.data);
			worker.onmessageerror = fallback;
			worker.onerror = event => { event.preventDefault(); fallback(); };
			const samples = collectPeakSamples(data, keys);
			worker.postMessage({ samples, rows: data.length }, [samples.buffer]);
		} catch {
			fallback();
		}
	}, 0);
	return () => {
		cancelled = true;
		clearTimeout(timer);
		worker?.terminate();
	};
}
