// Only workbench data is portable. Never include connection settings or the token.
const fields=['todos','sessions','habits','links','notes','transactions','jobs','resume','studyPlans','studyLogs','studyGoal','resumeVersions','budgets']
const rollback='pw:before-restore'
const pick=s=>Object.fromEntries(fields.map(k=>[k,s[k]]))
export const snapshot=state=>({format:'workbench/1',created:new Date().toISOString(),state:pick(state)})
const text=x=>typeof x==='string'
const strings=x=>Array.isArray(x)&&x.every(text)
const n=x=>Number.isFinite(x)&&x>=0
const date=x=>text(x)&&/^\d{4}-\d\d-\d\d$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x
const link=x=>text(x)&&(!x||!/^\s*[a-z][a-z0-9+.\-]*:/i.test(x)||/^https?:\/\//i.test(x))&&!/[\u0000-\u001f]/.test(x)
const schemas={
  todos:t=>text(t.text)&&typeof t.done==='boolean'&&['high','medium','low'].includes(t.priority)&&
    (t.due==null||date(t.due))&&(t.time==null||text(t.time)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)),
  sessions:s=>n(s.at)&&n(s.minutes)&&(s.taskId==null||text(s.taskId)),
  habits:t=>text(t.name)&&text(t.color)&&Array.isArray(t.dates)&&t.dates.every(date),
  links:t=>text(t.name)&&link(t.url)&&text(t.group),
  notes:t=>text(t.title)&&text(t.content)&&strings(t.tags)&&n(t.updatedAt),
  transactions:t=>date(t.date)&&n(t.amount)&&['expense','income'].includes(t.type)&&text(t.category)&&text(t.note),
  jobs:t=>[t.company,t.position,t.note,t.location,t.source,t.salary].every(text)&&strings(t.tags)&&link(t.link)&&
    ['collected','applied','interview','offer','rejected'].includes(t.status)&&(t.appliedAt==null||date(t.appliedAt)),
  studyPlans:t=>text(t.name)&&text(t.category)&&n(t.totalLessons)&&n(t.doneLessons),
  studyLogs:t=>date(t.date)&&n(t.minutes)
}
export function readBackup(raw){
  const doc=JSON.parse(raw)
  if(doc?.format!=='workbench/1'||!text(doc.created)||!Number.isFinite(Date.parse(doc.created)))throw Error()
  const state=pick(doc.state)
  if(state.budgets===undefined)state.budgets={}
  if(!state.budgets||typeof state.budgets!=='object'||Array.isArray(state.budgets)||
    Object.entries(state.budgets).some(([k,v])=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)||!Number.isSafeInteger(v)||v<0))throw Error()
  for(const [k,valid] of Object.entries(schemas)){
    const ids=new Set()
    if(!Array.isArray(state[k]))throw Error()
    for(const t of state[k]){
      if(!t||!valid(t)||Object.values(t).some(v=>v!==null&&typeof v==='object'&&!strings(v)))throw Error()
      if(k==='studyLogs')continue
      if(!text(t.id)||!t.id||ids.has(t.id))throw Error()
      ids.add(t.id)
    }
  }
  if(state.resumeVersions===undefined)state.resumeVersions=[]
  if(!Array.isArray(state.resumeVersions))throw Error()
  const seenVersions=new Set()
  for(const v of state.resumeVersions){
    if(!text(v.id)||!v.id||seenVersions.has(v.id)||!text(v.label)||!n(v.savedAt))throw Error()
    seenVersions.add(v.id)
    const r=v.data
    if(![r.name,r.summary].every(text)||![r.years,r.minSalary,r.updatedAt].every(n)||
      ![r.skills,r.targetCities,r.targetPositions].every(strings))throw Error()
  }
  const r=state.resume
  if(![r.name,r.summary].every(text)||![r.years,r.minSalary,r.updatedAt,state.studyGoal.weeklyHours].every(n)||
    ![r.skills,r.targetCities,r.targetPositions].every(strings))throw Error()
  return {state,created:doc.created}
}

export function createBackup(React,store,today) {
  const {createElement:h,useState,useRef}=React
  return function Backup({configured,onRestore}){
    const file=useRef(null)
    const [preview,show]=useState(null)
    const [message,say]=useState('')
    const [canUndo,setUndo]=useState(()=>{try{return !!localStorage.getItem(rollback)}catch{return false}})
    function download(){
      const a=document.createElement('a')
      const data=JSON.stringify(snapshot(store.getState()),null,2)
      a.href=URL.createObjectURL(new Blob([data],{type:'application/json'}))
      a.download='工作台备份-'+today()+'.json'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    }
    async function inspect(source){
      show(null);say('')
      try{
        const raw=source?await source.text():localStorage.getItem(rollback)
        show(readBackup(raw))
      }catch{say('无法读取这份备份。请检查文件格式和内容，现有数据未更改。')}
    }
    function restore(){
      if(!confirm('将替换本机的工作台数据，并清空未提交的表单和当前计时。'+(configured?'恢复后的记录也会参与云同步。':'')+'确认恢复？'))return
      const old=snapshot(store.getState())
      try{
        const raw=JSON.stringify(old)
        readBackup(raw)
        localStorage.setItem(rollback,raw)
        setUndo(true)
        // Check storage capacity before updating the in-memory store.
        localStorage.setItem('pw:workbench',JSON.stringify({version:1,state:{...preview.state,theme:store.getState().theme}}))
      }catch{say('无法安全写入备份或数据，请检查浏览器存储空间及当前数据格式。未执行恢复。');return}
      store.setState(preview.state)
      show(null);say('已恢复。可点「恢复上一次副本」撤回。')
      onRestore()
    }
    const btn=(name,action,cls='period')=>h('button',{className:cls,onClick:action},name)
    const s=preview?.state
    return h('section',{className:'widget backup-card'},
      h('h2',null,'本地备份与恢复'),
      h('p',null,'包含任务、笔记、专注、打卡、快捷入口、账本、预算、求职、简历和学习数据。不含同步令牌。JSON 文件未经加密，请妥善保管。'),
      h('div',{className:'backup-actions'},btn('导出备份',download,'primary-btn'),btn('选择备份文件',()=>file.current.click()),
        canUndo&&btn('恢复上一次副本',()=>inspect(null))),
      h('input',{type:'file',accept:'.json,application/json',ref:file,hidden:true,onChange:e=>{
        const f=e.target.files[0];e.target.value='';if(f)inspect(f)
      }}),
      s&&h('div',{className:'restore-preview'},
        h('strong',null,'备份时间　'+new Date(preview.created).toLocaleString('zh-CN')),
        h('p',null,'月度预算　'+Object.keys(s.budgets).length+' 个月'),
        h('p',null,[['任务','todos'],['笔记','notes'],['打卡习惯','habits'],['专注','sessions'],['收支','transactions'],['岗位','jobs'],['快捷入口','links'],['学习计划','studyPlans'],['学习记录','studyLogs'],['简历版本','resumeVersions']].map(([k,f])=>k+' '+s[f].length).join('　')+'　简历 1　每周目标 '+s.studyGoal.weeklyHours+' 小时'),
        h('p',null,'将覆盖当前记录，并自动保留恢复前的最近一份副本。'+(configured?'当前已开启云同步，恢复后可能更新云端数据。':'')),
        btn('确认恢复',restore,'primary-btn'),btn('取消',()=>show(null),'text-btn')),
      h('div',{role:'status'},message))
  }
}
