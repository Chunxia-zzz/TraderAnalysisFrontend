<template>
  <div>
    <a-spin :spinning="loading">
      <template v-if="data">
        <!-- ── 概览 ── -->
        <div class="card overview-card">
          <div class="ov-left">
            <div class="ov-date">{{ data.date }}</div>
            <div class="ov-title">11 个行业板块</div>
          </div>
          <div class="ov-divider"></div>
          <div class="ov-breadth">
            <div class="ov-big mono" :class="breadthClass">{{ data.breadth.ma200_above }}<span class="ov-total">/{{ data.breadth.total }}</span></div>
            <div class="ov-label">板块在 MA200 上方</div>
          </div>
          <div class="ov-divider"></div>
          <div class="ov-quadrants">
            <div v-for="q in QUADRANT_LEGEND" :key="q.key" class="ov-q">
              <span class="q-dot" :style="{ background: q.color }"></span>
              <span class="q-name">{{ q.label }}</span>
              <span class="q-count mono">{{ countQuadrant(q.key) }}</span>
            </div>
          </div>
        </div>

        <!-- ── 四象限散点 ── -->
        <div class="card" style="padding:20px 24px;margin-bottom:16px">
          <div class="card-title">温度 × 相对强度四象限</div>
          <div class="subtle-line">
            横轴=温度（越右越恐慌），纵轴=RS20（向上=跑赢大盘）。右上「超卖转强」是均值回归与轮动的共振区；
            右下是跌得多但还在更弱，不构成机会。点击气泡可查看该板块温度历史。
          </div>
          <div ref="quadrantChartRef" style="width:100%;height:400px"></div>
        </div>

        <!-- ── 位置明细表 ── -->
        <div class="card" style="padding:20px 24px;margin-bottom:16px">
          <div class="card-title">板块位置明细</div>
          <div class="subtle-line">
            按温度降序。MA50 / MA200 是你主要观测的位置口径；「50&gt;200」为趋势排列，空表示未形成多头排列。
          </div>
          <div class="table-wrap">
            <table class="sector-table">
              <thead>
                <tr>
                  <th>板块</th>
                  <th class="num">温度</th>
                  <th class="num">距 ATH</th>
                  <th class="num">vs MA50</th>
                  <th class="num">vs MA200</th>
                  <th class="center">50&gt;200</th>
                  <th class="num">RS 20日</th>
                  <th>象限</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in sortedSectors" :key="s.key" :class="{ 'row-dim': s.data_insufficient }">
                  <td>
                    <span class="sector-code mono">{{ s.key }}</span>
                    <span class="sector-name">{{ s.label }}</span>
                    <span v-if="s.note" class="note-flag" :title="s.note">⚑</span>
                  </td>
                  <td class="num mono" :style="{ color: tempColor(s.composite_score) }">
                    {{ s.composite_score != null ? s.composite_score.toFixed(1) : '—' }}
                  </td>
                  <td class="num mono">{{ fmtPct(s.ath_drawdown_pct) }}</td>
                  <td class="num mono" :class="signClass(s.vs_ma50_pct)">{{ fmtPct(s.vs_ma50_pct, true) }}</td>
                  <td class="num mono" :class="signClass(s.vs_ma200_pct)">{{ fmtPct(s.vs_ma200_pct, true) }}</td>
                  <td class="center">
                    <span v-if="s.ma50_above_ma200 === true" class="tag-ok">是</span>
                    <span v-else-if="s.ma50_above_ma200 === false" class="tag-no">否</span>
                    <span v-else class="muted">—</span>
                  </td>
                  <td class="num mono" :class="signClass(s.rs_change_20d)">{{ fmtPct(s.rs_change_20d, true) }}</td>
                  <td>
                    <span class="quad-tag" :style="quadTagStyle(s.quadrant.key)">{{ s.quadrant.label }}</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- ── 广度 ── -->
        <div class="card" style="padding:20px 24px;margin-bottom:16px">
          <div class="card-title">板块广度（MA200 上方个数）</div>
          <div class="subtle-line">
            指数创新高而这条线走低 = 上涨靠少数权重股，内部在恶化。左轴广度 0~11，右轴 SPY 收盘。
          </div>
          <div ref="breadthChartRef" style="width:100%;height:320px"></div>
        </div>

        <!-- ── 单板块温度历史 ── -->
        <div class="card" style="padding:20px 24px">
          <div class="card-title">
            单板块温度历史
            <a-select
              v-model:value="selectedSector"
              size="small"
              style="width:140px;margin-left:12px"
              :options="sectorOptions"
            />
          </div>
          <div ref="sectorChartRef" style="width:100%;height:300px"></div>
        </div>

        <!-- ── 口径说明 ── -->
        <div class="notes-card">
          <div class="note-item" v-for="(text, key) in data.notes" :key="key">
            <span class="note-bullet">·</span>{{ text }}
          </div>
        </div>
      </template>

      <a-empty v-else-if="!loading" description="暂无板块数据，请先运行 trader-analysis temperature --scope sector" />
    </a-spin>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue'
