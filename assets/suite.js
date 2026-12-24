// Personal planning uses local data. No network requests until the user chooses a local model.
const pad=n=>String(n).padStart(2,'0')
const hhmm=n=>pad(Math.floor(n/60))+':'+pad(n%60)
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
const priority={high:0,medium:1,low:2}
export function propose(tasks,date,start,count) {
  const reserved=tasks.filter(t=>!t.done&&t.due===date&&t.time)
    .map(t=>[minute(t.time),minute(t.time)+(t.jobId?60:30)]).sort((a,b)=>a[0]-b[0])
  let cursor=minute(start)
  const result=[]
  const pool=tasks.filter(t=>!t.done&&!t.time&&(!t.due||t.due===date))
    .sort((a,b)=>Number(!!b.due)-Number(!!a.due)||priority[a.priority]-priority[b.priority]||a.createdAt-b.createdAt)
  for(const t of pool){
    const span=t.jobId?60:30 // 面试类任务预留 60 分钟，与 reserved 的占位规则一致
    for(const [from,to] of reserved)if(cursor<to&&cursor+span>from)cursor=to
    if(cursor+span>1440||result.length>=count)break
    result.push({...t,time:hhmm(cursor)})
    cursor+=span
  }
  return result
}
export const homeLabels={tasks:'待办任务',timer:'番茄钟',trend:'专注趋势',habits:'习惯打卡',journal:'随手记',links:'快捷入口'}
export const defaults={accent:'default',hideMoney:false,compact:false,home:[],start:0}
export function loadPrefs(maxPage=9){
  try{
    const p=JSON.parse(localStorage.getItem('pw:layout-v1'))
    if(p&&Array.isArray(p.home)&&(!p.home.length||p.home.includes('tasks')&&p.home.includes('timer'))&&
      p.home.every(k=>Object.hasOwn(homeLabels,k))&&Number.isInteger(p.start)&&p.start>=0&&p.start<maxPage)return {...defaults,...p}
  }catch{}
  return defaults
}
export function createSuite(React,store,today,pages){
  const {createElement:h,useState,useEffect,useRef}=React
  const btn=(text,onClick,className='period',props={})=>h('button',{type:'button',className,onClick,...props},text)
  const hint=(text)=>h('p',{className:'suite-hint'},text)
  const field=(label,value,set,type='text',attrs={})=>h('input',{'aria-label':label,className:'input',type,value,onChange:e=>set(e.target.value),...attrs})
  const section=(title,action,...body)=>h('section',{className:'widget g-card'},
    h('div',{className:'g-head'},h('h2',null,title),action),...body)
  const options=(label,choices,value,set)=>h('select',{className:'input','aria-label':label,value,onChange:e=>set(e.target.value)},choices.map(([v,l])=>h('option',{key:v,value:v},l)))
  const money=n=>'¥ '+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})

  function Budget({day}){
    const rows=store(s=>s.transactions),budgets=store(s=>s.budgets)
    const [chosen,pick]=useState(''),[draft,edit]=useState(null)
    const month=chosen||day.slice(0,7)
    const limit=budgets[month]||0
    const sum=type=>rows.reduce((n,t)=>t.date.startsWith(month)&&t.type===type?n+Math.round(t.amount*100):n,0)
    const spent=sum('expense'),income=sum('income'),left=limit-spent
    const rate=limit?Math.round(spent/limit*100):0
    function save(e){
      e.preventDefault()
      const next={...budgets},amount=Math.round(Number(draft)*100)
      if(!Number.isSafeInteger(amount)||amount<0)return
      if(amount)next[month]=amount
      else delete next[month]
      store.setState({budgets:next});edit(null)
    }
    return section('月度预算',field('预算月份',month,v=>{if(/^\d{4}-\d\d$/.test(v)){pick(v);edit(null)}},'month',{min:'1000-01',max:'9999-12'}),
      h('div',{className:'budget-line'},
        h('div',null,'当月支出',h('strong',null,money(spent))),
        h('div',null,'当月结余',h('strong',null,money(income-spent))),
        h('div',{className:limit&&left<0?'over-limit':''},limit?(left<0?'超出预算':'剩余预算'):'月度上限',h('strong',null,limit?money(Math.abs(left)):'未设置'))),
      !!limit&&h('div',{className:'budget-meter'},h('i',{style:{width:Math.min(rate,100)+'%',background:left<0?'var(--danger)':'var(--accent)'}})),
      draft===null?h('div',{className:'g-head'},hint(limit?'已使用 '+rate+'% · 上限 '+money(limit):'设置所选月份的支出上限，记账后自动更新。'),
        btn(limit?'调整预算':'设置预算',()=>edit(limit?String(limit/100):''),'primary-btn')):
        h('form',{className:'g-actions',onSubmit:save},field('预算金额',draft,edit,'number',{min:0,max:999999999,step:.01,placeholder:'金额（元），0 表示取消',required:true,autoFocus:true}),
          h('button',{className:'primary-btn'},'保存预算'),btn('取消',()=>edit(null))))
  }

  function Schedule({day}){
    const tasks=store(s=>s.todos)
    const [date,pick]=useState(''),[start,setStart]=useState('09:00'),[count,setCount]=useState('4')
    const [excluded,exclude]=useState([]),[status,say]=useState('')
    const when=date||day
    const [,clock]=useState(Date.now)
    useEffect(()=>{const id=setInterval(()=>clock(Date.now()),30000);return ()=>clearInterval(id)},[])
    const earliest=()=>{const d=new Date();return when===today()?Math.ceil((d.getHours()*60+d.getMinutes()+1)/5)*5:0}
    const from=Math.max(start?minute(start):540,earliest())
    const slots=from>=1440||when<day||when.length!==10?[]:propose(tasks,when,hhmm(from),Number(count))
    const chosen=slots.filter(t=>!excluded.includes(t.id))
    function apply(){
      if(when<today()||chosen.some(t=>minute(t.time)<earliest())){
        clock(Date.now());say('时间已变化，请核对更新后的排期。');return
      }
      const table=new Map(chosen.map(t=>[t.id,t.time]))
      store.setState({todos:tasks.map(t=>table.has(t.id)?{...t,due:when,time:table.get(t.id)}:t)})
      say('已安排 '+chosen.length+' 项任务，前往「待办日历」查看。');exclude([])
    }
    const overdue=tasks.filter(t=>!t.done&&t.due&&t.due<day)
    return section('智能排程',h('small',{className:'g-muted'},'本机计算'),
      h('div',{className:'g-actions'},field('排程日期',when,v=>{pick(v);exclude([]);say('')},'date',{min:day,max:'9999-12-31'}),
        field('最早开始',start,setStart,'time'),options('计划数量',[2,4,6,8].map(n=>[n,'最多 '+n+' 项']),count,setCount)),
      hint('先安排当日到期的任务，再按优先级补入无日期任务。每项预留 30 分钟，面试预留 60 分钟，跳过已有安排和过去的时间。'),
      slots.map(t=>h('label',{className:'schedule-row',key:t.id},
        h('input',{type:'checkbox',checked:!excluded.includes(t.id),onChange:e=>exclude(e.target.checked?excluded.filter(id=>id!==t.id):[...excluded,t.id])}),
        h('time',null,t.time+' – '+hhmm(minute(t.time)+30)),h('span',null,t.text),h('small',null,t.due?'当日':'未排期'))),
      !slots.length&&hint(from>1410?'今天时间不足，请选择其他日期。':'所选时段没有可安排的任务。'),
      h('div',{className:'g-head'},btn('写入日历（'+chosen.length+'）',apply,'primary-btn',{disabled:!chosen.length}),h('span',{role:'status'},status)),
      !!overdue.length&&h('details',null,h('summary',null,overdue.length+' 项已逾期，保留原日期'),overdue.map(t=>h('p',{key:t.id},t.due+'　'+t.text))))
  }

  function Breakdown({day}){
    const [goal,write]=useState(''),[draft,edit]=useState(''),[date,pick]=useState('')
    const [status,say]=useState(''),[busy,wait]=useState(false)
    const [model,choose]=useState(''),[port,setPort]=useState('11434')
    const request=useRef()
    useEffect(()=>()=>request.current?.abort(),[])
    const tasks=store(s=>s.todos)
    const lines=[...new Set(draft.split('\n').map(t=>t.replace(/^\s*(?:[-*•]|\d+[.、)])\s*/,'').trim()).filter(Boolean))]
    function plan(){
      const title=goal.trim()
      const rules=[
        [/面试|求职|简历|投递/,['提取岗位要求，标出三个关键能力','为每项能力挑选真实项目案例','模拟问答并记录需要补充的证据','检查简历与面试时间、地点']],
        [/学习|复习|考试|掌握|读书/,['列出知识点，确定本次学习范围','阅读核心材料并整理关键概念','独立完成一组练习','把错题和疑问写进学习笔记']],
        [/开发|上线|代码|功能|网站/,['列出最小可用功能和验收条件','完成主要交互与数据保存','检查异常输入和移动端布局','验证上线版本并记录变更']],
        [/汇报|总结|报告|写作|文章/,['明确读者和要回答的问题','收集数据和例证','起草提纲并写出初稿','核对事实，精简后定稿']]
      ]
      const steps=rules.find(([test])=>test.test(title))?.[1]||['明确交付成果和完成标准','收集材料，列出依赖事项','完成第一版并检查遗漏','根据反馈修订并交付']
      edit(steps.map(s=>title+' · '+s).join('\n'));say('已按本地规则生成，可逐行修改。')
    }
    async function generate(){
      if(!model.trim()||!goal.trim()||!Number.isInteger(+port)||+port<1||+port>65535)return say('请先填写目标、模型名和有效端口。')
      const ctrl=new AbortController()
      request.current=ctrl
      const id=setTimeout(()=>ctrl.abort(),60000)
      wait(true);say('正在请求本机模型…')
      try{
        const res=await fetch('http://127.0.0.1:'+Number(port)+'/v1/chat/completions',{
          method:'POST',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:ctrl.signal,
          headers:{'Content-Type':'application/json'},
          body:JSON.stringify({model:model.trim(),stream:false,messages:[
            {role:'system',content:'把目标拆成 3 到 6 个可独立执行的中文待办，每行一项，仅输出待办名称，不要标题和解释。'},
            {role:'user',content:goal.trim()}]})})
        if(!res.ok)throw Error()
        const text=(await res.json()).choices[0].message.content
        if(typeof text!=='string'||!text.trim())throw Error()
        edit(text.trim());say('已生成草稿，请核对后再添加。')
      }catch{say(ctrl.signal.aborted?'生成已取消或超时。':'无法访问本机模型，请核对端口、模型名和跨域设置。仍可使用规则拆解。')}
      finally{clearTimeout(id);wait(false)}
    }
    function insert(){
      const keys=new Set(tasks.filter(t=>!t.done&&t.due===(date||day)).map(t=>t.text.trim()))
      const items=lines.filter(text=>!keys.has(text)).map(text=>({id:uid(),text,priority:'medium',done:false,due:date||day,createdAt:Date.now()}))
      if(!items.length)return say('这些任务已在当天的待办中。')
      store.setState({todos:[...items,...tasks]});say('已添加 '+items.length+' 项待办，自动跳过同日重复项。');edit('')
    }
    return section('目标拆解',h('small',{className:'g-muted'},'先预览，再添加'),
      field('目标',goal,write,'text',{placeholder:'例如：准备下周的前端面试',maxLength:300,disabled:busy}),
      h('div',{className:'g-actions'},btn('规则拆解',plan,'period',{disabled:!goal.trim()||busy})),
      h('details',null,h('summary',null,'可选 · 本机 AI 模型'),
        hint('需要本机运行兼容 Chat Completions 的服务。仅在本机/原生 App 的 http 环境可用；在 https 网页上浏览器会拦截对本机 127.0.0.1 的请求，此时请用「规则拆解」。点击生成只把上面的目标和拆解指令发往本机，不附加工作台其他记录。'),
        h('div',{className:'g-actions'},field('本机端口',port,setPort,'number',{min:1,max:65535}),field('模型名',model,choose,'text',{placeholder:'已安装的模型名'}),
          busy?btn('停止',()=>request.current.abort()):btn('用本机 AI 生成',generate))),
      h('textarea',{className:'note-textarea','aria-label':'拆解草稿',value:draft,onChange:e=>edit(e.target.value),placeholder:'也可以直接粘贴任务清单，每行一项。',disabled:busy}),
      h('div',{className:'g-actions'},field('添加日期',date||day,pick,'date',{max:'9999-12-31'}),btn('添加 '+lines.length+' 项待办',insert,'primary-btn',{disabled:!lines.length||busy||(date||day).length!==10})),
      h('div',{role:'status'},status))
  }

  function Coach({day}){
    // 按字段分别订阅：避免恒等选择器 store(x=>x) 让任何 setState（含 30 秒计时刷新）都强制本组件重渲染
    const jobs=store(x=>x.jobs),resume=store(x=>x.resume),sessions=store(x=>x.sessions)
    const studyLogs=store(x=>x.studyLogs),todos=store(x=>x.todos),habits=store(x=>x.habits)
    const notes=store(x=>x.notes),updateNote=store(x=>x.updateNote),createNote=store(x=>x.createNote)
    const [selected,choose]=useState(''),[message,say]=useState('')
    const job=jobs.find(j=>j.id===selected)||jobs[0]
    const missing=job?.tags.filter(tag=>!resume.skills.some(x=>x.toLowerCase()===tag.toLowerCase()))||[]
    const minutes=sessions.filter(x=>today(new Date(x.at))===day).reduce((n,x)=>n+x.minutes,0)
    const study=studyLogs.filter(x=>x.date===day).reduce((n,x)=>n+x.minutes,0)
    const due=todos.filter(t=>t.due===day),left=due.filter(t=>!t.done)
    const title='每日小结 · '+day
    const content=['今日到期 '+due.length+' 项，已完成 '+(due.length-left.length)+' 项。',
      '专注 '+minutes+' 分钟，学习 '+study+' 分钟，打卡 '+habits.filter(x=>x.dates.includes(day)).length+' 项。',
      ...due.map(t=>(t.done?'✓ ':'○ ')+t.text)].join('\n')
    function save(){
      if(notes.some(n=>n.title===title&&n.content===content))return say('相同的小结已经保存。')
      updateNote(createNote(),{title,content,tags:['复盘']});say('已保存到笔记。')
    }
    return h('div',{className:'g-pair'},
      section('今日小结',btn('保存到笔记',save),h('div',{className:'daily-text'},content),h('span',{role:'status'},message)),
      section('简历自检',h('small',{className:'g-muted'},'按岗位标签比对'),
        job?options('目标岗位',jobs.map(j=>[j.id,j.company+' · '+j.position]),job.id,choose):hint('请先在求职页添加岗位。'),
        job&&hint(!job.tags.length?'该岗位暂未填写技能标签。':missing.length?'简历技能中未列出 '+missing.join('、')+'。如确有相关经验，可补充对应的项目和成果。':'岗位标签已全部覆盖，建议逐项检查项目描述能否佐证。'),
        hint(/\d/.test(resume.summary)?'自我介绍中包含数字，请核对数据来源，并说明个人贡献。':'可以在自我介绍中加入真实的项目规模、耗时或效果数据。')))
  }

  function Options({prefs,savePrefs,paper,setPaper}){
    function patch(diff){savePrefs({...prefs,...diff})}
    const items=prefs.home.length?prefs.home:(paper?['tasks','timer','habits','journal','links']:['trend','timer','tasks','habits','links'])
    function move(i,step){
      const copy=items.slice()
      copy.splice(i+step,0,...copy.splice(i,1));patch({home:copy})
    }
    const setting=(name,description,control)=>h('div',{className:'setting-line'},h('div',null,h('strong',null,name),hint(description)),control)
    return h('div',{className:'g-pair'},
      section('外观与偏好',btn('恢复默认',()=>{savePrefs(defaults);setPaper(false)}),
        setting('工作台风格','切换不会中断计时。',options('工作台风格',[['pulse','极夜看板'],['paper','山野手账']],paper?'paper':'pulse',x=>setPaper(x==='paper'))),
        setting('强调色','为两种风格分别匹配明暗色。',options('强调色',[['default','经典'],['blue','湖蓝'],['mint','青竹'],['violet','紫藤']],prefs.accent,x=>patch({accent:x}))),
        setting('启动页面','下次打开时优先显示。',options('启动页面',pages.map((p,i)=>[i,p]),prefs.start,x=>patch({start:Number(x)}))),
        ...[['compact','紧凑布局','减少卡片间距。'],['hideMoney','首页隐藏支出','不在首页底部显示金额。']].map(([key,name,desc])=>setting(name,desc,h('input',{type:'checkbox','aria-label':name,checked:!!prefs[key],onChange:e=>patch({[key]:e.target.checked})}))),
        hint('偏好仅保存在此浏览器。预算、学习信息和简历历史版本请使用同步页的本地备份跨设备转移。')),
      section('首页模块',btn('跟随风格',()=>patch({home:[]})),
        hint('定制后两种风格共用排列。待办和计时器始终保留，便于快速新建和启动专注。'),
        [...items,...Object.keys(homeLabels).filter(k=>!items.includes(k))].map((key,i)=>
          h('div',{className:'setting-line',key},
            h('label',null,h('input',{type:'checkbox',checked:items.includes(key),disabled:['tasks','timer'].includes(key),
              onChange:e=>patch({home:e.target.checked?[...items,key]:items.filter(k=>k!==key)})}),homeLabels[key]),
            items.includes(key)&&h('div',null,btn('↑',()=>move(i,-1),'period',{disabled:i===0,'aria-label':'上移'+homeLabels[key]}),
              btn('↓',()=>move(i,1),'period',{disabled:i===items.length-1,'aria-label':'下移'+homeLabels[key]}))))))
  }
  return {budget:Budget,options:Options,schedule:Schedule,breakdown:Breakdown,coach:Coach}
}
