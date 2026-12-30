const $ = selector => document.querySelector(selector)
const paths = {
  back:'M20 12H4m7-7-7 7 7 7', down:'m6 9 6 6 6-6',
  external:'M5 19 19 5M6 5h13v13', close:'M5 5l14 14M5 19 19 5',
  link:'M10 13a5 5 0 0 0 7.55.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.55-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  search:'M17 17l4 4M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0',
  doc:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8M8 16h5',
  edit:'m15 5 4 4M4 16 17 3a2.8 2.8 0 0 1 4 4L8 20l-5 1z',
  check:'m5 12 4 4 10-10'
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
const validPrd = value => typeof value==='string' && /^https:\/\/[a-z0-9][a-z0-9-]*\.feishu\.cn\/(?:wiki|docx)\/[a-zA-Z0-9]+(?:#[a-zA-Z0-9_-]+)?$/.test(value)
const prdKey = v => 'compare-prd-'+v.id
function localPrd(v) {
  try { return localStorage.getItem(prdKey(v)) } catch { return null }
}
function editPrd(v, current, refresh) {
  const dialog=document.createElement('dialog')
  dialog.className='prd-dialog'
  dialog.setAttribute('aria-labelledby','prd-title')
  dialog.innerHTML='<form novalidate><strong id="prd-title"></strong><p></p>'+
    '<label for="prd-url">飞书文档链接</label><input id="prd-url" type="url" autocomplete="off" placeholder="粘贴飞书文档或知识库链接" autofocus>'+
    '<div role="alert"></div><div class="hint">仅保存在当前浏览器，分享版本时不会带上此链接。</div>'+
    '<div class="buttons"><button type="button" class="remove">解除关联</button><button type="button" class="cancel">取消</button><button type="submit">保存</button></div></form>'
  const form=dialog.querySelector('form'), input=form.querySelector('input'), error=form.querySelector('[role=alert]')
  form.querySelector('strong').textContent=current?'修改 PRD 链接':'关联 PRD'
  form.querySelector('p').textContent=v.name+' · '+v.id
  input.value=current
  function save(link) {
    try {
      if(link) localStorage.setItem(prdKey(v),link)
      else localStorage.removeItem(prdKey(v))
    } catch {
      error.textContent='无法保存，请允许浏览器使用本地存储后重试。'
      return
    }
    dialog.close()
    refresh()
  }
  form.onsubmit=e=>{
    e.preventDefault()
    const link=input.value.trim().replace(/\?[^#]*/, '')
    if(!validPrd(link)) {
      error.textContent='请粘贴飞书文档或知识库的完整 HTTPS 链接。'
      input.focus()
      return
    }
    save(link)
  }
  input.oninput=()=>{error.textContent=''}
  form.querySelector('.remove').hidden=!current
  form.querySelector('.remove').onclick=()=>save('')
  form.querySelector('.cancel').onclick=()=>dialog.close()
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog)
  dialog.showModal()
}
function prdControl(v) {
  const group=document.createElement('div')
  group.className='prd'
  group.dataset.version=v.id
  function render(){
    const published=validPrd(v.publicPrd)
    const link=published?v.publicPrd:localPrd(v)
    const hasLink=validPrd(link)
    group.replaceChildren()
    if(hasLink) {
      const a=document.createElement('a')
      a.href=link
      a.target='_blank'
      a.rel='noopener noreferrer'
      a.title='打开 PRD'+(published?'':'（仅本机）')
      a.setAttribute('aria-label','打开 PRD '+v.name)
      a.innerHTML=icon('doc')+'PRD'+icon('external')
      group.append(a)
    }
    if(!published) {
      const b=document.createElement('button')
      b.title=hasLink?'修改或解除本机关联':'在本机关联 PRD'
      b.setAttribute('aria-label',b.title+' '+v.name)
      b.innerHTML=hasLink?icon('edit'):icon('doc')+'关联 PRD'
      b.onclick=()=>editPrd(v,hasLink?link:'',()=>{render();group.firstChild.focus()})
      group.append(b)
    }
  }
  group.refresh=render
  render()
  return group
}
window.addEventListener('storage',e=>{
  if(!e.key || e.key.startsWith('compare-prd-')) document.querySelectorAll('.prd').forEach(g=>g.refresh())
})

function center(list,live) {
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
      row.querySelector('.actions').prepend(prdControl(v))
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
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && pop.open){pop.open=false;$('summary').focus()}})
  window.addEventListener('blur',()=>{if(document.activeElement===frame)pop.open=false})
  $('.share').before(prdControl(active))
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