import * as echarts from 'echarts'
import { getSectorRotation, getSectorRotationHistory } from '../api/trader'

// ── 常量 ──
// 象限顺序与配色：只在这里定义，后端给 key/label，颜色属展示层
const QUADRANT_LEGEND = [
  { key: 'oversold_improving', label: '超卖转强', color: '#cf222e' },
  { key: 'oversold_weakening', label: '超卖走弱', color: '#8250df' },
  { key: 'strong_improving',   label: '强势跑赢', color: '#1f883d' },
  { key: 'strong_weakening',   label: '强势转弱', color: '#8b949e' },
]

const QUAD_COLOR = Object.fromEntries(QUADRANT_LEGEND.map(q => [q.key, q.color]))

// ── 状态 ──
const loading = ref(true)
const data = ref(null)
const history = ref(null)
const selectedSector = ref('XLK')

const quadrantChartRef = ref(null)
const breadthChartRef = ref(null)
const sectorChartRef = ref(null)
let quadrantChart = null
let breadthChart = null
let sectorChart = null

// ── 计算 ──
const sortedSectors = computed(() => {
  if (!data.value) return []
  return [...data.value.sectors].sort((a, b) => {
    if (a.composite_score == null) return 1
    if (b.composite_score == null) return -1
    return b.composite_score - a.composite_score
  })
})

const sectorOptions = computed(() => {
  if (!data.value) return []
  return data.value.sectors.map(s => ({ value: s.key, label: `${s.key} ${s.label}` }))
})

const breadthClass = computed(() => {
  if (!data.value) return ''
  const r = data.value.breadth.ma200_above / data.value.breadth.total
  if (r >= 0.7) return 'up'
  if (r <= 0.3) return 'down'
  return ''
})

function countQuadrant(key) {
  if (!data.value) return 0
  return data.value.sectors.filter(s => s.quadrant.key === key).length
}

// ── 格式化 ──
function fmtPct(v, withSign = false) {
  if (v == null) return '—'
  const s = v.toFixed(1)
  return `${withSign && v > 0 ? '+' : ''}${s}%`
}

function signClass(v) {
  if (v == null) return ''
  if (v > 0) return 'up'
  if (v < 0) return 'down'
  return ''
}

function tempColor(score) {
  if (score == null) return 'var(--text-muted)'
  if (score >= 75) return '#cf222e'
  if (score >= 60) return '#bf8700'
  if (score >= 40) return 'var(--text)'
  return '#0550ae'
}

function quadTagStyle(key) {
  const c = QUAD_COLOR[key]
  if (!c) return {}
  return { color: c, borderColor: c, background: `${c}14` }
}

