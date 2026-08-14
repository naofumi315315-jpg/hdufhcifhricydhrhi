"use strict";

/**
 * BloxdTool Map Canvas Renderer
 * 2D プレビュー描画モジュール
 */
class MapRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        this.showHeatmap = true;
        this.autoFit = true;

        this.zoom = 1;
        this.offsetX = 0;
        this.offsetZ = 0;

        this.selectedMeasurementIndex = -1;

        this.mouseCoordinateCallback = null;
        this.measurementSelectedCallback = null;

        this.resizeCanvas();
        window.addEventListener("resize", () => {
            this.resizeCanvas();
            this.renderCurrent();
        });

        this.setupEvents();
    }

    resizeCanvas() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.canvas.width = rect.width;
        this.canvas.height = rect.height;
    }

    setHeatmapVisible(visible) {
        this.showHeatmap = visible;
    }

    setMouseCoordinateCallback(cb) {
        this.mouseCoordinateCallback = cb;
    }

    setMeasurementSelectedCallback(cb) {
        this.measurementSelectedCallback = cb;
    }

    setupEvents() {
        let isDragging = false;
        let startX, startY;

        this.canvas.addEventListener("mousedown", (e) => {
            isDragging = true;
            startX = e.clientX;
            startY = e.clientY;
        });

        window.addEventListener("mousemove", (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            const world = this.screenToWorld(mouseX, mouseY);
            if (this.mouseCoordinateCallback) {
                this.mouseCoordinateCallback(world);
            }

            if (isDragging) {
                const dx = e.clientX - startX;
                const dy = e.clientY - startY;
                startX = e.clientX;
                startY = e.clientY;

                this.offsetX += dx;
                this.offsetZ += dy;
                this.autoFit = false;
                this.renderCurrent();
            }
        });

        window.addEventListener("mouseup", () => {
            isDragging = false;
        });

        this.canvas.addEventListener("wheel", (e) => {
            e.preventDefault();
            const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
            this.zoom *= zoomFactor;
            this.autoFit = false;
            this.renderCurrent();
        }, { passive: false });

        this.canvas.addEventListener("click", (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            if (!this.lastMeasurements) return;

            let closestIdx = -1;
            let minDist = 15; // クリック判定ピクセル

            this.lastMeasurements.forEach((m, idx) => {
                const screen = this.worldToScreen(m.x, m.z);
                const dist = Math.hypot(screen.x - mouseX, screen.y - mouseY);
                if (dist < minDist) {
                    minDist = dist;
                    closestIdx = idx;
                }
            });

            this.selectedMeasurementIndex = closestIdx;
            if (this.measurementSelectedCallback) {
                this.measurementSelectedCallback(closestIdx);
            }
            this.renderCurrent();
        });
    }

    worldToScreen(x, z) {
        const cx = this.canvas.width / 2 + this.offsetX;
        const cy = this.canvas.height / 2 + this.offsetZ;

        return {
            x: cx + x * this.zoom,
            y: cy + z * this.zoom
        };
    }

    screenToWorld(sx, sy) {
        const cx = this.canvas.width / 2 + this.offsetX;
        const cy = this.canvas.height / 2 + this.offsetZ;

        return {
            x: (sx - cx) / this.zoom,
            z: (sy - cy) / this.zoom
        };
    }

    calculateAutoFit(measurements, result) {
        let minX = Infinity, maxX = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;

        const points = [...measurements];
        if (result) points.push(result);

        if (points.length === 0) {
            this.zoom = 1;
            this.offsetX = 0;
            this.offsetZ = 0;
            return;
        }

        points.forEach(p => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minZ = Math.min(minZ, p.z);
            maxZ = Math.max(maxZ, p.z);
        });

        const spanX = Math.max((maxX - minX), 50);
        const spanZ = Math.max((maxZ - minZ), 50);

        const padding = 80;
        const scaleX = (this.canvas.width - padding) / spanX;
        const scaleZ = (this.canvas.height - padding) / spanZ;

        this.zoom = Math.min(scaleX, scaleZ);

        const midX = (minX + maxX) / 2;
        const midZ = (minZ + maxZ) / 2;

        this.offsetX = -midX * this.zoom;
        this.offsetZ = -midZ * this.zoom;
    }

    renderCurrent() {
        if (this.lastMeasurements) {
            this.render(this.lastMeasurements, this.lastResult);
        }
    }

    render(measurements = [], result = null) {
        this.lastMeasurements = measurements;
        this.lastResult = result;

        if (this.autoFit) {
            this.calculateAutoFit(measurements, result);
        }

        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        // 背景グリッド描画
        this.drawGrid();

        // ヒートマップ描画 (推定結果の候補群)
        if (this.showHeatmap && result && result.candidates) {
            this.drawHeatmap(result.candidates);
        }

        // 測定点 & 円描画
        measurements.forEach((m, idx) => {
            const isSelected = idx === this.selectedMeasurementIndex;
            const center = this.worldToScreen(m.x, m.z);
            const radius = m.distance * this.zoom;

            // 円（距離）
            ctx.beginPath();
            ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
            ctx.strokeStyle = isSelected ? "#38bdf8" : "rgba(56, 189, 248, 0.4)";
            ctx.lineWidth = isSelected ? 3 : 1.5;
            ctx.stroke();

            // 測定点
            ctx.beginPath();
            ctx.arc(center.x, center.y, isSelected ? 6 : 4, 0, Math.PI * 2);
            ctx.fillStyle = isSelected ? "#f43f5e" : "#38bdf8";
            ctx.fill();

            // ラベル
            ctx.fillStyle = "#f8fafc";
            ctx.font = "12px sans-serif";
            ctx.fillText(`#${idx + 1}`, center.x + 8, center.y - 8);
        });

        // 推定位置ピン描画
        if (result) {
            const resPos = this.worldToScreen(result.x, result.z);

            ctx.beginPath();
            ctx.arc(resPos.x, resPos.y, 8, 0, Math.PI * 2);
            ctx.fillStyle = "#22c55e";
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = "#22c55e";
            ctx.font = "bold 14px sans-serif";
            ctx.fillText(`Target (Y: ${result.y.toFixed(1)})`, resPos.x + 12, resPos.y + 4);
        }
    }

    drawGrid() {
        const ctx = this.ctx;
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 1;

        const step = 50 * this.zoom;
        if (step < 10) return;

        const startWorld = this.screenToWorld(0, 0);
        const endWorld = this.screenToWorld(this.canvas.width, this.canvas.height);

        const startX = Math.floor(startWorld.x / 50) * 50;
        const endX = Math.ceil(endWorld.x / 50) * 50;
        const startZ = Math.floor(startWorld.z / 50) * 50;
        const endZ = Math.ceil(endWorld.z / 50) * 50;

        for (let x = startX; x <= endX; x += 50) {
            const p = this.worldToScreen(x, 0);
            ctx.beginPath();
            ctx.moveTo(p.x, 0);
            ctx.lineTo(p.x, this.canvas.height);
            ctx.stroke();
        }

        for (let z = startZ; z <= endZ; z += 50) {
            const p = this.worldToScreen(0, z);
            ctx.beginPath();
            ctx.moveTo(0, p.y);
            ctx.lineTo(this.canvas.width, p.y);
            ctx.stroke();
        }
    }

    drawHeatmap(candidates) {
        const ctx = this.ctx;
        const maxErr = Math.max(...candidates.map(c => c.error), 1);

        candidates.forEach(c => {
            const pos = this.worldToScreen(c.x, c.z);
            const intensity = 1 - Math.min(c.error / maxErr, 1);

            ctx.beginPath();
            ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(244, 63, 94, ${intensity * 0.6})`;
            ctx.fill();
        });
    }
}
