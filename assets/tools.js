export function createTools(React, store, Widget, Icon, today) {
  const {createElement: h, useState, useEffect, useRef} = React
  function Tasks({paper,focus,editorRef}) {
    const todos = store(s=>s.todos)
    const sessions=store(s=>s.sessions)
    const minutes=new Map()
    for(const s of sessions) if(s.taskId) minutes.set(s.taskId,(minutes.get(s.taskId)||0)+s.minutes)
    const [filter, setFilter] = useState(0)
    const [query, search] = useState('')
    const [draft, edit] = useState({text:'',priority:'medium',due:''})
    const [editing, setEditing] = useState(null)
    const [removed, remember] = useState(null)
    const [day, setDay] = useState(today)
    const input = useRef(null)
    React.useImperativeHandle(editorRef,()=>({
      begin(){
        if(editing&&!confirm('放弃当前未保存的任务修改，切换到新建任务？'))return false
        setEditing(null)
        search('')
        setFilter(0)
        return true
      }
    }))
    useEffect(()=>{
      const tick = setInterval(()=>setDay(today()),30000)
      return ()=>clearInterval(tick)
    },[])
    useEffect(()=>{
      if (!removed) return
      const timeout = setTimeout(()=>remember(null),10000)
      return ()=>clearTimeout(timeout)
    },[removed])
    const item = editing || draft
    const update = editing ? setEditing : edit
    const field = name => ({
      value:item[name] || '',
      onChange:e=>update({...item,[name]:e.target.value})
    })
    function save(e) {
      e.preventDefault()
      const text = item.text.trim()
      if (!text) return input.current.focus()
      const time = item.time || undefined
      const due = item.due || (time ? today() : undefined)
      if (editing) {
        store.setState(s=>({todos:s.todos.map(t=>t.id===item.id ?
          {...t,text,due,time,priority:item.priority} : t)}))
        setEditing(null)
      } else {
        store.getState().addTodo(text,item.priority,due,time)
        edit({...draft,text:'',due:'',time:''})
      }
      search('')
      setFilter(0)
      input.current.focus()
    }
    function undo() {
      const {task,index} = removed
      const todos = [...store.getState().todos]
      if (!todos.some(t=>t.id===task.id)) {
        todos.splice(index,0,task)
        store.setState({todos})
      }
      remember(null)
    }
    const visible = todos.filter(t=>(!filter || (filter===2 ? t.done : !t.done)) &&
      t.text.toLowerCase().includes(query.trim().toLowerCase()))
    if(paper) visible.sort((a,b)=>((a.due||'9999')+(a.time||'24:00')).localeCompare((b.due||'9999')+(b.time||'24:00')))
    const priorities = {high:'高',medium:'中',low:'低'}
    const button = (label,onClick,cls='text-btn') => h('button',{type:'button',className:cls,onClick},label)
    return h(Widget,{title:paper?'日程安排':'待办任务',icon:h(Icon,{size:17}),
      actions:h('div',{className:'segmented'},['全部','待办','完成'].map((name,i)=>
        h('button',{key:name,className:filter===i?'active':'',onClick:()=>setFilter(i)},name)))},
      h('form',{className:'task-editor',onSubmit:save,onKeyDown:e=>{
        if(e.key==='Escape' && !e.nativeEvent.isComposing) setEditing(null)
      }},
        h('input',{...field('text'),className:'input',ref:input,required:true,
          placeholder:editing?'编辑任务':'添加任务，回车确认','aria-label':'任务内容'}),
        h('select',{...field('priority'),className:'input','aria-label':'优先级'},
          Object.entries(priorities).map(([value,label])=>h('option',{key:value,value},label+'优先级'))),
        h('input',{...field('due'),type:'date',className:'input',title:'截止日期（可选）','aria-label':'截止日期'}),
        h('input',{...field('time'),type:'time',className:'input',title:'安排时间（未选日期时默认今天）','aria-label':'安排时间'}),
        editing && button('取消',()=>setEditing(null)),
        h('button',{className:'primary-btn',type:'submit'},editing?'保存':'添加')),
      removed && h('div',{className:'task-undo',role:'status'},'任务已删除',button('撤销',undo)),
      (todos.length>0 || query) && h('input',{className:'input task-search',type:'search',
        placeholder:'搜索任务',value:query,'aria-label':'搜索任务',onChange:e=>search(e.target.value)}),
      h('ul',{className:'todo-list'},visible.map(t=>{
        const late = !t.done && t.due && t.due<day
        return h('li',{key:t.id,className:'todo-item'+(t.done?' is-done':'')},
          h('button',{className:'checkbox'+(t.done?' checked':''),'aria-label':t.done?'标记未完成':'标记完成',
            onClick:()=>store.getState().toggleTodo(t.id)},t.done?'✓':''),
          h('div',{className:'task-detail'},h('div',{className:'todo-text'},t.text),
            t.due && h('time',{dateTime:t.due,className:'todo-due'+(late?' late':'')},
              (late?'已逾期 · '+t.due:t.due===day?'今天':t.due)+(t.time?' '+t.time:'')),
            minutes.has(t.id)&&h('small',{className:'task-minutes'},'已专注 '+minutes.get(t.id)+' 分钟')),
          h('span',{className:'priority priority-'+t.priority},priorities[t.priority]),
          !t.done&&button('▷ 专注',()=>focus(t),'text-btn start-task'),
          button('编辑',()=>{setEditing({...t});input.current.focus()}),
          button('删除',()=>{
            remember({task:t,index:todos.indexOf(t)})
            store.getState().removeTodo(t.id)
            if(editing?.id===t.id) setEditing(null)
          },'text-btn task-delete'))
      })),
      !visible.length && h('div',{className:'empty'},query?'没有匹配的任务':'这里还没有任务'))
  }
  return {Tasks}
}
