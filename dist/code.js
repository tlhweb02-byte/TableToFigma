(function () {
function __rakoBuiltinApp(__html__) {
"use strict";(()=>{var ee=Object.defineProperty;var _=Object.getOwnPropertySymbols;var te=Object.prototype.hasOwnProperty,ne=Object.prototype.propertyIsEnumerable;var L=(t,e,n)=>e in t?ee(t,e,{enumerable:!0,configurable:!0,writable:!0,value:n}):t[e]=n,N=(t,e)=>{for(var n in e||(e={}))te.call(e,n)&&L(t,n,e[n]);if(_)for(var n of _(e))ne.call(e,n)&&L(t,n,e[n]);return t};function y(t){return t==null?"":String(t).replace(/[\r\n]/g,"").trim()}function U(t){let e=y(t);if(!e||!e.includes("="))return null;let n={};for(let i of e.split(/[,，]\s*/)){let r=i.indexOf("=");r<=0||(n[i.slice(0,r).trim()]=i.slice(r+1).trim())}return Object.keys(n).length?n:null}var D="acct:";var F="rako-account";function B(t){let e=t;return!!e&&typeof e.token=="string"&&!!e.user&&typeof e.user.username=="string"}function j(t){figma.ui.postMessage(t)}function K(t){if(typeof(t==null?void 0:t.type)!="string"||!t.type.startsWith(D))return!1;let e=t;return e.type==="acct:load"?figma.clientStorage.getAsync(F).then(n=>j({type:"acct:state",account:B(n)?n:null})).catch(()=>j({type:"acct:state",account:null})):e.type==="acct:save"?B(e.account)&&figma.clientStorage.setAsync(F,e.account).catch(()=>{}):e.type==="acct:clear"&&figma.clientStorage.deleteAsync(F).catch(()=>{}),!0}var re=440,ie=720,W="presets-v1",V="last-preset-v1";figma.showUI(__html__,{width:re,height:ie,themeColors:!0});function Y(t,e={r:0,g:0,b:0}){let n=String(t||"").trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);if(!n)return e;let i=n[1];i.length===3&&(i=i.split("").map(s=>s+s).join(""));let r=parseInt(i,16);return{r:(r>>16&255)/255,g:(r>>8&255)/255,b:(r&255)/255}}var k=(t,e)=>[{type:"SOLID",color:Y(t,e)}];function I(t,e={}){figma.ui.postMessage(N({type:t},e))}function G(t,e,n){I("progress",{done:t,total:e,text:n})}var O=!1;async function H(t,e){let n=[{family:t,style:e},{family:t,style:"Regular"},{family:"Inter",style:e==="Bold"?"Bold":"Regular"},{family:"Inter",style:"Regular"}];for(let i of n)if(i.family)try{return await figma.loadFontAsync(i),i}catch(r){}throw new Error("加载字体失败，连 Inter 也加载不了")}var X=()=>new Promise(t=>setTimeout(t,0)),R=new Map;function Z(t,e){if(R.has(t))return R.get(t);let n=figma.createImage(e);return R.set(t,n),n}function v(t,e){let n=0;for(let i of String(t))n+=/[⺀-￿]/.test(i)?1:.6;return n*e}async function oe({columns:t,rows:e,flags:n,images:i,opts:r,title:s}){let p=Math.max(6,Number(r.fontSize)||14),a=Math.max(0,Number(r.padding)||8),c=Math.max(60,Number(r.maxColWidth)||280),l=Math.max(16,Number(r.imageSize)||64),x=await H(r.font,r.fontStyle||"Regular"),o=await H(r.font,r.boldStyle||"Bold"),h=new Set(String(r.imageColumns||"").split(/[,，|、]/).map(f=>f.trim()).filter(Boolean)),E=t.map(f=>{var g;if(h.has(f))return Math.max(l+a*2,Math.min(c,v(f,p)+a*2));let m=v(f,p);for(let w of e.slice(0,500))m=Math.max(m,v((g=w[f])!=null?g:"",p));return Math.round(Math.min(c,Math.max(60,m+a*2+4)))}),d=figma.createFrame();d.name=s||"表格",d.layoutMode="VERTICAL",d.primaryAxisSizingMode="AUTO",d.counterAxisSizingMode="AUTO",d.itemSpacing=0,d.fills=k("#FFFFFF"),d.strokes=k(r.borderColor||"#E5E7EB"),d.strokeWeight=1,d.cornerRadius=4,d.clipsContent=!0;let b=Y(r.borderColor||"#E5E7EB"),M=(f,m,{header:g=!1,fill:w=null,image:C=null}={})=>{let u=figma.createFrame();if(u.layoutMode="VERTICAL",u.primaryAxisSizingMode="AUTO",u.counterAxisSizingMode="FIXED",u.resize(m,u.height),u.paddingLeft=u.paddingRight=a,u.paddingTop=u.paddingBottom=Math.round(a*.75),u.fills=w?k(w):[],u.strokes=[{type:"SOLID",color:b}],u.strokeWeight=0,u.strokeRightWeight=1,u.strokeBottomWeight=1,u.strokeAlign="INSIDE",C){let A=figma.createRectangle();return A.name="图片",A.resize(l,l),A.cornerRadius=4,A.fills=[{type:"IMAGE",imageHash:C.hash,scaleMode:"FIT"}],u.appendChild(A),u.name="图片",u}let S=figma.createText();return S.fontName=g?o:x,S.fontSize=p,S.characters=String(f!=null?f:""),S.fills=k(g?r.headerText||"#FFFFFF":"#111827"),S.textAutoResize="HEIGHT",u.appendChild(S),S.layoutSizingHorizontal="FILL",u.name=String(f!=null?f:"").slice(0,40)||"空",u},T=f=>{let m=figma.createFrame();return m.name=f,m.layoutMode="HORIZONTAL",m.primaryAxisSizingMode="AUTO",m.counterAxisSizingMode="AUTO",m.itemSpacing=0,m.fills=[],m},z=f=>{let m=Math.max(...f.children.map(g=>g.height));f.children.forEach((g,w)=>{g.layoutSizingVertical="FIXED",g.resize(E[w],m)})},$=T("表头");t.forEach((f,m)=>$.appendChild(M(f,E[m],{header:!0,fill:r.headerFill||"#1F2937"}))),d.appendChild($),z($);for(let f=0;f<e.length;f++){if(O)throw new Error("已取消");let m=T(`第 ${f+1} 行`);t.forEach((g,w)=>{var P;let C=(P=e[f][g])!=null?P:"",u=n&&n[`${f}:${g}`],S=r.zebra&&f%2===1?"#F9FAFB":null,A=h.has(g)&&i&&i[C],Q=A?Z(C,A):null;m.appendChild(M(C,E[w],{fill:u?r.flagFill||"#FFC7CE":S,image:Q}))}),d.appendChild(m),z(m),f%20===19&&(G(f+1,e.length,"正在生成表格"),await X())}return d}function ae(t,e){let n=y(t);if(!e)return n;let i=n.indexOf(e);return i>=0?y(n.slice(i+e.length)):null}function q(t,e){let n=[],i=r=>{let s=ae(r.name,e);s&&n.push({node:r,key:s}),("children"in r&&r.type!=="INSTANCE"||r.type==="INSTANCE")&&r.children.forEach(i)};return i(t),n}async function se(t,e){let n=t.characters.length?t.getRangeAllFontNames(0,t.characters.length):[t.fontName];for(let i of n)i!==figma.mixed&&await figma.loadFontAsync(i);t.characters=String(e!=null?e:"")}function le(t){return"fills"in t&&Array.isArray(t.fills)&&t.fills.some(e=>e.type==="IMAGE")}function ce(t,e){let n=y(e);if(!n||t.type!=="INSTANCE")return"";let i=t.componentProperties||{},r=Object.keys(i).filter(a=>i[a].type==="VARIANT");if(!r.length)return"这个模板不是组件集，「变体列」没有作用";let s=U(n);if(!s)if(r.length===1)s={[r[0]]:n};else return`「${n}」不是「属性=值」的写法，模板有多个变体属性，无法判断`;let p={};for(let[a,c]of Object.entries(s)){let l=r.find(x=>x===a||x.split("#")[0]===a);if(!l)return`模板没有变体属性「${a}」`;p[l]=c}try{return t.setProperties(p),""}catch(a){return`没有变体「${n}」`}}function fe(t,e,n){var s;if(t.type!=="INSTANCE")return;let i=t.componentProperties||{},r={};for(let[p,a]of Object.entries(i)){let c=p.split("#")[0];if(!n.includes(c))continue;let l=(s=e[c])!=null?s:"";a.type==="TEXT"?r[p]=String(l):a.type==="BOOLEAN"&&(r[p]=!/^(|0|否|false|no|n|隐藏)$/i.test(y(l)))}if(Object.keys(r).length)try{t.setProperties(r)}catch(p){}}async function ue(t,e,n,i,r,s){var a,c;let p=(a=r.prefix)!=null?a:"#";if(r.variantColumn&&n.includes(r.variantColumn)){let l=ce(t,e[r.variantColumn]);l&&s(l)}fe(t,e,n);for(let{node:l,key:x}of q(t,p)){if(!n.includes(x))continue;let o=(c=e[x])!=null?c:"";if(r.hideEmpty&&(l.visible=y(o)!==""),l.type==="TEXT")try{await se(l,o)}catch(h){s(`「${l.name}」的字体加载不了，没有改字`)}else if(i&&i[o]&&"fills"in l){let h=Z(o,i[o]),d=(Array.isArray(l.fills)?l.fills:[]).find(b=>b.type==="IMAGE");l.fills=[{type:"IMAGE",imageHash:h.hash,scaleMode:d?d.scaleMode:"FILL"}]}else y(o)&&"fills"in l&&/^#?[0-9a-f]{6}$/i.test(y(o))&&!le(l)&&(l.fills=k(y(o)))}r.nameColumn&&n.includes(r.nameColumn)&&y(e[r.nameColumn])&&(t.name=y(e[r.nameColumn]))}function me(t){let e=t[0]&&t[0].parent;return e&&"layoutMode"in e&&e.layoutMode!=="NONE"&&t.every(n=>n.parent===e)?[...t].sort((n,i)=>e.children.indexOf(n)-e.children.indexOf(i)):[...t].sort((n,i)=>{let r=n.absoluteTransform[1][2],s=i.absoluteTransform[1][2];return Math.abs(r-s)>Math.min(n.height,i.height)/2?r-s:n.absoluteTransform[0][2]-i.absoluteTransform[0][2]})}async function pe({columns:t,rows:e,images:n,opts:i}){let r=figma.currentPage.selection;if(!r.length)throw new Error("先在画布上选中模板（组件、组件集、实例或画框）");let s=new Map,p=o=>s.set(o,(s.get(o)||0)+1),a=[],c=null;if(i.fillTarget==="selection"){let o=r.length===1&&"children"in r[0]&&r[0].type!=="INSTANCE"&&r[0].type!=="COMPONENT"&&r[0].type!=="COMPONENT_SET"?r[0].children.filter(h=>h.visible):[...r];a=me(o),a.length!==e.length&&p(`选中了 ${a.length} 个，表格有 ${e.length} 行，按较少的 ${Math.min(a.length,e.length)} 个填充`)}else{if(r.length>1)throw new Error("「复制模板」模式只能选中一个模板");let o=r[0],h;if(o.type==="COMPONENT_SET"){let M=o.defaultVariant||o.children[0];h=()=>M.createInstance()}else if(o.type==="COMPONENT")h=()=>o.createInstance();else if("clone"in o)h=()=>o.clone();else throw new Error("选中的图层不能复制");c=figma.createFrame(),c.name=`生成结果 · ${e.length} 个`,c.layoutMode="HORIZONTAL",c.layoutWrap="WRAP",c.primaryAxisSizingMode="FIXED",c.counterAxisSizingMode="AUTO";let E=Math.max(0,Number(i.gap)||0);c.itemSpacing=E,c.counterAxisSpacing=E,c.fills=[];let d=Math.max(1,Math.min(e.length,Number(i.gridColumns)||4));c.resize(d*o.width+(d-1)*E,Math.max(1,o.height));let b=o.absoluteBoundingBox||{x:o.x,y:o.y,width:o.width};c.x=b.x+b.width+120,c.y=b.y,figma.currentPage.appendChild(c);for(let M=0;M<e.length;M++){let T=h();c.appendChild(T),a.push(T)}}let l=Math.min(a.length,e.length);for(let o=0;o<l;o++){if(O)throw new Error("已取消");await ue(a[o],e[o],t,n,i,p),(o%5===4||o===l-1)&&(G(o+1,l,"正在填充"),await X())}return{nodes:c?[c]:a.slice(0,l),count:l,warnings:[...s].map(([o,h])=>h>1?`${o}（${h} 处）`:o)}}async function J(){let t=figma.currentPage.selection,e=t[0],n=[],i=[];if(t.length===1){let r=e.type==="COMPONENT_SET"?e.defaultVariant||e.children[0]:e;n=[...new Set(q(r,"#").map(a=>a.key))];let s=e.type==="INSTANCE"?await e.getMainComponentAsync().catch(()=>null):null,p=e.type==="COMPONENT_SET"?e.componentPropertyDefinitions:s&&s.parent&&s.parent.type==="COMPONENT_SET"?s.parent.componentPropertyDefinitions:null;p&&(i=Object.entries(p).filter(([,a])=>a.type==="VARIANT").map(([a,c])=>`${a}：${(c.variantOptions||[]).join(" / ")}`))}return{count:t.length,name:e?e.name:"",kind:e?e.type:"",bound:n,variants:i}}figma.on("selectionchange",async()=>I("selection",{selection:await J()}));figma.ui.onmessage=async t=>{if(!K(t))try{switch(t.type){case"init":{let e=await figma.clientStorage.getAsync(W)||[],n=await figma.clientStorage.getAsync(V)||"";I("init",{presets:e,last:n,selection:await J()});break}case"save-presets":await figma.clientStorage.setAsync(W,t.presets||[]);break;case"last-preset":await figma.clientStorage.setAsync(V,t.id||"");break;case"resize":figma.ui.resize(Math.max(360,Math.min(900,t.width|0)),Math.max(480,Math.min(1200,t.height|0)));break;case"notify":figma.notify(String(t.text||""),{timeout:2500});break;case"cancel":O=!0;break;case"generate":{O=!1;let{mode:e}=t,n;if(e==="table"){let r=await oe(t),s=figma.viewport.center;r.x=Math.round(s.x-r.width/2),r.y=Math.round(s.y-Math.min(r.height,400)/2),figma.currentPage.appendChild(r),n={nodes:[r],count:t.rows.length,warnings:[]}}else n=await pe(t);figma.currentPage.selection=n.nodes,figma.viewport.scrollAndZoomIntoView(n.nodes);let i=e==="table"?`已生成 ${n.count} 行表格`:`已填充 ${n.count} 个`;figma.notify(i),I("done",{text:i,warnings:n.warnings});break}default:break}}catch(e){I("error",{text:e&&e.message?e.message:String(e)})}};})();

}
"use strict";
(() => {
  // src/update/protocol.ts
  var LOADER_VERSION = 1;
  function compareVersions(a, b) {
    const pa = a.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = b.replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  // src/loader.ts
  var PKG_KEY = "rako-update";
  var BOOT_KEY = "rako-update-boot";
  var MAX_SIZE = 8 * 1024 * 1024;
  var VERSION_RE = /^\d+\.\d+\.\d+$/;
  function isPackage(v) {
    const p = v;
    return !!p && typeof p.version === "string" && VERSION_RE.test(p.version) && typeof p.app === "string" && typeof p.ui === "string" && p.app.length > 0 && p.ui.length > 0 && p.app.length <= MAX_SIZE && p.ui.length <= MAX_SIZE;
  }
  var storage = figma.clientStorage;
  var launched = false;
  var safe = (p, fallback) => p.catch(() => fallback);
  async function boot() {
    const [stored, bootRec] = await Promise.all([
      safe(storage.getAsync(PKG_KEY), void 0),
      safe(storage.getAsync(BOOT_KEY), void 0)
    ]);
    let pkg = isPackage(stored) && compareVersions(stored.version, "1.1.0") > 0 ? stored : null;
    let fallback;
    if (pkg && bootRec && bootRec.version === pkg.version && bootRec.ok === false) {
      fallback = pkg.version;
      pkg = null;
    }
    if (!pkg && stored !== void 0) {
      await safe(storage.deleteAsync(PKG_KEY), void 0);
      await safe(storage.deleteAsync(BOOT_KEY), void 0);
    }
    const env = {
      loader: LOADER_VERSION,
      builtin: "1.1.0",
      running: "1.1.0",
      source: "builtin",
      cached: pkg ? pkg.version : null,
      manifest: "e4a7dd08783ef158de5bbc0b4f44e8423b1553051f4ce7520b58a43ba9dd08f9",
      fallback
    };
    let started = false;
    if (pkg) {
      await safe(storage.setAsync(BOOT_KEY, { version: pkg.version, ok: false }), void 0);
      try {
        const run = new Function("__html__", pkg.app);
        launched = true;
        run(pkg.ui);
        started = true;
        env.running = pkg.version;
        env.source = "update";
      } catch (err) {
        console.error("[热更新] 新版本启动失败，改用内置版本", err);
        env.fallback = pkg.version;
        env.cached = null;
        await safe(storage.deleteAsync(PKG_KEY), void 0);
        await safe(storage.deleteAsync(BOOT_KEY), void 0);
      }
    }
    if (!started) {
      launched = true;
      __rakoBuiltinApp(__html__);
    }
    listen(env);
  }
  function listen(env) {
    const post = (msg) => figma.ui.postMessage(msg);
    figma.ui.on("message", (msg) => {
      if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("upd:")) return;
      if (msg.type === "upd:hello") {
        if (env.source === "update") storage.setAsync(BOOT_KEY, { version: env.running, ok: true }).catch(() => {
        });
        post({ type: "upd:env", env });
      } else if (msg.type === "upd:store") {
        const pkg = msg.pkg;
        if (!isPackage(pkg)) {
          post({ type: "upd:store-failed", message: "新版本文件不完整" });
          return;
        }
        storage.setAsync(PKG_KEY, { version: pkg.version, app: pkg.app, ui: pkg.ui }).then(() => storage.deleteAsync(BOOT_KEY)).then(() => {
          env.cached = pkg.version;
          post({ type: "upd:stored", version: pkg.version });
        }).catch((err) => post({ type: "upd:store-failed", message: "保存新版本失败：" + ((err == null ? void 0 : err.message) || err) }));
      } else if (msg.type === "upd:restart") {
        figma.closePlugin(env.cached ? `已更新到 v${env.cached}，请重新打开插件（⌥⌘P / Ctrl+Alt+P 可快速重新运行）` : void 0);
      } else if (msg.type === "upd:reset") {
        Promise.all([storage.deleteAsync(PKG_KEY), storage.deleteAsync(BOOT_KEY)]).catch(() => {
        }).then(() => {
          env.cached = null;
          post({ type: "upd:env", env });
        });
      }
    });
  }
  boot().catch((err) => {
    console.error("[热更新] 启动器出错", err);
    if (launched) return;
    launched = true;
    try {
      __rakoBuiltinApp(__html__);
    } catch (e) {
      figma.closePlugin("插件启动失败：" + ((e == null ? void 0 : e.message) || e));
    }
  });
})();

})();
