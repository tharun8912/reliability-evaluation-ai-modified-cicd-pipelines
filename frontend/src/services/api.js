import axios from "axios";

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api",
    timeout: 370000,
    headers: {
        "Content-Type": "application/json"
    }
});

export const pipelineAPI = {
    simulate: (original, modified) =>
        api.post("/pipelines/simulate", { original, modified }),
    health: () => api.get("/pipelines/health"),
    aiStatus: () => api.get("/pipelines/ai/status"),
    evaluate: (workflow) =>
        api.post("/pipelines/evaluate", { workflow }),
    compare: (original, modified) =>
        api.post("/pipelines/compare", { original, modified }),
    generate: (workflow, instruction) =>
        api.post("/pipelines/ai/generate", { workflow, instruction }),
    correct: (workflow) =>
        api.post("/pipelines/ai/correct", { workflow }),
    validate: (workflow) =>
        api.post("/pipelines/validate/actionlint", { workflow }),
    execute: () =>
        api.post("/pipelines/execution/test"),
    history: (params = {}) =>
        api.get("/history", { params }),
    getReport: (id) =>
        api.get(`/history/${id}`),
    deleteReport: (id) =>
        api.delete(`/history/${id}`)
};

export default api;
