const $ = selector => document.querySelector(selector)
const rail = $('.rail')
function arrows(){
  $('#prev').hidden = rail.scrollLeft < 2
  $('#next').hidden = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2
}
rail.onscroll = window.onresize = window.onload = arrows
for (const [id, direction] of [['prev',-1],['next',1]]) {
  $('#'+id).onclick = () => rail.scrollBy({left:direction * rail.clientWidth *.75,behavior:'smooth'})
}
const viewer = $('#viewer'), video = $('video'), photo = $('dialog img')
const images = [...rail.querySelectorAll('img')]
let current
function show(index){
  current = (index + images.length) % images.length
  video.hidden = index !== null
  photo.hidden = $('#back').hidden = $('#forward').hidden = !video.hidden
  if(video.hidden){
    photo.src = images[current].src
    photo.alt = images[current].alt
  }
  if(!viewer.open) viewer.showModal()
  if(!video.hidden) video.play().catch(()=>{})
}
images.forEach((img,i)=>img.parentNode.onclick=()=>show(i))
$('#trailer').onclick=()=>show(null)
$('#close').onclick=()=>viewer.close()
viewer.onclose=()=>video.pause()
$('#back').onclick=()=>show(current-1)
$('#forward').onclick=()=>show(current+1)
viewer.onkeydown=e=>{
  if(video.hidden && e.key==='ArrowRight') show(current+1)
  if(video.hidden && e.key==='ArrowLeft') show(current-1)
}
$('#more').onclick=()=>{
  const description=$('#description')
  description.hidden=!description.hidden
  $('#more').setAttribute('aria-expanded',!description.hidden)
}
function navigate(){
  document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash===(location.hash||'#top')))
  if(location.hash==='#support') $('#support').open=true
}
window.onhashchange=navigate
navigate()
let timer
function notify(message){
  const toast=$('[role=status]')
  toast.textContent=message
  toast.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>toast.hidden=true,3000)
}
$('#send').onclick=async()=>{
  const url=location.protocol==='file:'?'https://www.easyqr.my/download/':location.href.split('#')[0]
  try{
    if(navigator.share) return await navigator.share({title:document.title,url})
    await navigator.clipboard.writeText(url)
    notify('Link copied')
  }catch(e){if(e.name!=='AbortError') prompt('Copy this link',url)}
}
function saved(on){
  $('#save').setAttribute('aria-pressed',on)
  $('#save span').textContent=on?'In wishlist':'Add to wishlist'
}
try{saved(localStorage.easyqrWishlist==='yes')}catch{}
$('#save').onclick=()=>{
  const on=$('#save').getAttribute('aria-pressed')!=='true'
  try{
    localStorage.easyqrWishlist=on?'yes':'no'
    saved(on)
    notify(on?'Saved in this browser':'Removed from wishlist')
  }catch{notify('Browser storage unavailable')}
}
