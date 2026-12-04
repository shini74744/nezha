import {useHomeCardLive} from "@/context/home-list-active";
import {createContext, useContext, type ReactNode, useMemo, memo, useEffect, useState, type CSSProperties} from "react";
import {useQuery} from "@tanstack/react-query";
import {useFeature} from "./context";
import "./traffic.css";

type Traffic = {scope_key?:string;quota_type?:"limited"|"unlimited"|"unset"; name:string; max:number; from:string; to:string; used:number;
 direction:string; partial?:boolean; estimated?:boolean; recorded_from?:number; error?:string};
// The legacy script used binary divisors with GB/TB labels, not decimal SI.
export function formatTraffic(bytes:number) {
 const units=["B","KB","MB","GB","TB","PB"];
 let value=Math.max(0,Number.isFinite(bytes)?bytes:0), index=0;
 if(value===0)return {value:"0",unit:"B"};
 while(value>=1024&&index<units.length-1){value/=1024;index++;}
 return {value:value.toFixed(index===0?0:2),unit:units[index]};
}
export function trafficColor(percent:number,light=false) {
 return "hsl("+(120-Math.min(100,Math.max(0,percent))*1.2).toFixed(0)+", 65%, "+(light?"25%":"40%")+")";
}
const dateFormat = new Intl.DateTimeFormat("zh-CN", {year:"numeric",month:"2-digit",day:"2-digit",timeZone:"Asia/Shanghai"});
const resetFormat = new Intl.DateTimeFormat("zh-CN", {year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric",second:"numeric",timeZone:"Asia/Shanghai"});
function dateLabel(value:string) {
 const date=new Date(value);
 return Number.isNaN(date.getTime())?"":dateFormat.format(date);
}
export const TrafficRow = memo(function TrafficRow({serverId,stat,interval}:{serverId:number;stat:Traffic;interval:number}) {
 const [phase,setPhase]=useState(0),[fading,setFading]=useState(false);
 useEffect(()=>{
  setPhase(0);setFading(false);
  if(interval<=0)return;
  let fade:ReturnType<typeof setTimeout>|undefined;
  const timer=setInterval(()=>{
   setFading(true);
   fade=setTimeout(()=>{setPhase(p=>(p+1)%3);setFading(false);},250);
  },interval);
  return ()=>{clearInterval(timer);clearTimeout(fade);};
 },[interval]);
 const limited=stat.max>0,quotaLabel="无限流量";
 const used=stat.used,percent=limited?used/stat.max*100:0;
 const color=limited?trafficColor(percent):"#60a5fa",current=formatTraffic(used),total=formatTraffic(stat.max);
 const next=new Date(stat.to);
 const direction=stat.direction==="1"?"仅下载（入站）":stat.direction==="3"?"仅上传（出站）":"上传＋下载";
 const note=(stat.partial?"；历史记录不完整，仅统计已保存数据":"")+(stat.estimated?"；包含小时历史或断线间隔估算":"");
 return <div data-traffic-level={!limited?"unlimited":percent>=90?"critical":percent>=70?"warning":"normal"} data-native-traffic={serverId} data-quota-type={limited?"limited":stat.quota_type==="unlimited"?"unlimited":"unset"} className="nz-traffic"
  style={{"--nz-traffic-light-color":limited?trafficColor(percent,true):"#1e3a8a"} as CSSProperties}
  title={stat.name+"；"+direction+note+"；下次重置："+(Number.isNaN(next.getTime())?"":resetFormat.format(next))}>
  <div className="nz-traffic-labels">
   <div className="nz-traffic-values">
    <span className="nz-traffic-used" style={{color}}>{stat.partial||stat.estimated?"≈":""}{current.value}</span>
    <span className="nz-traffic-used" style={{color}}>{current.unit}</span>
    <span>/</span>{limited?<><span>{total.value}</span><span>{total.unit}</span></>:<span>{quotaLabel}</span>}
   </div>
   <div className="nz-traffic-info" style={{opacity:fading?0:1}}>
    {phase===0?dateLabel(stat.from)+" - "+dateLabel(stat.to):phase===1?(stat.direction==="3"?"本月上传流量统计":stat.direction==="1"?"本月下载流量统计":"本月双向流量统计"):
     limited?<span style={{color,fontWeight:500}}>{percent.toFixed(2)}%</span>:<span>{quotaLabel}</span>}
   </div>
  </div>
  {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: Both progressbar and img support a label; the role depends on whether a quota exists. */}
  <div className={"nz-traffic-track"+(limited?"":" nz-traffic-unbounded")} role={limited?"progressbar":"img"} aria-label={limited?stat.name:quotaLabel+"，已用 "+current.value+" "+current.unit}
   aria-valuenow={limited?Math.min(100,Math.max(0,percent)):undefined} aria-valuemin={limited?0:undefined} aria-valuemax={limited?100:undefined}>
   {limited&&<div className="nz-traffic-fill" style={{width:Math.min(100,Math.max(0,percent))+"%",backgroundColor:color}}/>}
  </div>
 </div>;
});
function useTrafficQuery(enabled:boolean) {
 return useQuery({
  queryKey:["plan-traffic"],enabled,
  queryFn:async()=>{
   const r=await fetch("/api/v1/server-traffic?scope=home");
   if(!r.ok)throw Error("Traffic unavailable");
   const body=await r.json();
   if(!body.success)throw Error("Traffic unavailable");
   return (body.data??{}) as Record<string,Traffic>;
  },refetchInterval:30000,retry:1
 });
}
type TrafficData = Pick<ReturnType<typeof useTrafficQuery>, "data" | "refetch" | "isLoading">;
const HomeTraffic = createContext<TrafficData | null>(null);
export function HomeTrafficProvider({enabled,children}:{enabled:boolean;children:ReactNode}) {
 const feature=useFeature("traffic");
 const {data,refetch,isLoading}=useTrafficQuery(feature.enabled && enabled);
 const value=useMemo(()=>({data,refetch,isLoading}),[data,refetch,isLoading]);
 return <HomeTraffic.Provider value={value}>{children}</HomeTraffic.Provider>;
}
type TrafficProps = {serverId:number;scopeKey?:string};
export const NativeTraffic = memo(function NativeTraffic(props:TrafficProps) {
 const shared=useContext(HomeTraffic);
 return shared ? <NativeTrafficValue {...props} query={shared}/> : <StandaloneTraffic {...props}/>;
});
function StandaloneTraffic(props:TrafficProps) {
 const feature=useFeature("traffic");
 const query=useTrafficQuery(feature.enabled);
 return <NativeTrafficValue {...props} query={query}/>;
}
function NativeTrafficValue({serverId,scopeKey="",query}:{query:TrafficData} & TrafficProps) {
 const f=useFeature("traffic");
 const {data,refetch}=query;
 const active=useHomeCardLive();
 const stale=!!data?.[String(serverId)] && (data[String(serverId)].scope_key??"")!==scopeKey;
 useEffect(()=>{if(stale)void refetch();},[scopeKey,stale,refetch]);
 if (!f.enabled) return null;
 if (!data) {
  // Reserve the same label line and track as the live row on the first fetch.
  return query.isLoading ? <div className="nz-traffic invisible" aria-hidden="true" data-traffic-pending>
   <div className="nz-traffic-labels">&#160;</div><div className="nz-traffic-track" />
  </div> : null;
 }
 if(stale)return <div className="text-xs opacity-70">正在更新流量</div>;
 const stat=data[String(serverId)];
 if(stat?.error)return <div className="text-xs opacity-70" title={stat.error}>{stat.error.startsWith("所选网卡") ? stat.error : "套餐流量设置需检查"}</div>;
 if(!stat||stat.max<0||!Number.isFinite(stat.max)||!Number.isFinite(stat.used))return null;
 return <TrafficRow key={serverId+":"+stat.from} serverId={serverId} stat={stat} interval={active?f.toggleInterval:0}/>;
}
