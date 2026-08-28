"use strict";

/**
 * BloxdTool Solver
 * Version: 3.0.0 (Y座標無限・高速代数解法版)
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

    // 3次元の距離計算
    distance(x1, y1, z1, x2, y2, z2) {
        return Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    }

    measurementError(measurement, x, y, z) {
        const actualDistance = this.distance(x, y, z, measurement.x, measurement.y, measurement.z);
        return Math.abs(actualDistance - measurement.distance);
    }

    /**
     * 代数的アプローチ（最小二乗法）による極速3D三辺測量
     * Y座標の上限・下限なしで一瞬で位置を特定します。
     */
    solveLinear() {
        const n = this.measurements.length;
        const ref = this.measurements[0]; // 基準点

        // 線形方程式 Ax = b を構築
        let A11 = 0, A12 = 0, A13 = 0;
        let A21 = 0, A22 = 0, A23 = 0;
        let A31 = 0, A32 = 0, A33 = 0;

        let b1 = 0, b2 = 0, b3 = 0;

        for (let i = 1; i < n; i++) {
            const m = this.measurements[i];

            const dx = 2 * (m.x - ref.x);
            const dy = 2 * (m.y - ref.y);
            const dz = 2 * (m.z - ref.z);

            const bk = (m.x * m.x - ref.x * ref.x) +
                       (m.y * m.y - ref.y * ref.y) +
                       (m.z * m.z - ref.z * ref.z) -
                       (m.distance * m.distance - ref.distance * ref.distance);

            A11 += dx * dx; A12 += dx * dy; A13 += dx * dz; b1 += dx * bk;
            A21 += dy * dx; A22 += dy * dy; A23 += dy * dz; b2 += dy * bk;
            A31 += dz * dx; A32 += dz * dy; A33 += dz * dz; b3 += dz * bk;
        }

        // 行列式 (クラメルの公式による3x3逆行列解法)
        const det = A11 * (A22 * A33 - A23 * A32) -
                    A12 * (A21 * A33 - A23 * A31) +
                    A13 * (A21 * A32 - A22 * A31);

        if (Math.abs(det) < 1e-6) {
            // 方程式が解けない場合（直線上に並んでいる等）は基準点の平均を返す
            let avgX = 0, avgY = 0, avgZ = 0;
            for (const m of this.measurements) {
                avgX += m.x; avgY += m.y; avgZ += m.z;
            }
            return { x: avgX / n, y: avgY / n, z: avgZ / n };
        }

        const invDet = 1 / det;

        const x = (b1 * (A22 * A33 - A23 * A32) - A12 * (b2 * A33 - A23 * b3) + A13 * (b2 * A32 - A22 * b3)) * invDet;
        const y = (A11 * (b2 * A33 - A23 * b3) - b1 * (A21 * A33 - A23 * A31) + A13 * (A21 * b3 - b2 * A31)) * invDet;
        const z = (A11 * (A22 * b3 - b2 * A32) - A12 * (A21 * b3 - b2 * A31) + b1 * (A21 * A32 - A22 * A31)) * invDet;

        return { x, y, z };
    }

    /**
     * 計算結果の周辺を精密微調整 (1m刻み)
     */
    refineSolution(approx) {
        let best = { ...approx, error: Infinity };
        const step = 1;

        for (let dx = -3; dx <= 3; dx += step) {
            for (let dy = -3; dy <= 3; dy += step) {
                for (let dz = -3; dz <= 3; dz += step) {
                    const cx = approx.x + dx;
                    const cy = approx.y + dy;
                    const cz = approx.z + dz;

                    let totalErr = 0;
                    for (const m of this.measurements) {
                        totalErr += this.measurementError(m, cx, cy, cz);
                    }

                    if (totalErr < best.error) {
                        best = { x: cx, y: cy, z: cz, error: totalErr };
                    }
                }
            }
        }
        return best;
    }

    solve() {
        const startTime = performance.now();

        // 1. 代数解法で超高速に概算値を算出（制限なし）
        const approx = this.solveLinear();

        // 2. 算出した中心点周辺のみを局所微調整
        const best = this.refineSolution(approx);

        // 候補群 (マップ上のヒートマップ表示用)
        const candidates = [];
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                const cx = best.x + dx;
                const cz = best.z + dz;
                let err = 0;
                for (const m of this.measurements) {
                    err += this.measurementError(m, cx, best.y, cz);
                }
                candidates.push({ x: cx, y: best.y, z: cz, error: err / this.measurements.length });
            }
        }
        candidates.sort((a, b) => a.error - b.error);

        // 誤差・信頼度の計算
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
            candidates
        };
    }
}

function solveCoordinates(measurements) {
    const solver = new Solver(measurements);
    return solver.solve();
}
