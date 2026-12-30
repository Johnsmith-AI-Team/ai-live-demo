const $ = selector => document.querySelector(selector)
const paths = {
  back:'M20 12H4m7-7-7 7 7 7', down:'m6 9 6 6 6-6', arrow:'M4 12h16m-7-7 7 7-7 7',
  external:'M5 19 19 5M6 5h13v13', close:'M5 5l14 14M5 19 19 5',
  link:'M10 13a5 5 0 0 0 7.55.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.55-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  pin:'M6 3h12l-2 8 4 4H4l4-4zM12 15v6', search:'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  check:'m5 12 4 4 10-10', zoom:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'
}
const icon = key => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[key]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(n => n.innerHTML=icon(n.dataset.icon))
let timer
async function copy(href) {
  const url = new URL(href, location.href).href
  try { await navigator.clipboard.writeText(url) }
  catch { window.prompt('复制链接',url); return }
  clearTimeout(timer)
  $('#toast').hidden=false
  $('#toast').textContent='链接已复制'
  timer=setTimeout(()=>$('#toast').hidden=true,1800)
}
const esc = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const url = (v, hash=v.route) => v.id+'/?lang=zh'+hash
const stamp = v => '<time>'+v.date+'</time><code>'+v.id+'</code>'
function center(list,live) {
  const featured = list.find(v=>v.pinned && v.online)
  if (featured) {
    const v=featured, box=$('#featured')
    box.hidden=false
    box.innerHTML='<div class="intro"><div class="eyebrow">'+icon('pin')+'重点版本</div><h2>'+esc(v.name)+'</h2><p>'+esc(v.note)+'</p><a class="primary" href="'+url(v)+'">打开此版本 '+icon('arrow')+'</a></div>'+
      '<button class="preview" aria-label="放大查看重点版本截图"><img src="shots/'+v.id+'-feature.png" alt="展开后的资料来源"><span>'+icon('zoom')+'</span></button>'
    box.querySelector('button').onclick=()=>show(v)
  }
  const dialog=$('dialog')
  dialog.onclick=e=>{if(e.target===dialog) dialog.close()}
  function show(v) {
    dialog.querySelector('strong').textContent=v.name+'  ·  '+v.id
    dialog.querySelector('img').src='shots/'+v.id+'.jpg'
    dialog.showModal()
  }
  let filter='all'
  const groups={all:list,online:list.filter(v=>v.online),archive:list.filter(v=>!v.online)}
  const input=$('input'), rows=$('#rows')
  function render() {
    const term=input.value.toLowerCase().trim()
    const found=groups[filter].filter(v=>[v.id,v.name,v.note,v.date,v.kind].join(' ').toLowerCase().includes(term))
    rows.replaceChildren()
    for (const v of found) {
      const row=document.createElement('article')
      const label=esc(v.name)
      const tag=v.id===live?'<small class="current">主站同版</small>':v.pinned?'<small class="pinned">重点版本</small>':!v.online?'<small>已归档</small>':''
      row.innerHTML='<button class="thumb" aria-label="查看截图 '+label+'"><img loading="lazy" alt="" src="shots/'+v.id+'.jpg"></button>'+
        '<div class="info"><div class="title">'+(v.online?'<a href="'+url(v)+'">'+label+'</a>':label)+tag+'</div><p>'+esc(v.note)+'</p></div>'+
        '<div class="date">'+stamp(v)+'</div><div class="actions">'+(v.online?'<button class="copy" title="复制链接" aria-label="复制链接 '+label+'">'+icon('link')+'</button><a class="enter" href="'+url(v)+'">打开 '+icon('external')+'</a>':'<button class="archived">查看截图</button>')+'</div>'
      row.querySelectorAll('.thumb,.archived').forEach(b=>b.onclick=()=>show(v))
      if(v.online) row.querySelector('.copy').onclick=()=>copy(url(v))
      rows.append(row)
    }
    if (!found.length) {
      rows.innerHTML='<div class="empty">'+(term?'没有找到匹配的版本':'暂时没有归档版本')+'<button>查看全部版本</button></div>'
      rows.querySelector('button').onclick=()=>{input.value='';$('.tabs button').click()}
    }
  }
  const buttons=document.querySelectorAll('.tabs button')
  for (const btn of buttons) {
    btn.innerHTML+=' <span>'+groups[btn.dataset.filter].length+'</span>'
    btn.onclick=()=>{
      filter=btn.dataset.filter
      buttons.forEach(b=>b.setAttribute('aria-pressed',String(b===btn)))
      render()
    }
  }
  input.oninput=render
  render()
}
function viewer(list) {
  const id=location.pathname.split('/').filter(Boolean).at(-1)
  const active=list.find(v=>v.id===id && v.online)
  if(!active) return location.replace('../')
  const frame=$('iframe'), pop=$('details'), menu=$('#menu')
  const lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'zh'
  document.title=active.name+' · '+id
  $('#current').textContent=active.name
  function refresh() {
    const hash=location.hash || active.route
    for(const a of menu.querySelectorAll('a')) a.href='../'+a.dataset.id+'/?lang='+lang+hash
    $('.live').href='../../?lang='+lang+hash
    for(const a of document.querySelectorAll('.shortcuts a')) a.classList.toggle('active',a.hash.split('?')[0]===hash.split('?')[0])
  }
  for(const v of list.filter(v=>v.online)) {
    const a=document.createElement('a')
    a.dataset.id=v.id
    a.innerHTML='<div>'+esc(v.name)+'<div class="meta">'+stamp(v)+'</div></div>'
    if(v.id===id){a.setAttribute('aria-current','page');a.innerHTML+=icon('check');a.onclick=e=>{e.preventDefault();pop.open=false}}
    menu.append(a)
  }
  document.addEventListener('click',e=>{if(!pop.contains(e.target))pop.open=false})
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){pop.open=false;$('summary').focus()}})
  window.addEventListener('blur',()=>{if(document.activeElement===frame)pop.open=false})
  $('.share').onclick=()=>copy(location.href)
  if(!location.hash) history.replaceState(null,'',active.route)
  refresh()
  window.onhashchange=()=>{
    if(frame.contentWindow.location.hash!==location.hash) frame.contentWindow.location.hash=location.hash
    refresh()
  }
  frame.onload=()=>{
    const win=frame.contentWindow
    function sync(){
      if(win.location.hash && win.location.hash!==location.hash) history.replaceState(null,'',win.location.hash)
      refresh()
    }
    win.addEventListener('hashchange',sync)
    sync()
    if(active.pinned && location.hash.startsWith('#/kb/pk')){
      let tries=0
      const t=setInterval(()=>{
        const el=frame.contentDocument.querySelector('details.kf-sources')
        if(el){el.open=true; el.scrollIntoView({block:'end'}); clearInterval(t)}
        if(++tries>50) clearInterval(t)
      },100)
    }
  }
  frame.src='./app.html?lang='+lang+location.hash
}
async function start(){
  const inside=!!$('iframe')
  const res=await fetch((inside?'../':'')+'versions.json',{cache:'no-cache'})
  if(!res.ok) throw Error('versions')
  const list=await res.json()
  if(inside)return viewer(list)
  const live=await fetch('../version.txt',{cache:'no-cache'}).then(r=>r.text()).catch(()=>'')
  center(list,live.trim())
}
start().catch(()=>{($('#rows')||$('#current')).textContent='版本列表加载失败，请刷新重试'})
