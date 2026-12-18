// Count a linked lesson only when it is the next lesson. Never roll back later progress.
export function toggleTask(state,id){
  const t=state.todos.find(x=>x.id===id)
  if(!t)return state
  const plan=state.studyPlans.find(p=>p.id===t.planId)
  let step=0
  if(plan && Number.isInteger(t.lesson) && t.lesson>0 && t.lesson<=plan.totalLessons){
    if(!t.done && t.lesson===plan.doneLessons+1)step=1
    if(t.done && t.credited && t.lesson===plan.doneLessons)step=-1
  }
  return {
    todos:state.todos.map(x=>x.id===id?{...x,done:!x.done,credited:step===1||undefined}:x),
    studyPlans:step?state.studyPlans.map(p=>p===plan?{...p,doneLessons:p.doneLessons+step}:p):state.studyPlans
  }
}

// Each date is a local calendar date. Noon avoids DST boundaries at midnight.
export function createGrowth(React,store,today,lastDays) {
  const {createElement:h,useState}=React
  const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)
  function offset(day,days){
    const d=new Date(day+'T12:00:00')
    d.setDate(d.getDate()+days)
    return today(d)
  }
  const sum=(rows,value)=>rows.reduce((a,x)=>a+value(x),0)
  const button=(label,onClick,className='period',props={})=>h('button',{type:'button',className,onClick,...props},label)
  const card=(title,actions,...children)=>h('section',{className:'widget g-card'},
    h('div',{className:'g-head'},h('h2',null,title),actions),...children)
  const small=t=>h('small',{className:'g-muted'},t)
  const input=(name,value,change,type='text',props={})=>h('input',{className:'input',type,'aria-label':name,placeholder:name,value,onChange:e=>change(e.target.value),...props})
  const metric=(title,value,unit)=>h('div',null,title,h('b',null,value,h('small',null,unit)))
  const option=(id,name)=>h('option',{key:id,value:id},name)

  function Route({day}) {
    const plans=store(s=>s.studyPlans),logs=store(s=>s.studyLogs),tasks=store(s=>s.todos)
    const [selected,set]=useState(null)
    const days=lastDays(56)
    const lookup=new Map(logs.map(x=>[x.date,x.minutes]))
    const mins=d=>lookup.get(d)||0
    function move(i,step) {
      const next=plans.slice()
      next.splice(i+step,0,...next.splice(i,1))
      store.setState({studyPlans:next})
    }
    function schedule(p){
      store.getState().addTodo(p.name+' · 第 '+(p.doneLessons+1)+' 课','medium',day,undefined,{planId:p.id,lesson:p.doneLessons+1})
    }
    return h('div',{className:'g-pair'},
      card('学习路线',small('完成关联待办后自动计入课时'),
        !plans.length&&small('在下方学习工作台添加第一个计划。'),
        plans.map((p,i)=>{
          const done=p.doneLessons>=p.totalLessons
          const open=tasks.find(t=>!t.done&&t.planId===p.id)
          return h('div',{className:'stage',key:p.id},
            h('b',null,done?'✓':i+1),
            h('div',{className:'grow'},h('strong',null,p.name),small(p.doneLessons+' / '+p.totalLessons+' 课时')),
            button('↑',()=>move(i,-1),'text-btn',{disabled:!i,'aria-label':'上移 '+p.name}),
            button('↓',()=>move(i,1),'text-btn',{disabled:i===plans.length-1,'aria-label':'下移 '+p.name}),
            done?small('已完成'):open?small('已在待办'):button('加入今日',()=>schedule(p),'period'))
        })),
      card('学习热力图',small('近 56 天'),
        h('div',{className:'heat-stats'},metric('累计学习',sum(days,mins),'分钟'),metric('学习天数',days.filter(mins).length,'天')),
        h('div',{className:'heat-grid'},days.map(d=>{
          const n=mins(d),desc=d+' · '+n+' 分钟'
          return button('',()=>set(d),'heat-tile',{key:d,title:desc,'aria-label':desc,'aria-pressed':selected===d,
            style:{'--intensity':n>=90?'100%':n>=60?'75%':n>=30?'50%':n?'28%':'0%'}})
        })),
        h('div',{className:'g-head'},small((selected||day)+' · '+mins(selected||day)+' 分钟'),small('浅 → 深　0 至 90+ 分钟'))))
  }

  function Library(){
    const notes=store(s=>s.notes),plans=store(s=>s.studyPlans)
    const [topic,setTopic]=useState(''),[query,search]=useState(''),[id,choose]=useState(null)
    const plan=plans.find(p=>p.id===topic)
    const tagged=notes.filter(n=>n.tags?.includes('学习')&&(!plan||n.planId===plan.id)&&
      (n.title+' '+n.content).toLowerCase().includes(query.trim().toLowerCase()))
    const current=tagged.find(n=>n.id===id)||tagged[0]
    function create(){
      const s=store.getState(),key=s.createNote()
      s.updateNote(key,{title:plan?plan.name+' · 笔记':'学习笔记',tags:['学习'],planId:plan?.id})
      choose(key);search('')
    }
    function update(changes){
      if(query){choose(current.id);search('')}
      store.getState().updateNote(current.id,changes)
    }
    return card('学习知识库',button('＋ 新建笔记',create,'primary-btn'),
      h('div',{className:'g-actions'},
        h('select',{className:'input',value:plan?.id||'','aria-label':'筛选学习计划',onChange:e=>setTopic(e.target.value)},
          option('','全部学习笔记'),plans.map(p=>option(p.id,p.name))),
        input('搜索学习笔记',query,search,'search')),
      !current?small(query?'未找到匹配的笔记。':'选定计划后新建笔记，也可以在「笔记」中查看和编辑。'):
        h('div',{className:'knowledge'},
          h('div',{className:'book-list'},tagged.map(n=>button(n.title||'无标题',()=>choose(n.id),'note-item'+(n.id===current.id?' active':''),{key:n.id}))),
          h('div',{className:'book-edit'},
            input('学习笔记标题',current.title,title=>update({title})),
            h('textarea',{className:'note-textarea','aria-label':'学习笔记正文',placeholder:'写下要点、练习或参考链接…',value:current.content,onChange:e=>update({content:e.target.value})}),
            small((plans.find(p=>p.id===current.planId)?.name||'未分类')+' · 自动保存至笔记'))))
  }

  const statuses={collected:'待投递',applied:'已投递',interview:'面试中',offer:'Offer',rejected:'未通过'}
  function Board({day}){
    const jobs=store(s=>s.jobs),todos=store(s=>s.todos)
    const [editing,edit]=useState(null),[date,setDate]=useState(day),[time,setTime]=useState('10:00')
    const job=jobs.find(j=>j.id===editing)
    const taskFor=id=>todos.find(t=>t.jobId===id&&!t.done)
    function schedule(e){
      e.preventDefault()
      const task=taskFor(job.id)
      const text='面试 · '+job.company+' / '+job.position
      if(task)store.setState({todos:todos.map(t=>t.id===task.id?{...t,due:date,time}:t)})
      else store.getState().addTodo(text,'high',date,time,{jobId:job.id})
      store.getState().updateJobStatus(job.id,'interview')
      edit(null)
    }
    function open(j){
      const t=taskFor(j.id)
      setDate(t?.due||day);setTime(t?.time||'10:00');edit(j.id)
    }
    return card('投递看板',small('在下方「求职进展」添加岗位'),
      job&&h('form',{className:'g-actions interview-form',onSubmit:schedule},
        h('strong',null,job.company+' · '+job.position),
        input('面试日期',date,setDate,'date',{required:true}),input('面试时间',time,setTime,'time',{required:true}),
        h('button',{className:'primary-btn'},'保存至日历'),button('取消',()=>edit(null),'text-btn'),
        small('保存后岗位进入面试中。日程可在待办中完成或删除。')),
      h('div',{className:'pipeline'},Object.entries(statuses).map(([status,label])=>{
        const group=jobs.filter(j=>j.status===status)
        return h('section',{key:status},h('div',{className:'g-head'},h('strong',null,label),small(group.length)),
          !group.length&&small('暂无岗位'),group.map(j=>{
            const task=taskFor(j.id)
            return h('article',{key:j.id},
              h('strong',null,j.company),small(j.position),
              h('select',{className:'input',value:status,'aria-label':j.company+' 投递阶段',onChange:e=>store.getState().updateJobStatus(j.id,e.target.value)},
                Object.entries(statuses).map(([k,v])=>option(k,v))),
              task&&small((task.due||'未定日期')+' '+(task.time||'')),
              button(task?'修改面试':'安排面试',()=>open(j),'text-btn'))
          }))
      })))
  }

  function Versions(){
    const resume=store(s=>s.resume),versions=store(s=>s.resumeVersions)
    const [name,setName]=useState(''),[selected,select]=useState(null)
    const item=versions.find(x=>x.id===selected)
    function save(e){
      e.preventDefault()
      if(!name.trim())return
      const version={id:uid(),label:name.trim(),savedAt:Date.now(),data:resume}
      store.setState({resumeVersions:[version,...versions]})
      setName('');select(version.id)
    }
    function restore(){
      if(!confirm('切换当前简历？已保存的当前内容会自动留存为一个版本，请先保存编辑中的内容。'))return
      const copy={id:uid(),label:'切换前 · '+resume.name,savedAt:Date.now(),data:resume}
      store.setState({resumeVersions:[copy,...versions],resume:{...item.data,updatedAt:Date.now()}})
      select(null)
    }
    return card('简历版本',small('仅存本机 · 包含在本地备份中'),
      h('form',{className:'g-actions',onSubmit:save},
        input('版本名称，如「前端工程师」',name,setName,'text',{required:true,maxLength:60}),
        h('button',{className:'primary-btn'},'保存当前版本'),
        h('select',{className:'input','aria-label':'选择简历版本',value:item?.id||'',onChange:e=>select(e.target.value)},
          option('','查看历史版本 ('+versions.length+')'),versions.map(v=>option(v.id,v.label+' · '+new Date(v.savedAt).toLocaleString('zh-CN'))))),
      item?h('div',{className:'version-info'},
        h('strong',null,item.data.name+' · '+item.data.targetPositions.join(' / ')),
        h('p',null,item.data.summary),small(item.data.skills.join(' · ')),
        button('设为当前简历',restore,'primary-btn'),
        button('删除版本',()=>{if(confirm('确认删除这个历史版本？')){store.setState({resumeVersions:versions.filter(v=>v.id!==item.id)});select(null)}},'text-btn task-delete')):
        small('请先在「我的简历」中保存更改，再创建版本。'))
  }

  function Report({day}){
    const [week,toggle]=useState(true),[selected,setDate]=useState(null)
    const tasks=store(s=>s.todos),logs=store(s=>s.studyLogs),sessions=store(s=>s.sessions),habits=store(s=>s.habits)
    const date=selected||day
    const start=week?offset(date,-((new Date(date+'T12:00:00').getDay()+6)%7)):date
    const dates=Array.from({length:week?7:1},(_,i)=>offset(start,i))
    const due=tasks.filter(t=>dates.includes(t.due))
    const finished=due.filter(t=>t.done)
    const stats=dates.map(d=>({
      day:d,focus:sum(sessions,s=>today(new Date(s.at))===d?s.minutes:0),
      study:sum(logs,x=>x.date===d?x.minutes:0),
      count:habits.filter(x=>x.dates.includes(d)).length
    }))
    const max=Math.max(1,...stats.flatMap(x=>[x.focus,x.study]))
    const period=week?start+' 至 '+dates[6]:date
    const percent=due.length?Math.round(100*finished.length/due.length)+'%':'—'
    return card(week?'每周报告':'每日总结',
      h('div',{className:'segmented'},['日','周'].map((v,i)=>button(v+'报',()=>toggle(!!i),week===!!i?'active':'',{key:v}))),
      h('div',{className:'g-actions'},
        button(week?'上周':'前一天',()=>setDate(offset(date,week?-7:-1))),
        input('报告日期',date,d=>setDate(d||null),'date'),
        button(week?'下周':'后一天',()=>setDate(offset(date,week?7:1))),
        button('回到今天',()=>setDate(null),'text-btn')),
      h('div',{className:'review-stats'},
        metric('任务完成率',percent,''),metric('累计专注',sum(stats,x=>x.focus),'分钟'),
        metric('累计学习',sum(stats,x=>x.study),'分钟'),metric('习惯打卡',sum(stats,x=>x.count),'次')),
      small(period+'　·　按到期日统计，已完成 '+finished.length+' / '+due.length+' 项。没有到期任务时不计算完成率。'),
      h('div',{className:'g-pair review-body'},
        h('div',null,h('h3',null,'每日投入'),small('上条为专注，下条为学习，单位为分钟。两项独立记录。'),
          stats.map(x=>h('div',{className:'day-bars',key:x.day},
            h('span',null,x.day.slice(5).replace('-','/')),
            h('div',null,['focus','study'].map(k=>h('div',{key:k,className:'measure '+k},
              h('i',{style:{width:x[k]/max*100+'%'}}),h('b',null,x[k]))))))),
        h('div',null,h('h3',null,'任务回顾'),!due.length&&small('这段时间没有设置到期日的任务。'),
          due.slice().sort((a,b)=>a.due.localeCompare(b.due)).map(t=>h('div',{className:'review-item',key:t.id},
            small(t.due.slice(5)),h('span',null,t.text),small(t.done?'已完成':t.due<day?'已逾期':'待办'))))))
  }
  return {route:Route,library:Library,board:Board,versions:Versions,report:Report}
}
