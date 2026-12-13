import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const engine = axios.create({
    baseURL: process.env.ENGINE_URL || "http://127.0.0.1:8000",
    timeout: 360000,
    headers: {
        "Content-Type": "application/json"
    }
});

export async function callEngine(method, path, data, options = {}) {
    const response = await engine.request({
        method,
        url: path,
        data,
        timeout: options.timeout ?? 360000,
        signal: options.signal
    });

    return response.data;
}
