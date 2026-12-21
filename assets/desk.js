import {createGrowth} from './growth.js'
import {createPlanner} from './planner.js'
import {createBackup} from './backup.js'
import {createInsight} from './insight.js'
import {createSuite,loadPrefs} from './suite.js'
export function createDesk(React, store, today, lastDays, widgets) {
  const {createElement:h, useState, useEffect, useLayoutEffect} = React
  const pages = ['今日','待办','笔记','学习','财务','求职','同步','日历','复盘','报告','助手','设置']
  const views = [
    ['trend','timer','tasks','habits','links'],
    ['tasks','habits'], ['notes','links'], ['study','timer','trend','route','library'],
    ['budget','finance','financeInsight'], ['resume','jobs','board','versions'], ['sync','backup'], ['calendar'], ['report'], ['insightReport'], ['schedule','breakdown','coach'], ['options']
  ]
  function Trend({day}) {
    const sessions = store(s=>s.sessions)
    const [previous, flip] = useState(false)
    const dates = previous ? lastDays(14).slice(0,7) : lastDays(7)
    const values = dates.map(()=>0)
    for (const {at,minutes} of sessions) {
      const index = dates.indexOf(today(new Date(at)))
      if(index>=0) values[index]+=minutes
    }
    const total = values.reduce((a,b)=>a+b,0)
    const max = Math.max(...values,25)
    const points = values.map((n,i)=>[10+i*100,120-100*n/max])
    const line = points.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ')
    const stat=(title,n,unit)=>h('div',null,title,h('strong',null,n,h('small',null,unit)))
    return h('section',{className:'widget trend'},
      h('div',{className:'widget-header'},
        h('h2',{className:'widget-title'},
          h('svg',{width:19,height:19,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2},
            h('path',{d:'M2 18l7-7 4 4 9-10M15 5h7v7'})),'专注趋势'),
        h('button',{className:'period',onClick:()=>flip(!previous),title:'切换统计周期'},previous?'前 7 天 ⇄':'近 7 天 ⇄')),
      h('div',{className:'numbers'},stat('累计专注',total,'分钟'),stat('日均专注',Math.round(total/7),'分钟'),stat('满 60 分钟',values.filter(n=>n>=60).length,'天')),
      h('div',{className:'plot'},
        h('svg',{viewBox:'0 0 620 135',preserveAspectRatio:'none',role:'img','aria-label':dates.map((d,i)=>d+' '+values[i]+'分钟').join('，')},
          h('defs',null,h('linearGradient',{id:'shade',x2:0,y2:1},
            h('stop',{stopColor:'var(--accent)',stopOpacity:.33}),h('stop',{offset:1,stopColor:'var(--accent)',stopOpacity:0}))),
          h('path',{d:'M0 20H620M0 53H620M0 86H620M0 120H620',stroke:'var(--border)',strokeDasharray:'4 4'}),
          h('path',{d:line+'V135H10Z',fill:'url(#shade)'}),
          h('path',{d:line,stroke:'var(--accent)',strokeWidth:2.6,fill:'none',strokeLinejoin:'round'}),
          points.map(([x,y],i)=>h('circle',{key:i,cx:x,cy:y,r:4,fill:'var(--surface)',stroke:'var(--accent)',strokeWidth:2.5},
            h('title',null,dates[i]+' · '+values[i]+' 分钟'))))),
      h('div',{className:'axis'},dates.map((d,i)=>h('span',{key:d},d.slice(5).replace('-','/'),h('b',null,values[i]+'′')))))
  }

  function Journal({day}) {
    const title='随手记 · '+day
    const note=store(s=>s.notes.find(n=>n.title===title))
    function write(e) {
      const state=store.getState()
      const content=e.target.value
      if(note) state.updateNote(note.id,{content})
      else state.updateNote(state.createNote(),{title,content})
    }
    return h('section',{className:'widget journal'},
      h('div',{className:'widget-header'},h('h2',{className:'widget-title'},'随手记'),h('small',null,note?'已存入笔记':'按日期自动保存')),
      h('textarea',{'aria-label':'今日随手记',value:note?.content||'',onChange:write,placeholder:'写下今天的想法…'}))
  }

  function Summary({day,hideMoney}) {
    const logs=store(s=>s.studyLogs)
    const transactions=store(s=>s.transactions)
    const sessions=store(s=>s.sessions)
    const d=new Date(day+'T12:00:00')
    d.setDate(d.getDate()-(d.getDay()+6)%7)
    const sum=(arr,fn)=>arr.reduce((a,x)=>a+fn(x),0)
    const mins=sum(sessions,x=>today(new Date(x.at))===day?x.minutes:0)
    const study=sum(logs,x=>x.date>=today(d)&&x.date<=day?x.minutes:0)
    const cost=sum(transactions,x=>x.type==='expense'&&x.date.startsWith(day.slice(0,7))?x.amount:0)
    return h('div',{className:'daily-summary'},
      h('span',null,'今日专注　'+mins+' 分钟'),h('span',null,'本周学习　'+(study/60).toFixed(1)+' 小时'),
      !hideMoney&&h('span',null,'本月支出　'+cost.toLocaleString('zh-CN',{maximumFractionDigits:2})+' 元'))
  }

  function Header({paper,setPaper,page,select,day,editorRef}) {
    const pending=store(s=>s.todos.filter(t=>!t.done).length)
    const date=new Date(day+'T12:00:00')
    const brand=h('svg',{viewBox:'0 0 34 34',width:34,'aria-hidden':true},
      paper&&h('circle',{cx:19,cy:12,r:8,fill:'#ce6038'}),
      h('path',{fill:paper?'#385347':'var(--accent)',d:paper?'M0 28 11 11l8 11 6-9 9 15Z':'M1 29 11 5h6L7 29zm10 0L21 5h6L17 29zm10 0 7-17 4 8-4 9z'}))
    function newTask(){
      if(!editorRef.current.begin())return
      if(page!==1) select(0)
      requestAnimationFrame(()=>{
        const input=document.querySelector('.task-editor input')
        input.focus({preventScroll:true})
        input.scrollIntoView({block:'center'})
      })
    }
    return h(React.Fragment,null,
      h('header',{className:'mast'},
        h('div',{className:'brand'},brand,paper?'山野手账':'PULSE'),
        h('nav',{'aria-label':'工作台分类'},[0,7,1,2,3,10,4,5,8,9,6,11].map(i=>h('button',{key:i,'aria-pressed':page===i,onClick:()=>select(i)},pages[i]))),
        h('button',{className:'switch-mode',onClick:()=>setPaper(!paper)},paper?'◐　极夜看板':'☀　山野手账')),
      h('div',{className:'headline'},
        paper&&page===0?h('div',{className:'day-label'},h('h1',null,day.slice(5).replace('-',' / ')),
          h('div',null,date.toLocaleDateString('zh-CN',{weekday:'long'}),h('small',null,date.getFullYear()+' 年 · '+(date.getMonth()+1)+' 月'))):
          h('div',null,h('h1',null,['效率概览','待办与习惯','笔记与收藏','学习中心','财务记账','求职进展','同步与备份','日历安排','效率复盘','数据报告','规划助手','工作台设置'][page]),
            h('p',null,date.toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'}),'　/　',pending?'还有 '+pending+' 项待办':'待办已清空')),
        h('button',{className:'primary-btn',onClick:page===7?()=>document.querySelector('.agenda input').focus():newTask},'＋　新建任务')))
  }

  const insight=createInsight(React,store,today,lastDays)
  const entries=Object.entries({...widgets,...createSuite(React,store,today,pages),...createGrowth(React,store,today,lastDays),trend:Trend,journal:Journal,...createPlanner(React,store,today),backup:createBackup(React,store,today),financeInsight:insight.finance,insightReport:insight.insight})
  return function Desk({configured}) {
    const [paper,setPaper]=useState(()=>{try{return localStorage.getItem('workbench.layout')==='paper'}catch{return false}})
    const [prefs,savePrefs]=useState(()=>loadPrefs(pages.length))
    const [page,select]=useState(prefs.start)
    const [warning,warn]=useState('')
    useEffect(()=>{
      const failed=()=>warn('浏览器保存失败，请先在「同步」中导出备份，避免刷新后丢失更改。')
      window.addEventListener('workbench-storage-error',failed)
      try{localStorage.setItem('pw:layout-v1',JSON.stringify(prefs))}catch{failed()}
      return ()=>window.removeEventListener('workbench-storage-error',failed)
    },[prefs])
    const [revision,refresh]=useState(0)
    const timerRef=React.useRef(null)
    const editorRef=React.useRef(null)
    function focus(task){
      if(!timerRef.current.start(task))return
      select(0)
      requestAnimationFrame(()=>document.querySelector('.slot.timer').scrollIntoView({block:'center'}))
    }
    const [day,setDay]=useState(today)
    useLayoutEffect(()=>{
      document.documentElement.dataset.theme=paper?'light':'dark'
      document.querySelector('meta[name=theme-color]').content=paper?'#f5f1e7':'#0e1012'
      try{localStorage.setItem('workbench.layout',paper?'paper':'pulse')}catch{}
    },[paper])
    useEffect(()=>{
      const id=setInterval(()=>setDay(today()),15000)
      return ()=>clearInterval(id)
    },[])
    const front=page===0&&paper
    const custom=page===0&&prefs.home.length>0
    const shown=custom?prefs.home:front?['tasks','timer','habits','journal','links']:views[page]
    return h('div',{className:'app-shell '+(paper?'paper':'pulse')+(prefs.compact?' dense':''),'data-accent':prefs.accent},
      h('div',{className:'container'},
        h(Header,{paper,setPaper,page,select,day,editorRef}),
        warning&&h('div',{role:'alert',className:'storage-error'},warning),
        h('main',{className:'desk page-'+page+(custom?' custom-home':'')},
          entries.map(([id,Widget])=>h('div',{key:id,className:'slot '+id,hidden:!shown.includes(id),style:custom?{order:shown.indexOf(id)}:{gridArea:id}},
            h(Widget,{key:id==='backup'?0:revision,paper,setPaper,prefs,savePrefs,day,focus,timerRef,editorRef,configured,onRestore:()=>{
              try{sessionStorage.removeItem('pw:timer')}catch{}
              refresh(r=>r+1)
            }})))),
        page===0&&h(Summary,{day,hideMoney:prefs.hideMoney}),
        h('footer',{className:'footer'},'个人工作台 v1.0 · 数据保存在本机'+(configured?' · 已开启云同步':''))))
  }
}
