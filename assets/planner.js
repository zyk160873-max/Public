export function createPlanner(React,store,today) {
  const {createElement:h,useState,useRef,useEffect,useImperativeHandle}=React
  const atNoon=day=>new Date(day+'T12:00:00')
  const label=date=>date.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'})
  function Calendar({day,focus}) {
    const tasks=store(s=>s.todos)
    const [picked,pick]=useState(null)
    const [week,toggle]=useState(false)
    const [text,setText]=useState('')
    const [time,setTime]=useState('')
    const chosen=picked||day
    const date=atNoon(chosen)
    const first=atNoon(chosen)
    if(!week) first.setDate(1)
    first.setDate(first.getDate()-(first.getDay()+6)%7)
    const groups=new Map()
    tasks.forEach(t=>{
      if(!groups.has(t.due))groups.set(t.due,[])
      groups.get(t.due).push(t)
    })
    const list=(groups.get(chosen)||[]).sort((a,b)=>(a.time||'24:00').localeCompare(b.time||'24:00'))
    function shift(n){
      const d=atNoon(chosen)
      if(week)d.setDate(d.getDate()+n*7)
      else {
        d.setDate(1)
        d.setMonth(d.getMonth()+n)
        const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate()
        d.setDate(Math.min(date.getDate(),last))
      }
      pick(today(d))
    }
    function save(e){
      e.preventDefault()
      if(!text.trim())return
      store.getState().addTodo(text.trim(),'medium',chosen,time||undefined)
      setText('');setTime('')
    }
    const cells=Array.from({length:week?7:42},(_,i)=>{
      const d=new Date(first)
      d.setDate(d.getDate()+i)
      const key=today(d),items=groups.get(key)||[]
      const n=items.filter(t=>!t.done).length
      return h('button',{key,className:'date-cell'+(week||d.getMonth()===date.getMonth()?'':' adjacent'),
        'aria-pressed':key===chosen,'aria-current':day===key?'date':undefined,
        'aria-label':key+'，'+n+' 项待办',onClick:()=>pick(key)},
        h('span',null,d.getDate()),items.length>0&&h('small',null,n||'✓'))
    })
    return h('div',{className:'planner'},
      h('section',{className:'widget calendar-card'},
        h('div',{className:'cal-head'},h('h2',null,date.getFullYear()+' 年 '+(date.getMonth()+1)+' 月'),
          h('div',{className:'segmented'},['月','周'].map((name,i)=>h('button',{key:name,className:week===!!i?'active':'',onClick:()=>toggle(!!i)},name))),
          h('div',{className:'month-step'},
            h('button',{'aria-label':week?'上一周':'上个月',onClick:()=>shift(-1)},'‹'),
            h('button',{onClick:()=>pick(null)},'今天'),
            h('button',{'aria-label':week?'下一周':'下个月',onClick:()=>shift(1)},'›'))),
        h('div',{className:'dates'},[...'一二三四五六日'].map(k=>h('span',{key:k},k)),cells),
        h('p',null,'数字表示未完成的任务数，✓ 表示当天任务已全部完成。')),
      h('section',{className:'widget agenda'},
        h('h2',null,label(date)),
        h('p',null,'已完成 '+list.filter(t=>t.done).length+' / '+list.length+' 项'),
        h('form',{onSubmit:save},
          h('input',{className:'input',placeholder:'给这一天添加任务','aria-label':'日历任务',value:text,onChange:e=>setText(e.target.value),required:true}),
          h('input',{className:'input',type:'time','aria-label':'任务时间（选填）',value:time,onChange:e=>setTime(e.target.value)}),
          h('button',{className:'primary-btn'},'添加任务')),
        list.map(t=>h('div',{className:'todo-item',key:t.id},
          h('button',{className:'checkbox'+(t.done?' checked':''),'aria-label':t.done?'取消完成':'完成任务',onClick:()=>store.getState().toggleTodo(t.id)},t.done?'✓':''),
          h('div',{className:'task-detail'},h('small',null,t.time||'全天'),h(t.done?'del':'div',null,t.text)),
          !t.done&&h('button',{className:'text-btn',onClick:()=>focus(t)},'▷ 专注'))),
        !list.length&&h('div',{className:'empty'},'这一天还没有安排'),
        h('p',null,'未安排日期的任务可在「待办日历」的任务列表里补充日期。')))
  }

  function Timer({timerRef,day}) {
    const sessions=store(s=>s.sessions)
    const tasks=store(s=>s.todos)
    const [initial]=useState(()=>{
      try{
        const t=JSON.parse(sessionStorage.getItem('pw:timer'))
        if(typeof t?.rest==='boolean' && Number.isFinite(t.end)&&t.end>=0&&t.end<=Date.now()+1500000&&
          Number.isInteger(t.remaining)&&t.remaining>0&&t.remaining<=(t.rest?300:1500))return t
      }catch{}
      return {rest:false,remaining:1500,end:0}
    })
    const [rest,setRest]=useState(initial.rest)
    const [task,setTask]=useState(()=>tasks.find(t=>t.id===initial.taskId)||null)
    const [remaining,setRemaining]=useState(initial.remaining)
    const [end,setEnd]=useState(initial.end)
    const completed=useRef(null)
    const duration=rest?300:1500
    useEffect(()=>{
      try{
        sessionStorage.setItem('pw:timer',JSON.stringify({rest,taskId:task?.id,end,remaining:end?duration:remaining}))
      }catch{}
    },[rest,task,end,duration,end?0:remaining])
    function reset(nextRest){
      setEnd(0);setRemaining(nextRest?300:1500);setRest(nextRest)
    }
    useImperativeHandle(timerRef,()=>({
      start(t){
        if(!rest&&task?.id===t.id){
          if(!end)setEnd(Date.now()+remaining*1000)
          return true
        }
        if((end||remaining!==duration)&&!confirm('要结束当前计时，重新开始 25 分钟专注吗？'))return false
        reset(false);setTask({id:t.id,text:t.text});setEnd(Date.now()+1500000)
        return true
      }
    }))
    useEffect(()=>{
      if(!end)return
      const tick=()=>{
        const seconds=Math.max(0,Math.ceil((end-Date.now())/1000))
        if(seconds){setRemaining(seconds);return}
        if(completed.current===end)return
        completed.current=end
        if(!rest){
          const id='timer-'+end
          const sessions=store.getState().sessions
          if(!sessions.some(s=>s.id===id))store.setState({sessions:[{id,minutes:25,at:end,taskId:task?.id},...sessions]})
        }
        reset(!rest)
      }
      tick()
      const id=setInterval(tick,250)
      return ()=>clearInterval(id)
    },[end,rest,task])
    const name=task&&(tasks.find(t=>t.id===task.id)?.text||task.text)
    const count=sessions.filter(s=>today(new Date(s.at))===day).length
    const clock=[Math.floor(remaining/60),remaining%60].map(n=>String(n).padStart(2,'0')).join(':')
    return h('section',{className:'widget'},
      h('header',{className:'widget-header'},h('h2',{className:'widget-title'},'◷ 专注番茄钟'),
        h('div',{className:'segmented small'},['专注','休息'].map((s,i)=>
          h('button',{key:s,className:rest===!!i?'active':'',onClick:()=>{
            if(rest!==!!i&&(!(end||remaining!==duration)||confirm('切换将重置当前计时，继续吗？')))reset(!!i)
          }},s)))),
      h('div',{className:'widget-body'},h('div',{className:'pomodoro'},
        h('div',{className:'timer-ring',style:{background:'conic-gradient(var(--accent) '+remaining/duration*100+'%,var(--ring-track) 0)'}},
          h('div',{className:'timer-inner'},h('strong',null,clock),h('span',null,rest?'休息一下':end?'专注中':'专注时光'))),
        h('div',{className:'timer-controls'},
          h('button',{className:'primary-btn',onClick:()=>setEnd(end?0:Date.now()+remaining*1000)},end?'Ⅱ　暂停':remaining===duration?'▷　开始':'▷　继续'),
          h('button',{className:'icon-btn','aria-label':'重置计时器',onClick:()=>reset(rest)},'↻')),
        task&&h('div',{className:'bound-task'},h('span',{title:name},name),
          h('button',{className:'text-btn','aria-label':'取消任务关联',onClick:()=>setTask(null)},'×')),
        h('div',{className:'pomodoro-foot'},'今日已完成 '+count+' 个番茄'))))
  }
  return {calendar:Calendar,timer:Timer}
}
