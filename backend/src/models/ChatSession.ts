import mongoose, { Schema, Document } from 'mongoose';

export interface IMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources?: any;
}

export interface IChatSession extends Document {
  sessionId: string;
  userId: string;
  title: string;
  messages: IMessage[];
  savedSources: {
    publications: any[];
    trials: any[];
  };
  analytics?: {
    totalRequests: number;
    researchRequests: number;
    generalRequests: number;
    failedRequests: number;
    totalLatencyMs: number;
    totalResearchLatencyMs: number;
    totalCandidatePublications: number;
    totalCandidateTrials: number;
    totalRankedPublications: number;
    totalRankedTrials: number;
    yearDistribution: Record<string, number>;
    authorDistribution: Record<string, number>;
    recentRoutes: ('general' | 'research')[];
  };
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema: Schema = new Schema({
  role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
  content: { type: String, required: true },
  sources: { type: Schema.Types.Mixed }
});

const ChatSessionSchema: Schema = new Schema({
  sessionId: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  title: { type: String, default: 'New Research Chat' },
  messages: { type: [MessageSchema], default: [] },
  savedSources: {
    publications: { type: [Schema.Types.Mixed], default: [] },
    trials: { type: [Schema.Types.Mixed], default: [] }
  },
  analytics: {
    totalRequests: { type: Number, default: 0 },
    researchRequests: { type: Number, default: 0 },
    generalRequests: { type: Number, default: 0 },
    failedRequests: { type: Number, default: 0 },
    totalLatencyMs: { type: Number, default: 0 },
    totalResearchLatencyMs: { type: Number, default: 0 },
    totalCandidatePublications: { type: Number, default: 0 },
    totalCandidateTrials: { type: Number, default: 0 },
    totalRankedPublications: { type: Number, default: 0 },
    totalRankedTrials: { type: Number, default: 0 },
    yearDistribution: { type: Schema.Types.Mixed, default: {} }, // { "2023": 5, "2024": 12 }
    authorDistribution: { type: Schema.Types.Mixed, default: {} }, // { "Smith J": 3 }
    recentRoutes: { type: [String], default: [] }
  }
}, { timestamps: true });

export default mongoose.model<IChatSession>('ChatSession', ChatSessionSchema);
