"use strict";

/**
 * BloxdTool Solver
 * Version: 3.1.0 (全データ数対応・安定型代数解法)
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
     * 代数解法 (最小二乗法) - どんな測定点数でも安全に行列を解く
     */
    solveLinear() {
        const ms = this.measurements;
        const n = ms.length;

        // 全測定点の重心（平均）を求める
        let cx = 0, cy = 0, cz = 0;
        for (const m of ms) {
            cx += m.x; cy += m.y; cz += m.z;
        }
        cx /= n; cy /= n; cz /= n;

        // 基準点として最初の点を使用
        const ref = ms[0];

        // 方程式 Ax = b を立てる
        const A = [];
        const b = [];

        for (let i = 1; i < n; i++) {
            const m = ms[i];
            const dx = 2 * (m.x - ref.x);
            const dy = 2 * (m.y - ref.y);
            const dz = 2 * (m.z - ref.z);

            const bk = (m.x * m.x - ref.x * ref.x) +
                       (m.y * m.y - ref.y * ref.y) +
                       (m.z * m.z - ref.z * ref.z) -
                       (m.distance * m.distance - ref.distance * ref.distance);

            A.push([dx, dy, dz]);
            b.push(bk);
        }

        // 測定点が2点、または平面上に並んでいる場合などのフォールバック処理
        if (A.length < 3) {
            // 方程式が足りない場合は重心の周りで簡易最小誤差点を探索
            return this.searchAround(cx, cy, cz, 200, 10);
        }

        // Normal Equation (A^T * A * x = A^T * b) を作成して 3x3 行列を解く
        const AtA = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0]
        ];
        const Atb = [0, 0, 0];

        for (let i = 0; i < A.length; i++) {
            for (let r = 0; r < 3; r++) {
                Atb[r] += A[i][r] * b[i];
                for (let c = 0; c < 3; c++) {
                    AtA[r][c] += A[i][r] * A[i][c];
                }
            }
        }

        // 3x3 逆行列で解く
        const det = AtA[0][0] * (AtA[1][1] * AtA[2][2] - AtA[1][2] * AtA[2][1]) -
                    AtA[0][1] * (AtA[1][0] * AtA[2][2] - AtA[1][2] * AtA[2][0]) +
                    AtA[0][2] * (AtA[1][0] * AtA[2][1] - AtA[1][1] * AtA[2][0]);

        if (Math.abs(det) < 1e-5) {
            // 直線上に並んで解が定まらない場合は重心周辺を広域探索
            return this.searchAround(cx, cy, cz, 500, 20);
        }

        const invDet = 1 / det;
        const x = (Atb[0] * (AtA[1][1] * AtA[2][2] - AtA[1][2] * AtA[2][1]) - AtA[0][1] * (Atb[1] * AtA[2][2] - AtA[1][2] * Atb[2]) + AtA[0][2] * (Atb[1] * AtA[2][1] - AtA[1][1] * Atb[2])) * invDet;
        const y = (AtA[0][0] * (Atb[1] * AtA[2][2] - AtA[1][2] * Atb[2]) - Atb[0] * (AtA[1][0] * AtA[2][2] - AtA[1][2] * AtA[2][0]) + AtA[0][2] * (AtA[1][0] * Atb[2] - Atb[1] * AtA[2][0])) * invDet;
        const z = (AtA[0][0] * (AtA[1][1] * Atb[2] - Atb[1] * AtA[2][1]) - AtA[0][1] * (AtA[1][0] * Atb[2] - Atb[1] * AtA[2][0]) + Atb[0] * (AtA[1][0] * AtA[2][1] - AtA[1][1] * AtA[2][0])) * invDet;

        return { x, y, z };
    }

    /**
     * 重心周辺を安全に高速探索 (フォールバック用)
     */
    searchAround(cx, cy, cz, range, step) {
        let best = { x: cx, y: cy, z: cz, error: Infinity };
        for (let x = cx - range; x <= cx + range; x += step) {
            for (let y = cy - range; y <= cy + range; y += step) {
                for (let z = cz - range; z <= cz + range; z += step) {
                    let err = 0;
                    for (const m of this.measurements) {
                        err += this.measurementError(m, x, y, z);
                    }
                    if (err < best.error) {
                        best = { x, y, z, error: err };
                    }
                }
            }
        }
        return { x: best.x, y: best.y, z: best.z };
    }

    /**
     * 計算結果の周辺を精密微調整 (1m刻み)
     */
    refineSolution(approx) {
        let best = { ...approx, error: Infinity };
        const step = 1;

        for (let dx = -5; dx <= 5; dx += step) {
            for (let dy = -5; dy <= 5; dy += step) {
                for (let dz = -5; dz <= 5; dz += step) {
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

        // 1. 正規方程式（Normal Equation）を使った代数解法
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