// ── 图表 ──
function renderQuadrant() {
  const el = quadrantChartRef.value
  if (!el) return
  if (!quadrantChart) quadrantChart = echarts.init(el)

  const points = sortedSectors.value.filter(s => s.composite_score != null && s.rs_change_20d != null)
  const rsValues = points.map(s => s.rs_change_20d)
  const yMin = Math.min(0, ...rsValues) - 1
  const yMax = Math.max(0, ...rsValues) + 1

  const series = QUADRANT_LEGEND.map(q => ({
    name: q.label,
    type: 'scatter',
    symbolSize: 16,
    itemStyle: { color: q.color, opacity: 0.85 },
    label: {
      show: true,
      position: 'top',
      formatter: p => p.data.key,
      fontSize: 11,
      color: '#59636e',
    },
    data: points
      .filter(s => s.quadrant.key === q.key)
      .map(s => ({
        key: s.key,
        label: s.label,
        value: [s.composite_score, s.rs_change_20d],
      })),
  }))

  // 四块背景：以温度 60 / RS20 的 0 轴切分。
  // 注意方位：温度向右增大，所以「超卖」在右侧；RS 向上为正。
  // 标签用实色 + 白描边：半透明字压在网格线上会看不清。
  const area = (x0, y0, x1, y1, bg, textColor, text) => [
    {
      xAxis: x0,
      yAxis: y0,
      itemStyle: { color: bg },
      label: {
        show: true,
        position: 'insideTop',
        formatter: text,
        color: textColor,
        fontSize: 11,
        fontWeight: 700,
        textBorderColor: 'rgba(255,255,255,0.9)',
        textBorderWidth: 3,
      },
    },
    { xAxis: x1, yAxis: y1 },
  ]

  const areas = [
    // 右上：温度高（超卖）+ RS 正（转强）
    area(60, 0, 100, yMax, 'rgba(207,34,46,0.10)', '#cf222e', '超卖转强'),
    // 右下：温度高 + RS 负（走弱）
    area(60, yMin, 100, 0, 'rgba(130,80,223,0.08)', '#8250df', '超卖走弱'),
    // 左上：温度低（强势）+ RS 正（跑赢）
    area(0, 0, 60, yMax, 'rgba(31,136,61,0.08)', '#1f883d', '强势跑赢'),
    // 左下：温度低 + RS 负（转弱）
    area(0, yMin, 60, 0, 'rgba(139,148,158,0.08)', '#59636e', '强势转弱'),
  ]

  if (series[0]) {
    series[0].markArea = { silent: true, data: areas }
  }

  quadrantChart.setOption({
    tooltip: {
      formatter: p => {
        const [temp, rs] = p.data.value
        return `<b>${p.data.key} ${p.data.label}</b><br/>温度 ${temp.toFixed(1)}<br/>RS20 ${rs > 0 ? '+' : ''}${rs.toFixed(1)}%`
      },
    },
    legend: { top: 0, left: 'center', itemGap: 16, textStyle: { color: '#59636e', fontSize: 11 } },
    grid: { left: 60, right: 30, bottom: 46, top: 54 },
    xAxis: {
      type: 'value',
      name: '温度',
      min: 0,
      max: 100,
      nameTextStyle: { color: '#8b949e', fontSize: 11 },
      axisLabel: { color: '#8b949e', fontSize: 11 },
      splitLine: { lineStyle: { color: 'rgba(139,148,158,0.12)' } },
    },
    yAxis: {
      type: 'value',
      name: 'RS 20日 %',
      min: yMin,
      max: yMax,
      nameTextStyle: { color: '#8b949e', fontSize: 11 },
      axisLabel: { color: '#8b949e', fontSize: 11, formatter: '{value}%' },
      splitLine: { lineStyle: { color: 'rgba(139,148,158,0.12)' } },
    },
    series,
  }, true)

  // 点击气泡 → 切到该板块温度历史
  quadrantChart.off('click')
  quadrantChart.on('click', params => {
    if (params.data && params.data.key) selectedSector.value = params.data.key
  })

  quadrantChart.resize()
}

function renderBreadth() {
  const el = breadthChartRef.value
  if (!el || !history.value) return
  if (!breadthChart) breadthChart = echarts.init(el)

  const b = history.value.breadth || []
  const spy = history.value.spy || []
  const spyMap = Object.fromEntries(spy.map(p => [p.date, p.close]))
  const dates = b.map(p => p.date)

  breadthChart.setOption({
    tooltip: { trigger: 'axis' },
    legend: { top: 0, left: 'center', textStyle: { color: '#59636e', fontSize: 11 } },
    grid: { left: 56, right: 64, bottom: 44, top: 44 },
    xAxis: {
      type: 'category',
      data: dates,
      boundaryGap: false,
      axisLabel: { color: '#8b949e', fontSize: 11, hideOverlap: true },
    },
    yAxis: [
      {
        type: 'value',
        name: '广度',
        min: 0,
        max: history.value.total || 11,
        nameTextStyle: { color: '#8b949e', fontSize: 11 },
        axisLabel: { color: '#8b949e', fontSize: 11 },
        splitLine: { lineStyle: { color: 'rgba(139,148,158,0.12)' } },
      },
      {
        type: 'value',
        name: 'SPY',
        nameTextStyle: { color: '#8b949e', fontSize: 11 },
        axisLabel: { color: '#8b949e', fontSize: 11 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: 'MA200 上方板块数',
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { color: '#0550ae', width: 2 },
        itemStyle: { color: '#0550ae' },
        areaStyle: { color: 'rgba(5,80,174,0.10)' },
        data: b.map(p => p.above),
      },
      {
        name: 'SPY 收盘',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        showSymbol: false,
        lineStyle: { color: '#8b949e', width: 1.4, type: 'dashed' },
        itemStyle: { color: '#8b949e' },
        data: dates.map(d => (d in spyMap ? spyMap[d] : null)),
      },
    ],
  }, true)

  breadthChart.resize()
}

function renderSectorHistory() {
  const el = sectorChartRef.value
  if (!el || !history.value) return
  if (!sectorChart) sectorChart = echarts.init(el)

  const item = (history.value.series || []).find(s => s.key === selectedSector.value)
  if (!item) {
    sectorChart.clear()
    return
  }

  sectorChart.setOption({
    tooltip: {
      trigger: 'axis',
      valueFormatter: v => (v == null ? '-' : Number(v).toFixed(1)),
    },
    grid: { left: 56, right: 30, bottom: 44, top: 30 },
    xAxis: {
      type: 'category',
      data: item.points.map(p => p.date),
      boundaryGap: false,
      axisLabel: { color: '#8b949e', fontSize: 11, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      name: '温度',
      min: 0,
      max: 100,
      nameTextStyle: { color: '#8b949e', fontSize: 11 },
      axisLabel: { color: '#8b949e', fontSize: 11 },
      splitLine: { lineStyle: { color: 'rgba(139,148,158,0.12)' } },
    },
    series: [
      {
        name: `${item.key} ${item.label} 温度`,
        type: 'line',
        smooth: true,
        showSymbol: false,
        lineStyle: { color: QUAD_COLOR.oversold_improving, width: 1.8 },
        itemStyle: { color: QUAD_COLOR.oversold_improving },
        data: item.points.map(p => p.composite_score),
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: '#8b949e', type: 'dashed', width: 1 },
          label: { show: true, position: 'end', formatter: '60', color: '#8b949e', fontSize: 10 },
          data: [{ yAxis: 60 }],
        },
      },
    ],
  }, true)

  sectorChart.resize()
}

