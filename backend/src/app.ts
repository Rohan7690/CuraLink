import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import chatRoutes from './routes/chatRoutes';

const app = express();

app.use(cors());
app.use(express.json());

// Routes
app.use('/api/chat', chatRoutes);

// Connect to MongoDB
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/curalink';
mongoose.connect(MONGODB_URI, {
  serverSelectionTimeoutMS: 2000,
  bufferCommands: false,
})
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch((err: any) => {
    console.error('❌ MongoDB Connection Error:', err.message);
    console.warn('⚠️ MongoDB Connection Failed. App is running in SESSIONLESS mode.');
  });

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
