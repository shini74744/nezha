import { smoothPeakSamples } from "./network-peak-data";

self.onmessage = ({ data }: MessageEvent<{ samples: Float64Array; rows: number }>) => {
	const task = smoothPeakSamples(data.samples, data.rows);
	let step = task.next();
	while (!step.done) step = task.next();
	const result = step.value;
	self.postMessage(result, { transfer: [result.buffer] });
};
