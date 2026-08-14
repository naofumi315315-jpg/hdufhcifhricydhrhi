"use strict";

/**
 * BloxdTool Solver
 * Version: 2.0.0 (3D対応)
 *
 * 座標推定アルゴリズム本体
 */
class Solver {
    constructor(measurements) {
        this.measurements = measurements.map(m => ({
            x: m.x,
            y: typeof m.y === "number" ? m.y : 0,
            z: m.z,
            distance: m.distance
        }));
        this.validateMeasurements();
    }

    validateMeasurements() {
        if (!Array.isArray(this.measurements) || this.measurements.length < 2) {
            throw new Error("2つ以上の測定が必要です。");
        }
        for (const m of this.measurements) {
            if (typeof m.x !== "number" || typeof m.y !== "number" || typeof m.z !== "number" || typeof m.distance !== "number") {
                throw new Error("無効な座標データが含まれています。");
            }
        }
    }

    // 3次元の距離計算 (ピタゴラスの定理)
    distance(x1, y1, z1, x2, y2, z2) {
        return Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    }

    measurementError(measurement, x, y, z) {
        const actualDistance = this.distance(x, y, z, measurement.x, measurement.y, measurement.z);
        return Math.abs(actualDistance - measurement.distance);
    }

    weightedError(x, y, z) {
        let total = 0;
        let weightSum = 0;
        for (const m of this.measurements) {
            const error = this.measurementError(m, x, y, z);
            const weight = 1 / Math.max(m.distance, 1);
            total += error * weight;
            weightSum += weight;
        }
        return total / weightSum;
    }

    getBounds() {
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;

        for (const m of this.measurements) {
            minX = Math.min(minX, m.x - m.distance);
            maxX = Math.max(maxX, m.x + m.distance);
            minY = Math.min(minY, m.y - m.distance);
            maxY = Math.max(maxY, m.y + m.distance);
            minZ = Math.min(minZ, m.z - m.distance);
            maxZ = Math.max(maxZ, m.z + m.distance);
        }

        return { minX, maxX, minY, maxY, minZ, maxZ };
    }

    searchArea(minX, maxX, minY, maxY, minZ, maxZ, step) {
        const candidates = [];

        for (let x = minX; x <= maxX; x += step) {
            for (let y = minY; y <= maxY; y += step) {
                for (let z = minZ; z <= maxZ; z += step) {
                    const error = this.weightedError(x, y, z);
                    candidates.push({ x, y, z, error });
                }
            }
        }

        candidates.sort((a, b) => a.error - b.error);
        return candidates.slice(0, 200);
    }

    solve() {
        const startTime = performance.now();
        const b = this.getBounds();

        // 段階的グリッド探索 (100m -> 20m -> 5m -> 1m)
        let best = this.searchArea(b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, 100)[0];
        if (!best) best = { x: 0, y: 0, z: 0 };

        best = this.searchArea(best.x - 100, best.x + 100, best.y - 100, best.y + 100, best.z - 100, best.z + 100, 20)[0] || best;
        best = this.searchArea(best.x - 20, best.x + 20, best.y - 20, best.y + 20, best.z - 20, best.z + 20, 5)[0] || best;

        const finalCandidates = this.searchArea(best.x - 5, best.x + 5, best.y - 5, best.y + 5, best.z - 5, best.z + 5, 1);
        best = finalCandidates[0];

        let totalErr = 0, maxErr = 0;
        for (const m of this.measurements) {
            const err = this.measurementError(m, best.x, best.y, best.z);
            totalErr += err;
            maxErr = Math.max(maxErr, err);
        }
        const averageError = totalErr / this.measurements.length;

        let confidence = Math.max(0, Math.min(100, Math.round(100 - averageError * 8 - maxErr * 2 + Math.min(this.measurements.length * 2, 10))));

        const endTime = performance.now();

        return {
            x: best.x,
            y: best.y,
            z: best.z,
            averageError,
            maxError,
            confidence,
            searchTime: Number((endTime - startTime).toFixed(2)),
            measurements: this.measurements.length,
            candidates: finalCandidates
        };
    }
}

function solveCoordinates(measurements) {
    const solver = new Solver(measurements);
    return solver.solve();
}
