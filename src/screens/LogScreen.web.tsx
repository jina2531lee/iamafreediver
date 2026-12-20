import React from 'react';

const key = 'deeplog.dives.v1';
type Dive = { id:string; date:string; depth:number; seconds:number; note:string; updated:string };

function valid(d:Dive) {
  return d && typeof d.id==='string' && /^[a-f0-9-]{36}$/.test(d.id)
    && typeof d.date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)
    && new Date(d.date).toISOString().startsWith(d.date)
    && Number.isFinite(d.depth) && d.depth>=0 && d.depth<=500
    && Number.isInteger(d.seconds) && d.seconds>0 && d.seconds<=86400
    && typeof d.note==='string' && d.note.length<=2000
    && typeof d.updated==='string' && Number.isFinite(Date.parse(d.updated));
}

function parse(raw:string):Dive[] {
  const a = JSON.parse(raw);
  if (!Array.isArray(a) || !a.every(valid) || new Set(a.map(d=>d.id)).size!==a.length)
    throw Error('Invalid log');
  return a;
}

function mount(root:HTMLElement) {
  root.innerHTML = `
  <style>
  .dl{background:#020617;color:#e2e8f0;overflow:auto;flex:1;min-height:0;color-scheme:dark;font:15px/1.5 system-ui}
  .dl main{max-width:600px;margin:auto;padding:20px}
  .dl form,.dl article{background:#0f1d32;border-radius:16px;padding:16px;margin-bottom:14px}
  .dl label{display:block;margin-bottom:12px}
  .dl input,.dl textarea{display:block;width:100%;box-sizing:border-box;background:#071122;color:white;font:inherit;font-size:16px;border:1px solid #475569;border-radius:8px;padding:10px}
  .dl button{cursor:pointer;border:0;border-radius:9px;background:#203450;color:white;padding:11px 16px;margin:4px 8px 4px 0;font:inherit}
  .dl button[type=submit]{background:#67e8f9;color:#082f49;font-weight:bold}
  .dl output{display:block;color:#67e8f9;margin:12px 0}
  .dl article p{white-space:pre-wrap;overflow-wrap:anywhere}
  </style>
  <main><h1>다이빙 로그</h1>
  <p>이 브라우저에만 저장돼요. 사이트 데이터를 지우기 전에 백업해 주세요.</p>
  <form>
  <label>다이빙 날짜<input name="date" type="date" required></label>
  <label>최대 수심 (m)<input name="depth" type="number" required min="0" max="500" step="any" inputmode="decimal"></label>
  <label>잠수 시간 (초)<input name="seconds" type="number" required min="1" max="86400" inputmode="numeric"></label>
  <label>메모<textarea name="note" maxlength="2000" rows="2"></textarea></label>
  <button type="submit">기록 저장</button><button type="reset">초기화</button></form>
  <button id="backup">백업 다운로드</button><button id="restore">백업 불러오기</button>
  <input type="file" accept=".json" style="display:none">
  <output role="status"></output><h2></h2><section></section></main>`;
  const form=root.querySelector('form')!;
  const file=root.querySelector<HTMLInputElement>('input[type=file]')!;
  const status=root.querySelector('output')!;
  const list=root.querySelector('section')!;
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
  field('date').defaultValue=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
  let rows:Dive[]=[], editing='', snapshot:string|null=null, ready=false;
  function save(next:Dive[]) {
    try {
      if(!ready || localStorage.getItem(key)!==snapshot) {
        status.value='기록 상태가 바뀌었어요. 새로고침 후 다시 시도하세요.'; return false;
      }
      const raw=JSON.stringify(next);
      parse(raw);
      localStorage.setItem(key,raw);
      snapshot=raw; rows=next;
    } catch { status.value='저장 실패. 입력값과 브라우저 저장 공간을 확인하세요.'; return false; }
    render(); status.value='이 브라우저에 저장했어요.'; return true;
  }
  function render(){
    root.querySelector('h2')!.textContent='내 기록 · '+rows.length+'회';
    list.replaceChildren();
    for(const d of [...rows].sort((a,b)=>b.date.localeCompare(a.date)||b.updated.localeCompare(a.updated))){
      const card=document.createElement('article');
      const title=document.createElement('strong');
      title.textContent=d.date+'  ·  '+d.depth+' m  ·  '+Math.floor(d.seconds/60)+'분 '+d.seconds%60+'초';
      const note=document.createElement('p'); note.textContent=d.note;
      const edit=document.createElement('button'); edit.textContent='수정';
      edit.onclick=()=>{
        editing=d.id;
        for(const k of ['date','depth','seconds','note'] as const) field(k).value=String(d[k]);
        form.querySelector('button')!.textContent='수정 저장'; form.scrollIntoView();
      };
      const del=document.createElement('button'); del.textContent='삭제';
      del.onclick=()=>{
        if(confirm(d.date+' 기록을 삭제할까요?') && save(rows.filter(r=>r.id!==d.id)) && editing===d.id) form.reset();
      };
      card.append(title,note,edit,del); list.append(card);
    }
  }
  form.onreset=()=>{editing='';form.querySelector('button')!.textContent='기록 저장'};
  form.onsubmit=e=>{
    e.preventDefault();
    const id=editing||Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,'0')).join('');
    const d={id,date:field('date').value,depth:Number(field('depth').value),seconds:Number(field('seconds').value),note:field('note').value,updated:new Date().toISOString()};
    if(save([...rows.filter(r=>r.id!==id),d])) form.reset();
  };
  root.querySelector<HTMLButtonElement>('#backup')!.onclick=()=>{
    if(!ready || !rows.length){status.value='백업할 기록이 없어요.';return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify({version:1,dives:rows})],{type:'application/json'}));
    a.download='DeepLog-'+field('date').defaultValue+'.json'; a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  root.querySelector<HTMLButtonElement>('#restore')!.onclick=()=>file.click();
  file.onchange=async()=>{
    const f=file.files?.[0]; if(!f)return;
    file.value='';
    try{
      if(f.size>16000000)throw Error();
      const data=JSON.parse(await f.text());
      if(data.version!==1)throw Error();
      const ids=new Set(rows.map(r=>r.id));
      const extra=parse(JSON.stringify(data.dives)).filter(r=>!ids.has(r.id));
      if(!extra.length){status.value='추가할 새 기록이 없어요.';return}
      if(confirm('기존 기록은 유지하고 새 기록 '+extra.length+'개를 추가할까요?'))save([...rows,...extra]);
    }catch{status.value='올바른 딥로그 백업 파일을 선택하세요.'}
  };
  try{
    snapshot=localStorage.getItem(key);
    rows=parse(snapshot??'[]'); ready=true; render();
  }catch{status.value='기록을 읽지 못했어요. 기존 데이터 보호를 위해 저장을 중단했어요.'}
}

export function LogScreen(){
  const ref=React.useRef<HTMLDivElement>(null);
  React.useEffect(()=>{if(ref.current)mount(ref.current)},[]);
  return React.createElement('div',{ref,className:'dl'});
}
