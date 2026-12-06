import { Link } from "react-router-dom";
import { HomeConnecting } from "./HomeConnecting";
import "./atlas-loading.css";

export function AtlasLoading() {
	return (
		<section className="atlas-shell" aria-label="链路星图" data-atlas-frame="" aria-busy="true">
			<header className="atlas-head">
				<div><Link className="atlas-back" to="/">← 返回首页</Link><h1>链路星图</h1></div>
			</header>
			<div className="atlas-connecting"><HomeConnecting pending /></div>
		</section>
	);
}
