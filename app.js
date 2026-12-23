"use strict";
const $=id=>document.getElementById(id);let token=null,role=null,hits=[],lastQuestion="",demo=false;
const cfg=window.RAG_CONFIG||{};
function validConfig(){return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url||"") && /^sb_publishable_/.test(cfg.publishableKey||"")}
function status(text,error=false){$("message").textContent=text;$("message").className=error?"error":""}
async function req(path,body){const headers={apikey:cfg.publishableKey,"Content-Type":"application/json"};if(token)headers.Authorization="Bearer "+token;const res=await fetch(cfg.url+path,{method:body===undefined?"GET":"POST",headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",redirect:"error"});if(!res.ok)throw new Error(res.status===401?"登录已过期或账号密码不正确，请重新登录。":"请求失败 HTTP "+res.status+"，请联系管理员确认权限。");return res.json()}
function clearHits(){hits=[];lastQuestion="";$("results").replaceChildren();$("count").textContent="";$("confirm").checked=false;$("copy").disabled=true;$("packet").hidden=true;$("packet").value=""}
function make(tag,value,parent){const el=document.createElement(tag);el.textContent=value;parent.appendChild(el);return el}
function loggedIn(text){$("login").hidden=true;$("library").hidden=false;$("account").hidden=false;$("who").textContent=text;clearHits()}
function logout(){const old=token;token=null;role=null;demo=false;clearHits();$("question").value="";$("keywords").value="";$("email").value="";$("password").value="";$("login").hidden=false;$("library").hidden=true;$("account").hidden=true;status("已退出，当前页面证据已清除。");if(old&&validConfig())fetch(cfg.url+"/auth/v1/logout",{method:"POST",headers:{apikey:cfg.publishableKey,Authorization:"Bearer "+old},redirect:"error"}).catch(()=>{})}
function terms(s){const a=(s.toLowerCase().match(/[a-z0-9]+(?:[-.][a-z0-9]+)*|[\u3400-\u9fff]+/g)||[]);const out=[];for(const w of a){if(/^[\u3400-\u9fff]+$/.test(w)){if(w.length<=10)out.push(w);for(let i=0;i<w.length-1;i++)out.push(w.slice(i,i+2));if(w.length===1)out.push(w)}else out.push(w)}return [...new Set(out)].slice(0,30)}
const examples=[{id:1,title:"P0000 虚构示例 A：环氧界面",page:1,doi:"",body:"【P0000】虚构示例 A：环氧界面\n作者：Example et al.\n年份：2026\n期刊：演示期刊\n主题：此段为演示，不是论文事实。",allow_ai_export:true},{id:2,title:"P0000 虚构示例 B：组内笔记",page:1,doi:"",body:"【P0000】虚构示例 B：组内笔记\n主题：未公开笔记示例，说明受限内容只能组内阅读。",allow_ai_export:false}];
function splitTitle(t){const m=/^(P\d{4})\s+(.*)$/.exec(t||"");return m?{pid:m[1],title:m[2]}:{pid:"",title:t||""}}
function kindOf(h){if(h.page===1)return"题录";if(h.page===2)return"性能测量";if(h.page===3)return"样本配方";return"片段"}
function renderBody(parent,body){
  const lines=String(body||"").split("\n").map(s=>s.trim()).filter(Boolean);
  for(const line of lines){
    if(/^【P\d{4}/.test(line))continue;
    const kv=/^([^：:]{1,12})[：:]\s*(.+)$/.exec(line);
    if(kv){const row=make("div","",parent);row.className="kv";make("b",kv[1],row);make("span",kv[2],row)}
    else{const row=make("div",line,parent);row.className="rowline"}
  }
}
function render(){const r=$("results");r.replaceChildren();$("count").textContent="("+hits.length+")";
  for(const h of hits){
    const box=make("article","",r);box.className="hit";
    const head=make("div","",box);head.className="hit-head";
    const t=splitTitle(h.title);
    if(t.pid)make("span",t.pid,head).className="pid";
    make("strong",t.title,head);
    make("span",kindOf(h),head).className="kind";
    if(h.doi)make("div","DOI: "+h.doi,box).className="doi";
    const bodyEl=make("div","",box);bodyEl.className="hit-body";renderBody(bodyEl,h.body);
    const badge=make("span",h.allow_ai_export?"允许 AI 导出":"仅限组内阅读",box);
    badge.className="badge"+(h.allow_ai_export?"":" lock");
    if(h.allow_ai_export){const l=make("label","",box);l.className="check";const c=document.createElement("input");c.type="checkbox";c.dataset.id=String(h.id);c.onchange=()=>{$("confirm").checked=false;$("packet").hidden=true;$("packet").value="";check()};l.append(c);make("span","加入证据包",l)}
  }
  if(!hits.length)make("p","没有匹配段落。尝试更短的英文关键词。",r)}
function selected(){const ids=new Set(Array.from(document.querySelectorAll("#results input:checked")).map(el=>el.dataset.id));return hits.filter(h=>h.allow_ai_export&&ids.has(String(h.id)))}
function check(){$("copy").disabled=!$('confirm').checked||selected().length===0}
function packet(question,refs){return "请仅利用以下资料回答问题，区分论文结论和推断，逐条引用[编号]、论文名与页序；证据不足时明确说明，不要编造数据。\n\n问题："+question+"\n\n证据：\n"+refs.map((h,i)=>"["+(i+1)+"] "+h.title+" | "+kindOf(h)+(h.doi?" | DOI "+h.doi:"")+"\n"+h.body).join("\n\n")}
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!validConfig()){status("尚未连接 Supabase。请先由管理员完成配置，或查看演示。",true);return}try{const data=await req("/auth/v1/token?grant_type=password",{email:$("email").value,password:$("password").value});token=data.access_token;$("password").value="";const m=await req("/rest/v1/rag_members?select=role");if(m.length!==1){logout();status("账号未加入课题组白名单，请联系管理员。",true);return}role=m[0].role;loggedIn(role==="admin"?"管理员":"课题组成员");status("已连接私有数据库。")}catch(e){token=null;role=null;$("password").value="";status(e.message,true)}});
$("demo").onclick=()=>{demo=true;loggedIn("演示模式（虚构数据）");status("本演示不连接数据库，也不会向 AI 发送数据。");};
$("logout").onclick=logout;$("confirm").onchange=check;
$("question").oninput=$("keywords").oninput=clearHits;
$("search").onclick=async()=>{const q=$("question").value.trim(),k=$("keywords").value.trim();if(!q){status("先输入问题",true);return}const ts=terms(k||q);if(!ts.length){status("请填写检索关键词",true);return}clearHits();$("search").disabled=true;try{const result=demo?examples:await req("/rest/v1/rpc/rag_search",{terms:ts,hit_limit:12});if(q!==$("question").value.trim()||k!==$("keywords").value.trim())return;hits=result;lastQuestion=q;render();status("检索完成。没有向第三方 AI 发送内容。")}catch(e){status(e.message,true)}finally{$("search").disabled=false}};
$("copy").onclick=async()=>{const refs=selected();if(!$('confirm').checked||!refs.length)return;const p=packet(lastQuestion,refs);$("packet").value=p;$("packet").hidden=false;try{await navigator.clipboard.writeText(p);status("已复制。粘贴到你自己的 AI 对话中即可。")}catch(e){$("packet").focus();$("packet").select();status("自动复制不可用，请手动复制文本框内容。")}$("confirm").checked=false;check()};
if(!validConfig())status("当前尚未连接正式数据库，可先进入演示。");
