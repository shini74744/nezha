import packageConfig from "./package.json" with { type: "json" };
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Get git commit hash
const getGitHash = () => {
	try {
		return execSync("git rev-parse --short HEAD").toString().trim();
	} catch (e) {
		console.log(e);
		return "unknown";
	}
};

const getVendorChunkName = (moduleId: string) => {
	const normalizedId = moduleId.replace(/\\/g, "/");

	if (!normalizedId.includes("/node_modules/")) {
		return null;
	}

	const packagePath = normalizedId.split("/node_modules/").pop();
	if (!packagePath) {
		return null;
	}

	const packageName = packagePath.split("/")[0];
	return packageName || null;
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
	base: "/",
	define: {
		"import.meta.env.VITE_GIT_HASH": JSON.stringify(getGitHash()),
		"import.meta.env.VITE_THEME_VARIANT": JSON.stringify(
			mode === "doraemon" ? "doraemon" : mode === "paper" ? "paper" : "default",
		),
	},
	plugins: [
		react(),
        {
            name: "link-atlas-first-paint",
            apply: "build",
            buildStart() {
                if (mode !== "doraemon") this.emitFile({type:"chunk",id:path.resolve(__dirname,"src/lib/atlas-entry-appearance.ts"),name:"atlas-entry-appearance",preserveSignature:"strict"});
            },
            generateBundle: {
                order: "post",
                handler(_, bundle) {
                    const entry = bundle["index.html"];
                    if (!entry || entry.type !== "asset") this.error("Missing frontend entry HTML");
                    const camera = fs.readFileSync(path.resolve(__dirname, "src/lib/atlas-viewport.js"), "utf8").replace(/^export function bindAtlasViewport/m, "function bindAtlasViewport");
                    const routing = fs.readFileSync(path.resolve(__dirname, "src/lib/atlas-routing.js"), "utf8").replace(/^export /gm, "");
                    const flow = fs.readFileSync(path.resolve(__dirname, "src/lib/atlas-flow.js"), "utf8").replace(/^export /gm, "");
                    const gridCss = fs.readFileSync(path.resolve(__dirname, "src/pages/atlas-grid.css"), "utf8");
                    const loadingCss = fs.readFileSync(path.resolve(__dirname, "src/components/atlas-loading.css"), "utf8");
                    const boot = fs.readFileSync(path.resolve(__dirname, "atlas-first-paint.html"), "utf8").replace("/*__ATLAS_LOADING_CSS__*/", () => loadingCss).replace("/*__ATLAS_GRID_CSS__*/", () => gridCss).replace("/*__ATLAS_VIEWPORT__*/", () => camera).replace("/*__ATLAS_ROUTING__*/", () => routing).replace("/*__ATLAS_FLOW__*/", () => flow);
                    const assets: string[] = [];
                    let html = String(entry.source).replace(/<script\b[^>]*\btype="module"[^>]*\bsrc="[^"]+"[^>]*><\/script>|<link\b[^>]*\brel="(?:modulepreload|stylesheet)"[^>]*>/gi, tag => {
                        assets.push(tag); return "";
                    });
                    const atlas = Object.values(bundle).find(chunk => chunk.type === "chunk" && chunk.facadeModuleId?.endsWith("/pages/LinkAtlas.tsx"));
                    if (atlas?.type === "chunk") {
                        assets.unshift('<link rel="modulepreload" crossorigin fetchpriority="high" href="/' + atlas.fileName + '">');
                        for (const css of atlas.viteMetadata?.importedCss ?? []) {
                            assets.unshift('<link rel="preload" as="style" crossorigin fetchpriority="high" href="/' + css + '">');
                        }
                    }
                    // Let the parser start local assets before the inline fallback and public snapshot arrive.
                    const early = assets.filter(tag => /\brel="(?:modulepreload|preload)"/i.test(tag));
                    const entrySrc = assets.find(tag => tag.startsWith("<script"))?.match(/\bsrc="([^"]+)"/)?.[1];
                    if (entrySrc) early.unshift('<link rel="modulepreload" crossorigin fetchpriority="high" href="' + entrySrc + '">');
                    const siteCss = assets.find(tag => tag.includes('rel="stylesheet"') && tag.includes('href="/assets/'))?.match(/\bhref="([^"]+)"/)?.[1];
                    if (siteCss) early.unshift('<link rel="preload" as="style" crossorigin fetchpriority="high" href="' + siteCss + '">');
                    const settings = '<script>window.atlasEntrySettings=fetch("/api/v1/setting",{priority:"high"}).then(r=>r.ok?r.json():null).then(v=>v?.success!==false&&v?.data?.config?v:null).catch(()=>null)</script>';
                    const appearance = Object.values(bundle).find(chunk => chunk.type === "chunk" && chunk.name === "atlas-entry-appearance");
                    const appearanceScript = appearance?.type === "chunk" ? '<script>Promise.all([window.atlasEntrySettings,import("/' + appearance.fileName + '")]).then(([settings,entry])=>entry.prepareEntry(settings)).catch(()=>{})</script>' : '';
                    html = html.replace("<head>", "<head>" + settings + appearanceScript);
                    html = html.replace("</head>", () => early.join("\n") + "\n</head>");
                    const root = /<div id="root"[^>]*><\/div>/;
                    if (!assets.some(tag => tag.startsWith("<script")) || !root.test(html)) this.error("Invalid frontend bootstrap");
                    html = html.replace(root, mount => '<template id="atlas-enhance-assets">' + assets.filter(tag => !early.includes(tag)).join("\n") + "</template>" + boot.replace("</main>", () => "</main>" + mount));
                    this.emitFile({type:"asset", fileName:"link-atlas.html", source:html});
                },
            },
        },
		{
			name: "doraemon-html",
			generateBundle() {
                if (mode === "paper") this.emitFile({type:"asset",fileName:"paper-font-OFL.txt",source:fs.readFileSync(path.resolve(__dirname,"../../appearance/themes/paper/fonts/OFL.txt"),"utf8")});
				if (mode === "doraemon")
					this.emitFile({
						type: "asset",
						fileName: "doraemon-LICENSE.txt",
						source: fs.readFileSync(
							path.resolve(__dirname, "../../appearance/themes/doraemon/LICENSE"),
							"utf8",
						),
					});
			},
			transformIndexHtml(html) {
				if (mode === "paper") return html
 .replace('<html lang="en">','<html lang="zh-CN" data-theme-variant="paper">')
 .replace('const storageKey = "vite-ui-theme"','const storageKey = "paper-ui-theme"')
 .replace('<title>哪吒监控 Nezha Monitoring</title>','<title>纸间 · DDnezha</title>');
 if (mode !== "doraemon") return html;
				return html
					.replace(
						'const storageKey = "vite-ui-theme"',
						'const storageKey = "doraemon-ui-theme"',
					)
					.replace(
						'let theme = "system"',
						'const beijingHour = (new Date().getUTCHours() + 8) % 24; let theme = beijingHour >= 7 && beijingHour < 19 ? "light" : "dark"',
					)
					.replace(
						"const storedTheme = localStorage.getItem(storageKey)",
						'const skyMode = localStorage.getItem("doraemon-sky"); const storedTheme = skyMode === "light" || skyMode === "dark" ? skyMode : theme; localStorage.setItem(storageKey, storedTheme)',
					)
					.replace(
						"<title>哪吒监控 Nezha Monitoring</title>",
						"<title>哆啦 A 梦 · 哪吒监控</title>",
					);
			},
		},
	],
	resolve: {
        dedupe: Object.keys(packageConfig.dependencies),
		alias: {
            "@appearance": path.resolve(__dirname, "../../appearance"),
			"@": path.resolve(__dirname, "./src"),
		},
	},
	server: {
        fs: { allow: [__dirname, path.resolve(__dirname, "../shared"), path.resolve(__dirname, "../../appearance"), fs.realpathSync(path.resolve(__dirname, "node_modules"))] },
		https:
			fs.existsSync("./.cert/key.pem") && fs.existsSync("./.cert/cert.pem")
				? {
						key: fs.readFileSync("./.cert/key.pem"),
						cert: fs.readFileSync("./.cert/cert.pem"),
					}
				: undefined,
		proxy: {
			"/api/v1/ws/server": {
				target: "ws://localhost:8008",
				changeOrigin: true,
				ws: true,
			},
			"/api/v1/": {
				target: "http://localhost:8008",
				changeOrigin: true,
			},
		},
		headers: {
			"Cache-Control": "no-store",
			Pragma: "no-cache",
		},
	},
	test: {
		environment: "jsdom",
		environmentOptions: {
			jsdom: {
				url: "https://localhost/",
			},
		},
		globals: true,
		setupFiles: ["./src/test/setup.ts"],
		css: true,
		include: ["src/test/**/*.{test,spec}.{ts,tsx}"],
		coverage: {
			provider: "v8",
			reporter: ["text", "html", "lcov"],
			reportsDirectory: "./coverage",
			thresholds: {
				statements: 86,
				branches: 74,
				functions: 86,
				lines: 86,
			},
			include: ["src/**/*.{ts,tsx}"],
			exclude: [
				"src/**/*.test.{ts,tsx}",
				"src/**/*.spec.{ts,tsx}",
				"src/test/**",
				"src/types/**",
				"src/main.tsx",
				"src/i18n.js",
				"src/vite-env.d.ts",
			],
		},
	},
	build: {
		outDir: mode === "doraemon" ? "dist-doraemon" : mode === "paper" ? "dist-paper" : "dist",
		// Target older Safari versions (iOS 15/16) explicitly, since Vite's
		// default "widely-available browsers" target only covers the latest
		// two major Safari releases and would otherwise emit syntax that
		// crashes on older WebKit engines (white screen on load).
		target: ["es2020", "safari15"],
		cssTarget: ["safari15"],
		rolldownOptions: {
			output: {
				entryFileNames: `assets/[name].[hash].js`,
				chunkFileNames: `assets/[name].[hash].js`,
				assetFileNames: `assets/[name].[hash].[ext]`,
				codeSplitting: {
					groups: [
						{
							// Keep Paper chart dependencies together: a network pane should not
                            // depend on dozens of separately fetched d3 modules.
                            name: (id: string) => {
                                const name = getVendorChunkName(id);
                                return mode === "paper" && name && /^(recharts|d3-.*|internmap|victory-vendor|decimal.js-light|eventemitter3|@reduxjs|react-redux|redux|redux-thunk|reselect|use-sync-external-store)$/.test(name) ? "paper-charts" : name;
                            },
							test: /[\\/]node_modules[\\/]/,
						},
					],
				},
			},
		},
		chunkSizeWarningLimit: 1500,
	},
}));
