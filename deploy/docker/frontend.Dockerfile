# TraderAnalysis 前端镜像（多阶段构建）
#
# 阶段 1：node 构建 Vue（npm run build → dist/）
# 阶段 2：nginx 托管静态产物，并反代 /api、/v1、/health 到 backend
#
# 构建：docker build -t trader-analysis-frontend -f deploy/docker/frontend.Dockerfile .
# 注意：本文件位于独立前端仓库 F:\TraderAnalysisFrontend，与后端仓库分离

# ── 阶段 1：构建 ──────────────────────────────────────────────
FROM node:20-alpine AS build
WORKDIR /app

# 先装依赖（利用层缓存）
COPY package.json package-lock.json ./
# 配国内 npm 源，规避直连 npm registry 的龟速
RUN npm ci --registry=https://registry.npmmirror.com

# 拷贝源码并构建
COPY . .
RUN npm run build

# ── 阶段 2：托管 ──────────────────────────────────────────────
FROM nginx:alpine

# 自定义 nginx 配置（含前端 history 路由 + 后端反代）
COPY deploy/docker/nginx.conf /etc/nginx/conf.d/default.conf

# 拷贝构建产物
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
