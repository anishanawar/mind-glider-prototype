import { useEffect, useRef, useState } from 'react'
import type { Params } from './glider.ts'

// Generated code runs here: opaque origin (no access to this app, its storage or cookies)
// and a CSP with no network. Math.random is reseeded so a variant can be revisited exactly.
const DOC = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:">
<style>html,body,#r{margin:0;width:100%;height:100%;overflow:hidden;font-family:system-ui,sans-serif;background:#fff}</style><div id="r"></div><script>
const root=document.getElementById('r');let inst,params,still=false,n=0,last=0,t=0,s=1,dead=false;
Math.random=()=>{s=(s+0x6D2B79F5)|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
const tell=m=>parent.postMessage(m,'*');
const fail=e=>{if(!dead){dead=true;tell({type:'error',message:String(e&&e.message||e).slice(0,400)})}};
onerror=m=>fail(m);onunhandledrejection=e=>fail(e.reason);
function update(){if(!inst||dead)return;try{s=1;n=0;const r=inst.update(params);const o={};if(r&&typeof r==='object')for(const k of Object.keys(r).slice(0,4))o[String(k).slice(0,40)]=String(r[k]).slice(0,40);tell({type:'readouts',readouts:o})}catch(e){fail(e)}}
function loop(now){if(dead)return;const dt=Math.min(.05,(now-last)/1000);last=now;t+=dt;if(!still||n++<90){try{inst.frame(t,dt)}catch(e){fail(e)}}requestAnimationFrame(loop)}
onmessage=e=>{if(e.source!==parent)return;const m=e.data;
if(m.type==='load'){params=m.params;still=m.still;try{inst=new Function('root',m.code)(root);if(!inst||!inst.update)throw Error('Instrument did not return update()');update();if(inst.frame)requestAnimationFrame(x=>{last=x;loop(x)})}catch(x){fail(x)}}
if(m.type==='params'){params=m.params;update()}
if(m.type==='ping')tell({type:'pong'})};
let w=0;new ResizeObserver(()=>{if(w++)update()}).observe(root);tell({type:'ready'});
</script>`

interface Props {
  code: string
  params: Params
  still?: boolean
  title: string
  onReadouts?: (r: Record<string, string>) => void
  onError?: (m: string) => void
}

export function Stage({ code, params, still = false, title, onReadouts, onError }: Props) {
  const ref = useRef<HTMLIFrameElement>(null)
  const latest = useRef({ params, onReadouts, onError })
  const [loaded, setLoaded] = useState(false)
  const [hung, setHung] = useState(false)
  useEffect(() => { latest.current = { params, onReadouts, onError } })

  useEffect(() => {
    let pong = Date.now()
    const post = (m: object) => ref.current?.contentWindow?.postMessage(m, '*')
    const hear = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return
      const m = e.data
      if (m?.type === 'ready') { post({ type: 'load', code, params: latest.current.params, still }); setLoaded(true) }
      if (m?.type === 'readouts') latest.current.onReadouts?.(m.readouts)
      if (m?.type === 'error') latest.current.onError?.(String(m.message))
      if (m?.type === 'pong') pong = Date.now()
    }
    addEventListener('message', hear)
    // A generated infinite loop can't answer. Remove its frame rather than stay stuck.
    const watch = still ? 0 : setInterval(() => {
      if (document.hidden) { pong = Date.now(); return }
      if (Date.now() - pong > 8000) { setHung(true); latest.current.onError?.('The instrument stopped responding.') }
      post({ type: 'ping' })
    }, 1500)
    return () => { removeEventListener('message', hear); clearInterval(watch) }
  }, [code, still])

  useEffect(() => {
    if (loaded) ref.current?.contentWindow?.postMessage({ type: 'params', params }, '*')
  }, [params, loaded])

  if (hung) return <div className="hung" />
  return <iframe ref={ref} title={title} sandbox="allow-scripts" srcDoc={DOC} tabIndex={still ? -1 : 0} />
}
