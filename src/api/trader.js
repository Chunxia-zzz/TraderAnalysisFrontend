import axios from 'axios'

const client = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 10000,
})

// ── 健康检查 ──
export const getHealth = () => client.get('/health')

// ── 标的池 ──
export const getWatchlist = (params) => client.get('/api/watchlist', { params })
export const getWatchlistDetail = (code) => client.get(`/api/watchlist/${code}`)
export const addWatchlistStock = (payload) => client.post('/api/watchlist', payload)
export const updateWatchlistStock = (code, payload) => client.patch(`/api/watchlist/${code}`, payload)
export const deleteWatchlistStock = (code) => client.delete(`/api/watchlist/${code}`)
export const batchAddWatchlist = (payload) => client.post('/api/watchlist/batch', payload)
export const refreshSnapshot = (code) =>
  client.post('/api/watchlist/refresh-snapshot', null, { params: code ? { code } : {} })

// ── 技术指标 ──
export const getIndicators = (code, ktype = '1d', days = 60) =>
  client.get('/api/indicators', { params: { code, ktype, days } })
export const getIndicatorsLatest = (code, ktype = '1d') =>
  client.get('/api/indicators/latest', { params: { code, ktype } })

// ── 评分 ──
export const getScoresLatest = (code, date) =>
  client.get('/api/scores/latest', { params: { code, ...(date ? { date } : {}) } })
export const getScoresOverview = (date) =>
  client.get('/api/scores/overview', { params: { ...(date ? { date } : {}) } })

// ── EMA 交叉信号 ──
export const getEmaCrossSignals = (date) =>
  client.get('/api/ema-cross-signals', { params: { ...(date ? { date } : {}) } })

// ── 利弗莫尔关键点信号（独立体系，不并入 total_score）──
export const getLivermoreSignals = ({ date, source, allTide, refresh } = {}) =>
  client.get('/api/livermore/signals', {
    params: {
      ...(date ? { date } : {}),
      ...(source && source !== 'live' ? { source } : {}),
      ...(allTide ? { all: 1 } : {}),
      ...(refresh ? { refresh: 1 } : {}),
    },
    timeout: 30000,
  })
export const getLivermoreDetail = (code) =>
  client.get('/api/livermore/detail', { params: { code } })

// ── 市场温度（2026-11-10 起按指数拆分：SPY / QQQ 各一条 + 温差）──
export const getMarketTemperature = () => client.get('/api/market-temperature')
export const getMarketTemperatureHistory = (days = 465, start = '2025-01-01') =>
  client.get('/api/market-temperature/history', { params: { days, start } })
export const getAssetTemperatureHistory = (asset, days = 60) =>
  client.get('/api/asset-temperature/history', { params: { asset, days } })
// 今年以来涨跌幅（2026-11-14 取代温差）：基准 = 上年最后一个交易日收盘
export const getIndexYtdPerformance = (year) =>
  client.get('/api/index-ytd-performance', { params: year ? { year } : {} })

// ── 板块温度与轮动（spec 006）──
// 11 个行业板块，与宽基指数同算法、同阈值；RS 以 SPY 为基准
export const getSectorRotation = () => client.get('/api/sector-rotation')
export const getSectorRotationHistory = (days = 465) =>
  client.get('/api/sector-rotation/history', { params: { days } })

// ── 止盈止损 ──
export const getTpSl = (code, params) =>
  client.get('/api/tp-sl', { params: { code, ...params } })

// ── 信号回测 ──
export const getBacktestRun = (params) =>
  client.get('/api/backtest/run', { params, timeout: 30000 })

// ── 技术分析（支撑/压力位 + 形态 + 趋势）──
export const getAnalysis = (code, date, ktype = '1d') =>
  client.get('/api/analysis', { params: { code, ktype, ...(date ? { date } : {}) } })

// ── 交易信号（顶/底背离）──
export const getTradeSignals = (code, date) =>
  client.get('/api/trade-signals', { params: { code, ...(date ? { date } : {}) } })
export const getBottomSignals = (code, days = 7) =>
  client.get('/api/bottom-signals', { params: { code, days } })

// ── 基本面估值 ──
export const getFundamental = (code, date) =>
  client.get('/api/fundamental', { params: { code, ...(date ? { date } : {}) } })

// ── 每日优选（巴菲特原则做多）──
export const getDailyPicks = (date) =>
  client.get('/api/daily-picks', { params: { ...(date ? { date } : {}) }, timeout: 30000 })

// ── 自媒体文案生成 ──
export const getContentGenerator = (code, platform, date) =>
  client.get('/api/content-generator', {
    params: { code, ...(platform ? { platform } : {}), ...(date ? { date } : {}) },
    timeout: 30000,
  })

// ── 市场复盘报告 ──
export const getReview = (type, date) =>
  client.get('/api/review', { params: { type, ...(date ? { date } : {}) }, timeout: 30000 })

// ── 内容模板管理 ──
export const listContentTemplates = () => client.get('/api/content-templates')
export const saveContentTemplate = (key, payload) =>
  client.put(`/api/content-templates/${key}`, payload)
export const deleteContentTemplate = (key) => client.delete(`/api/content-templates/${key}`)

// 持仓 / 目标仓位：前端页面已于 2026-11-02 下线，后端接口保留（仍可被脚本直接调用）。
// 见 specs/002-retire-position-allocation/
