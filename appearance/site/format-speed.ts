import { formatBytes } from "@/lib/format";

export function formatSpeed(bytes: number, bits: boolean, overview = false) {
	const n = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
	if (!bits) return formatBytes(n) + "/s";
	const mbps = (n * 8) / 1048576,
		threshold = overview ? 1024 : 1000;
	if (mbps <= 0) return "0Mbps";
	return mbps >= threshold
		? (mbps / threshold).toFixed(2) + "Gbps"
		: mbps >= 100
			? mbps.toFixed(0) + "Mbps"
			: mbps >= 10
				? mbps.toFixed(1) + "Mbps"
				: mbps.toFixed(2) + "Mbps";
}