function renderAll() {
  renderQuadrant()
  renderBreadth()
  renderSectorHistory()
}

function onResize() {
  quadrantChart?.resize()
  breadthChart?.resize()
  sectorChart?.resize()
}

// ── 加载 ──
async function load() {
  loading.value = true
  try {
    const [latestRes, historyRes] = await Promise.allSettled([
      getSectorRotation(),
      getSectorRotationHistory(),
    ])
    data.value = latestRes.status === 'fulfilled' ? (latestRes.value.data || null) : null
    history.value = historyRes.status === 'fulfilled' ? (historyRes.value.data || null) : null

    await nextTick()
    renderAll()
  } finally {
    loading.value = false
  }
}

watch(selectedSector, () => {
  renderSectorHistory()
})

onMounted(load)
onUnmounted(() => {
  quadrantChart?.dispose()
  breadthChart?.dispose()
  sectorChart?.dispose()
  quadrantChart = breadthChart = sectorChart = null
  window.removeEventListener('resize', onResize)
})
window.addEventListener('resize', onResize)
</script>

<style scoped>
/* ── 概览 ── */
.overview-card {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 18px 24px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}
.ov-date { font-size: 12px; color: var(--text-muted); font-family: 'DM Mono', monospace; }
.ov-title { font-size: 15px; font-weight: 700; color: var(--text); margin-top: 2px; }
.ov-divider { width: 1px; height: 34px; background: var(--border-subtle, #e5e7eb); }
.ov-breadth { display: flex; flex-direction: column; align-items: center; }
.ov-big { font-size: 26px; font-weight: 700; line-height: 1.1; }
.ov-big.up { color: #1f883d; }
.ov-big.down { color: #cf222e; }
.ov-total { font-size: 14px; color: var(--text-muted); font-weight: 400; }
.ov-label { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
.ov-quadrants { display: flex; gap: 18px; flex-wrap: wrap; }
.ov-q { display: flex; align-items: center; gap: 6px; }
.q-dot { width: 8px; height: 8px; border-radius: 50%; }
.q-name { font-size: 12px; color: var(--text-secondary); }
.q-count { font-size: 13px; font-weight: 700; color: var(--text); }

/* ── 说明文字 ── */
.subtle-line {
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-muted);
  margin: 6px 0 4px;
}

/* ── 表格 ── */
.table-wrap { overflow-x: auto; }
.sector-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  margin-top: 8px;
}
.sector-table th {
  text-align: left;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  padding: 8px 10px;
  border-bottom: 1px solid var(--border-subtle, #e5e7eb);
  white-space: nowrap;
}
.sector-table td {
  padding: 9px 10px;
  border-bottom: 1px solid var(--border-subtle, #f0f2f4);
  color: var(--text);
  white-space: nowrap;
}
.sector-table tr:hover td { background: var(--bg-hover); }
.sector-table .num { text-align: right; }
.sector-table .center { text-align: center; }
.sector-code { font-size: 12px; font-weight: 700; margin-right: 6px; }
.sector-name { font-size: 12px; color: var(--text-secondary); }
.note-flag { color: var(--accent); margin-left: 4px; cursor: help; }
.row-dim { opacity: 0.45; }

.up { color: #1f883d; }
.down { color: #cf222e; }
.muted { color: var(--text-muted); }

.tag-ok { color: #1f883d; font-size: 12px; }
.tag-no { color: var(--text-muted); font-size: 12px; }

.quad-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 10px;
  border: 1px solid;
  font-size: 11px;
  font-weight: 600;
}

/* ── 口径说明 ── */
.notes-card {
  margin-top: 16px;
  padding: 14px 18px;
  border-radius: 8px;
  background: var(--accent-bg);
  border: 1px solid #f0e0a8;
}
.note-item {
  font-size: 11px;
  line-height: 1.8;
  color: #7a5b00;
}
.note-bullet { margin-right: 6px; }
</style>
