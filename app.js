"use strict";

const playerXInput = document.getElementById("playerX");
const playerYInput = document.getElementById("playerY");
const playerZInput = document.getElementById("playerZ");
const distanceInput = document.getElementById("distance");

const addButton = document.getElementById("addMeasurement");
const clearButton = document.getElementById("clearMeasurements");
const solveButton = document.getElementById("solveButton");

const measurementList = document.getElementById("measurementList");
const resultElement = document.getElementById("result");
const canvas = document.getElementById("mapCanvas");
const heatmapToggle = document.getElementById("heatmapToggle");
const measurementInfo = document.getElementById("measurementInfo");
const cursorInfo = document.getElementById("cursorInfo");

let measurements = StorageManager.load();
let lastResult = null;

const map = new MapRenderer(canvas);

map.setMouseCoordinateCallback((world) => {
    cursorInfo.innerHTML = `X : ${world.x.toFixed(1)}<br>Z : ${world.z.toFixed(1)}`;
});

map.setMeasurementSelectedCallback((index) => {
    if (index < 0) {
        measurementInfo.innerHTML = `
<h3>📍 選択中の測定</h3>
<p class="placeholder">測定点をクリックしてください</p>`;
        return;
    }

    const m = measurements[index];
    measurementInfo.innerHTML = `
<h3>📍 選択中の測定</h3>
<p><b>#${index + 1}</b></p>
<p>X : ${m.x}</p>
<p>Y : ${m.y ?? "--"}</p>
<p>Z : ${m.z}</p>
<p>距離 : ${m.distance}m</p>`;
});

renderMeasurements();
map.render(measurements);
heatmapToggle.checked = true;

addButton.addEventListener("click", addMeasurement);
clearButton.addEventListener("click", clearMeasurements);
solveButton.addEventListener("click", solveMeasurements);

[playerXInput, playerYInput, playerZInput, distanceInput].forEach((input) => {
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") addMeasurement();
    });
});

heatmapToggle.addEventListener("change", () => {
    map.setHeatmapVisible(heatmapToggle.checked);
    map.render(measurements, lastResult);
});

function addMeasurement() {
    const x = Number(playerXInput.value);
    const y = Number(playerYInput.value);
    const z = Number(playerZInput.value);
    const distance = Number(distanceInput.value);

    if (
        playerXInput.value.trim() === "" ||
        playerYInput.value.trim() === "" ||
        playerZInput.value.trim() === "" ||
        distanceInput.value.trim() === "" ||
        Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z) || Number.isNaN(distance)
    ) {
        alert("有効な数値をすべての項目に入力してください。");
        return;
    }

    measurements.push({ x, y, z, distance });

    StorageManager.save(measurements);
    renderMeasurements();

    map.autoFit = true;
    map.render(measurements, lastResult);

    playerXInput.value = "";
    playerYInput.value = "";
    playerZInput.value = "";
    distanceInput.value = "";
    playerXInput.focus();
}

function renderMeasurements() {
    measurementList.innerHTML = "";

    if (measurements.length === 0) {
        measurementList.innerHTML = "<p class='placeholder'>まだ測定データはありません。</p>";
        return;
    }

    measurements.forEach((m, index) => {
        const div = document.createElement("div");
        div.className = "measurement";
        div.innerHTML = `
            <div>
                <strong>#${index + 1}</strong><br>
                X: ${m.x} | Y: ${m.y ?? 0} | Z: ${m.z} | 距離: ${m.distance}m
            </div>
            <div>
                <button class="editMeasurement" data-index="${index}">✏ 編集</button>
                <button class="deleteMeasurement" data-index="${index}">🗑 削除</button>
            </div>`;
        measurementList.appendChild(div);
    });

    document.querySelectorAll(".editMeasurement").forEach((button) => {
        button.addEventListener("click", () => editMeasurement(Number(button.dataset.index)));
    });

    document.querySelectorAll(".deleteMeasurement").forEach((button) => {
        button.addEventListener("click", () => deleteMeasurement(Number(button.dataset.index)));
    });
}

function editMeasurement(index) {
    const m = measurements[index];

    const xStr = prompt("X座標:", m.x); if (xStr === null) return;
    const yStr = prompt("Y座標 (高さ):", m.y ?? 0); if (yStr === null) return;
    const zStr = prompt("Z座標:", m.z); if (zStr === null) return;
    const distStr = prompt("距離(m):", m.distance); if (distStr === null) return;

    const x = Number(xStr);
    const y = Number(yStr);
    const z = Number(zStr);
    const distance = Number(distStr);

    if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z) || Number.isNaN(distance)) {
        alert("入力値が正しくありません。");
        return;
    }

    measurements[index] = { x, y, z, distance };
    lastResult = null;

    StorageManager.save(measurements);
    renderMeasurements();
    map.render(measurements);
    resultElement.innerHTML = "<p class='placeholder'>推定開始を押すと表示されます。</p>";
}

function deleteMeasurement(index) {
    measurements.splice(index, 1);
    lastResult = null;
    StorageManager.save(measurements);
    renderMeasurements();
    map.autoFit = true;
    map.render(measurements, lastResult);
    resultElement.innerHTML = "<p class='placeholder'>推定開始を押すと表示されます。</p>";
}

function clearMeasurements() {
    if (!confirm("すべての測定データを削除しますか？")) return;
    measurements = [];
    lastResult = null;
    StorageManager.clear();
    renderMeasurements();
    map.render([]);
    resultElement.innerHTML = "<p class='placeholder'>推定開始を押すと表示されます。</p>";
}

function solveMeasurements() {
    if (measurements.length < 3) {
        alert("3次元（Y座標含む）の推定には、少なくとも3回以上の測定を推奨します。");
    }

    let result;
    try {
        result = solveCoordinates(measurements);
    } catch (error) {
        console.error(error);
        alert("計算中にエラーが発生しました。");
        return;
    }

    lastResult = result;

    resultElement.innerHTML = `
        <h3>推定結果</h3>
        <p><strong>X:</strong> ${result.x.toFixed(1)}</p>
        <p><strong>Y (高さ):</strong> ${result.y.toFixed(1)}</p>
        <p><strong>Z:</strong> ${result.z.toFixed(1)}</p>
        <hr style="margin: 10px 0; border-color: var(--border);">
        <p>信頼度：${result.confidence}%</p>
        <p>平均誤差：${result.averageError.toFixed(2)}m</p>
        <p>最大誤差：${result.maxError.toFixed(2)}m</p>
        <p>計算時間：${result.searchTime} ms</p>
    `;

    map.render(measurements, result);
}
