"use strict";

/**
 * BloxdTool Storage
 * Version: 2.0.0
 *
 * 保存処理専用
 */
class StorageManager {
    static STORAGE_KEY = "bloxdtool.measurements";

    static save(measurements) {
        try {
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(measurements));
        } catch (error) {
            console.error("Failed to save measurements:", error);
        }
    }

    static load() {
        try {
            const json = localStorage.getItem(this.STORAGE_KEY);
            return json ? JSON.parse(json) : [];
        } catch (error) {
            console.error("Failed to load measurements:", error);
            return [];
        }
    }

    static clear() {
        try {
            localStorage.removeItem(this.STORAGE_KEY);
        } catch (error) {
            console.error("Failed to clear storage:", error);
        }
    }

    static exportJSON(measurements) {
        return JSON.stringify(measurements, null, 4);
    }

    static importJSON(json) {
        try {
            const data = JSON.parse(json);
            if (!Array.isArray(data)) throw new Error("Invalid format");

            return data.filter(item =>
                item &&
                typeof item.x === "number" &&
                typeof item.z === "number" &&
                typeof item.distance === "number"
            ).map(item => ({
                x: item.x,
                y: typeof item.y === "number" ? item.y : 0,
                z: item.z,
                distance: item.distance
            }));
        } catch (error) {
            alert("JSONの読み込みに失敗しました。");
            return [];
        }
    }
}
