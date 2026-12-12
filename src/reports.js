import { request } from './api-client.js';
import { icon } from '@fortawesome/fontawesome-svg-core';
import { faUsers, faQrcode, faCircleCheck, faUserLock } from '@fortawesome/free-solid-svg-icons';

const get = id => document.getElementById(id);
const colors = ['var(--navy)','var(--red)','var(--gold)','#7777ae','#ff9797'];
let revision = 0;
function element(tag,text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function line(...values) {
  const row = element('div','');
  row.className = 'line';
  values.forEach(value => row.append(element('span',value)));
  return row;
}
function chart(rows) {
  const n = rows.length / 2;
  const max = Math.max(1,...rows.map(r=>r.codes));
  const series = [rows.slice(n),rows.slice(0,n)];
  const path = items => items.map((r,i)=>[40+i*540/(n-1),190-r.codes*165/max]);
  const [current,previous] = series.map(path);
  const total = items => items.reduce((sum,item)=>sum+item.codes,0);
  get('comparison').textContent = `Current period: ${total(series[0])}   ·   Previous: ${total(series[1])}   ·   UTC`;
  const ticks = [0,Math.ceil(max/2),max].filter((v,i,a)=>a.indexOf(v)===i);
  const y = v=>190-v*165/max;
  get('trend').innerHTML = `<svg viewBox="0 0 600 225" role="img" aria-label="Daily QR saves compared with the previous period">
    <defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="var(--navy)" stop-opacity=".32"/><stop offset="1" stop-color="var(--navy)" stop-opacity=".02"/></linearGradient></defs>
    ${ticks.map(t=>`<path stroke="#dee6f4" d="M40 ${y(t)}h540"/><text x="0" y="${y(t)+5}">${t}</text>`).join('')}
    <polygon fill="url(#fade)" points="40,190 ${current.join(' ')} 580,190"/>
    <polyline points="${previous.join(' ')}" stroke="var(--red)" stroke-dasharray="5 5" stroke-width="3" fill="none"/>
    <polyline points="${current.join(' ')}" stroke="var(--navy)" stroke-width="3" fill="none"/>
    ${current.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="4" fill="var(--navy)"><title>${rows[n+i].day}: ${rows[n+i].codes} saves, previously ${rows[i].codes}</title></circle>
      ${i%Math.ceil(n/7)===0 ? `<text text-anchor="middle" x="${x}" y="219">${rows[n+i].day.slice(5)}</text>` : ''}`).join('')}
    </svg>`;
}
function breakdown(types) {
  const total = types.reduce((sum,row)=>sum+row.total,0);
  const ring = element('div','');
  ring.className = 'ring';
  ring.append(element('strong',total.toLocaleString()));
  const list = element('div','');
  const groups = types.slice(0,4);
  if (types.length > 4) groups.push({type:'Other',total:types.slice(4).reduce((s,r)=>s+r.total,0)});
  let offset = 0;
  const stops = groups.map(({type,total:count},i)=>{
    const percent = 100*count/total;
    const row = line(type,Math.round(percent)+'%');
    row.style.setProperty('--dot',colors[i]);
    list.append(row);
    const start = offset;
    offset += percent;
    return colors[i]+' '+start+'% '+offset+'%';
  });
  if (total) ring.style.background = 'conic-gradient('+stops.join(',')+')';
  else list.textContent = 'No saved codes yet.';
  get('breakdown').replaceChildren(ring,list);
}
function draw(data) {
  const {totals,latest,activity,daily,types} = data;
  const cards = [['Total users','users',faUsers],['Total QR codes','codes',faQrcode],['Active QR codes','active',faCircleCheck],['Suspended users','suspended',faUserLock]];
  get('metrics').replaceChildren(...cards.map(([label,key,symbol])=>{
    const card = element('div','');
    card.className = 'box';
    card.append(icon(symbol).node[0],element('span',label),element('strong',Number(totals[key]).toLocaleString()));
    return card;
  }));
  chart(daily);
  breakdown(types);
  get('latest').replaceChildren(line('Name','Type','Status'),...latest.map(item=>line(item.title,item.type,item.status)));
  get('events').replaceChildren(...activity.slice(0,5).map(item=>line(item.event,item.subject,new Date(item.created_at).toLocaleDateString())));
  if (!latest.length) get('latest').append('No saved codes yet.');
  get('export').onclick = () => {
    const rows = [['Metric','All time'],...cards.map(([label,key])=>[label,totals[key]]),
      [],['QR type','Codes'],...types.map(r=>[r.type,r.total]),[],['Date (UTC)','Users registered','Codes saved','Period'],
      ...daily.map((r,i)=>[r.day,r.users,r.codes,i<daily.length/2?'Previous':'Current'])];
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([rows.map(row=>row.join(',')).join('\r\n')],{type:'text/csv'}));
    link.download = 'easyqr-report-'+daily.at(-1).day+'.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  };
}
export function clearReport() {
  revision++;
  get('export').disabled = true;
  get('export').onclick = null;
  get('report-content').hidden = true;
  get('report-recovery').hidden = get('setup-library').hidden = true;
  for (const id of ['metrics','comparison','trend','breakdown','latest','events','audit-list']) get(id).replaceChildren();
}
export async function loadReport(audit) {
  clearReport();
  const current = revision;
  const message = get(audit?'audit-list':'report-message');
  get('report-title').textContent = location.hash === '#analytics' ? 'Analytics' : 'Admin dashboard';
  message.textContent = 'Loading…';
  try {
    const data = await request({action:audit?'admin_audit':'admin_report',days:Number(get('period').value)});
    if (current !== revision) return;
    message.textContent = '';
    get('health').textContent = 'Database connected';
    if (audit) {
      for (const row of data.rows) message.append(line(new Date(row.happened).toLocaleString(),row.actor,row.event.replaceAll('_',' '),'ID '+row.target));
      if (!data.rows.length) message.textContent = 'No actions recorded yet.';
      return;
    }
    if (data.missingLibrary) {
      message.textContent = 'The QR library table is missing. Set it up to enable saved codes and dashboard reports.';
      get('health').textContent = 'QR library setup required';
      get('report-recovery').hidden = get('setup-library').hidden = false;
      return;
    }
    draw(data);
    get('report-content').hidden = false;
    get('export').disabled = false;
  } catch (error) {
    if (current !== revision) return;
    if (!audit) get('report-recovery').hidden = false;
    message.textContent = error.message.startsWith('Accounts are temporarily unavailable')
      ? 'The reporting service did not respond. Please retry.' : error.message;
    get('health').textContent = 'Report unavailable';
    if ([401,403].includes(error.status)) document.dispatchEvent(new Event('easyqr:expired'));
  }
}
get('period').onchange = () => loadReport(false);

get('retry-report').onclick = () => loadReport(false);
get('setup-library').onclick = async () => {
  if (!confirm('Create the missing QR library table and index in the connected database? Existing accounts will be preserved.')) return;
  const current = revision;
  get('setup-library').disabled = true;
  try {
    await request({ action: 'admin_setup_library' });
    if (current === revision) location.reload();
  } catch (error) {
    if (current === revision) get('report-message').textContent = error.message;
  } finally {
    get('setup-library').disabled = false;
  }
};
