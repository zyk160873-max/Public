// v0.8 数据中心：财务分析 + 个人数据报告。
// 与其它模块一致，用 React.createElement 工厂注入，避免改动压缩主包。
export function createInsight(React, store, today, lastDays) {
  const {createElement: h, useState, useMemo} = React
  const money = n => Number(n || 0).toLocaleString('zh-CN', {maximumFractionDigits: 2})
  const monthKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const PALETTE = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#0ea5e9', '#a855f7', '#64748b']

  function Finance({day}) {
    const transactions = store(s => s.transactions)
    const [tab, setTab] = useState('trend')
    const monthly = useMemo(() => {
      const base = new Date()
      base.setDate(1)
      const keys = []
      for (let i = 5; i >= 0; i -= 1) {
        const d = new Date(base)
        d.setMonth(base.getMonth() - i)
        keys.push(monthKey(d))
      }
      return keys.map(key => {
        const rows = transactions.filter(t => t.date.startsWith(key))
        const income = rows.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
        const expense = rows.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
        return {key, label: key.slice(5) + '月', income, expense, net: income - expense}
      })
    }, [transactions,day])
    const share = useMemo(() => {
      const key = monthKey(new Date())
      const rows = transactions.filter(t => t.date.startsWith(key) && t.type === 'expense')
      const total = rows.reduce((s, t) => s + t.amount, 0)
      const map = new Map()
      rows.forEach(t => map.set(t.category, (map.get(t.category) || 0) + t.amount))
      return {total, list: [...map.entries()].sort((a, b) => b[1] - a[1])}
    }, [transactions,day])
    const max = Math.max(1, ...monthly.flatMap(m => [m.income, m.expense]))
    const avg = monthly.reduce((s, m) => s + m.expense, 0) / 6

    return h('div', {className: 'insight-panel'},
      h('div', {className: 'insight-tabs'},
        h('button', {className: tab === 'trend' ? 'active' : '', onClick: () => setTab('trend')}, '收支趋势'),
        h('button', {className: tab === 'share' ? 'active' : '', onClick: () => setTab('share')}, '支出构成')),
      tab === 'trend' ? h('div', {className: 'insight-body'},
        h('div', {className: 'insight-legend'},
          h('span', null, h('i', {className: 'dot income'}), '收入'),
          h('span', null, h('i', {className: 'dot expense'}), '支出')),
        h('div', {className: 'insight-chart'}, monthly.map(m =>
          h('div', {className: 'chart-col', key: m.key, title: `${m.key} 收入 ${money(m.income)} / 支出 ${money(m.expense)} / 结余 ${money(m.net)}`},
            h('div', {className: 'chart-bars'},
              h('span', {className: 'chart-bar income', style: {height: `${(m.income / max) * 100}%`}}),
              h('span', {className: 'chart-bar expense', style: {height: `${(m.expense / max) * 100}%`}})),
            h('small', null, m.label)))),
        h('div', {className: 'insight-metrics'},
          h('div', null, h('small', null, '月均支出'), h('strong', null, money(avg))),
          h('div', null, h('small', null, '近6月净结余'), h('strong', {className: monthly.reduce((s, m) => s + m.net, 0) >= 0 ? 'income' : 'expense'}, money(monthly.reduce((s, m) => s + m.net, 0)))))) :
        h('div', {className: 'insight-body'},
          share.list.length === 0 ? h('div', {className: 'empty'}, h('span', null, '本月还没有支出数据')) :
            share.list.map(([cat, value], i) => h('div', {className: 'insight-share', key: cat},
              h('span', {className: 'dot', style: {background: PALETTE[i % PALETTE.length]}}),
              h('span', {className: 'insight-label'}, cat),
              h('span', {className: 'insight-track'}, h('span', {className: 'insight-fill', style: {width: `${(value / share.total) * 100}%`, background: PALETTE[i % PALETTE.length]}})),
              h('span', {className: 'insight-value'}, money(value)),
              h('span', {className: 'insight-pct'}, `${((value / share.total) * 100).toFixed(0)}%`)))))
  }

  function Report({day}) {
    const transactions = store(s => s.transactions)
    const todos = store(s => s.todos)
    const habits = store(s => s.habits)
    const sessions = store(s => s.sessions)
    const notes = store(s => s.notes)
    const jobs = store(s => s.jobs)
    const studyPlans = store(s => s.studyPlans)
    const studyLogs = store(s => s.studyLogs)
    const stats = useMemo(() => {
      const done = todos.filter(t => t.done).length
      const minutes = sessions.reduce((s, x) => s + x.minutes, 0)
      const habitDates = new Set(habits.flatMap(x => x.dates))
      let streak = 0
      for (const day of [...lastDays(60)].reverse()) {
        if (habitDates.has(day)) streak += 1
        else break
      }
      const income = transactions.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
      const expense = transactions.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
      return {
        done, total: todos.length, streak, minutes,
        sessions: sessions.length, notes: notes.length, jobs: jobs.length,
        plans: studyPlans.length, study: studyLogs.reduce((s, l) => s + l.minutes, 0),
        income, expense, balance: income - expense,
      }
    }, [todos, habits, sessions, notes, jobs, studyPlans, studyLogs, transactions,day])

    function exportReport() {
      const now = new Date().toLocaleString('zh-CN')
      const lines = [
        '# 个人数据报告', '', `> 生成时间：${now}`, '',
        '## 效率', `- 待办：${stats.done}/${stats.total} 已完成`,
        `- 习惯打卡：连续 ${stats.streak} 天`, `- 番茄钟：${stats.sessions} 次，累计 ${stats.minutes} 分钟`, '',
        '## 财务', `- 累计收入：${money(stats.income)} 元`, `- 累计支出：${money(stats.expense)} 元`,
        `- 累计结余：${money(stats.balance)} 元`, '',
        '## 知识与求职', `- 笔记：${stats.notes} 篇`, `- 学习计划：${stats.plans} 项，累计 ${stats.study} 分钟`,
        `- 收藏岗位：${stats.jobs} 个`,
      ]
      try {
        const blob = new Blob([lines.join('\n')], {type: 'text/markdown;charset=utf-8'})
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `个人数据报告-${today()}.md`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      } catch (e) {
        alert('导出失败：' + e.message)
      }
    }

    const cards = [
      ['待办完成', `${stats.done}/${stats.total}`], ['连续打卡', `${stats.streak} 天`],
      ['专注时长', `${stats.minutes} 分`], ['笔记 / 岗位', `${stats.notes}/${stats.jobs}`],
      ['累计结余', money(stats.balance), stats.balance >= 0 ? 'income' : 'expense'],
      ['学习时长', `${stats.study} 分`],
    ]
    return h('div', {className: 'insight-panel'},
      h('div', {className: 'report-grid'}, cards.map(([label, value, cls]) =>
        h('div', {key: label}, h('small', null, label), h('strong', {className: cls}, value)))),
      h('p', {className: 'insight-hint'}, '导出的 Markdown 报告包含收支金额和累计数据，请妥善保管。'),
      h('button', {className: 'primary-btn', onClick: exportReport}, '导出数据报告'))
  }

  return {finance: Finance, insight: Report}
}
