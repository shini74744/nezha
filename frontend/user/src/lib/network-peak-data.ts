export interface ResultItem {
	created_at: number;
	[key: string]: number;
}

const WINDOW = 11;
const ALPHA = 0.3;

export function collectPeakSamples(data: ResultItem[], keys: string[]): Float64Array {
	const samples = new Float64Array(data.length * keys.length);
	for (let series = 0; series < keys.length; series++) {
		const key = keys[series];
		const offset = series * data.length;
		for (let i = 0; i < data.length; i++) {
			samples[offset + i] = data[i][key] ?? NaN;
		}
	}
	return samples;
}

// The window has at most eleven values. Reuse its buffers across all samples.
function median(buffer: Float64Array, length: number) {
	for (let i = 1; i < length; i++) {
		const value = buffer[i];
		let j = i;
		while (j > 0 && buffer[j - 1] > value) {
			buffer[j] = buffer[j - 1];
			j--;
		}
		buffer[j] = value;
	}
	const mid = length >> 1;
	return length % 2 ? buffer[mid] : (buffer[mid - 1] + buffer[mid]) / 2;
}

export function* smoothPeakSamples(samples: Float64Array, rows: number): Generator<void, Float64Array, void> {
	const output = samples.slice();
	if (rows < WINDOW) return output;
	const values = new Float64Array(WINDOW);
	const scratch = new Float64Array(WINDOW);
	for (let offset = 0; offset < samples.length; offset += rows) {
		let history: number | undefined;
		for (let i = WINDOW - 1; i < rows; i++) {
			if (i % 128 === 0) yield;
			let count = 0;
			for (let j = i - WINDOW + 1; j <= i; j++) {
				const value = samples[offset + j];
				if (Number.isNaN(value)) continue;
				values[count] = scratch[count] = value;
				count++;
			}
			if (!count) continue;
			const middle = median(scratch, count);
			for (let j = 0; j < count; j++) scratch[j] = Math.abs(values[j] - middle);
			const tolerance = 3 * (median(scratch, count) * 1.4826);
			let filtered: number | undefined;
			for (let j = 0; j < count; j++) {
				const value = values[j];
				if (Math.abs(value - middle) <= tolerance && value <= middle * 3) {
					filtered = filtered === undefined ? value : ALPHA * value + (1 - ALPHA) * filtered;
				}
			}
			const current = filtered ?? middle;
			history = history === undefined ? current : ALPHA * current + (1 - ALPHA) * history;
			output[offset + i] = history;
		}
	}
	return output;
}

export function applyPeakSamples(data: ResultItem[], keys: string[], samples: Float64Array): ResultItem[] {
	return data.map((row, i) => {
		if (i < WINDOW - 1) return row;
		const next = { ...row };
		for (let series = 0; series < keys.length; series++) {
			const value = samples[series * data.length + i];
			if (!Number.isNaN(value)) next[keys[series]] = value;
		}
		return next;
	});
}
