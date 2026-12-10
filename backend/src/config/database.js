import mongoose from "mongoose";

export async function connectDatabase() {
    const uri = process.env.MONGODB_URI;

    if (!uri) {
        throw new Error("MONGODB_URI is not configured");
    }

    await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: 10
    });

    console.log("MongoDB connected successfully");
    console.log("Database:", mongoose.connection.name);
}

export function databaseStatus() {
    return {
        connected: mongoose.connection.readyState === 1,
        database: mongoose.connection.name || null
    };
}
