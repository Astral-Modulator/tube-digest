import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const yt = require('youtube-transcript');
const YoutubeTranscript = yt.YoutubeTranscript || yt;
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API endpoint to fetch YouTube transcript
  app.get("/api/transcript", async (req, res) => {
    const videoUrl = req.query.url as string;

    if (!videoUrl) {
      return res.status(400).json({ error: "YouTube URL is required" });
    }

    try {
      // Basic validation for YouTube URL
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/;
      if (!youtubeRegex.test(videoUrl)) {
        return res.status(400).json({ error: "Invalid YouTube URL" });
      }

      const transcript = await YoutubeTranscript.fetchTranscript(videoUrl);
      const fullText = transcript.map(part => part.text).join(" ");
      
      res.json({ transcript: fullText });
    } catch (error: any) {
      console.error("Transcript error:", error);
      res.status(500).json({ 
        error: "Could not fetch transcript. The video might not have captions enabled or is restricted.",
        details: error.message 
      });
    }
  });

  // API endpoint to summarize YouTube video
  app.post("/api/summarize", async (req, res) => {
    const { url, tone } = req.body;

    if (!url) {
      return res.status(400).json({ error: "YouTube URL is required" });
    }

    try {
      // Basic validation for YouTube URL
      const youtubeRegex = /^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.be)\/.+$/;
      if (!youtubeRegex.test(url)) {
        return res.status(400).json({ error: "Invalid YouTube URL" });
      }

      console.log("Fetching transcript for summarize...");
      const transcript = await YoutubeTranscript.fetchTranscript(url);
      const fullText = transcript.map((part: any) => part.text).join(" ");

      const toneInstructions: Record<string, string> = {
        'Standard': 'Provide a clear, balanced summary suitable for a general audience.',
        'ELI5': 'Explain this video as simply as possible, as if explaining to a 10-year-old child. Use very simple language, short sentences, and relatable analogies.',
        'Executive Brief': 'Provide a concise, business-focused summary. Lead with the key insight, focus on decisions and outcomes, skip background, be direct and data-driven.',
        'Detailed Notes': 'Provide exhaustive, comprehensive notes. Cover every significant point, include examples mentioned, preserve nuance, use rich structure with subpoints.',
      };
      const selectedTone = toneInstructions[tone] || toneInstructions['Standard'];
      
      const model = "gemini-2.5-flash";
      const prompt = `
        You are an expert content summarizer. I will provide you with a transcript of a YouTube video.
        Your goal is to provide a high-quality, structured summary.

        Tone instruction: ${selectedTone}
        
        Transcript:
        ${fullText.slice(0, 30000)}
      `;

      console.log("Calling Gemini API...");
      const result = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: "OBJECT",
                properties: {
                    shortSummary: { type: "STRING", description: "A 1-2 sentence overview." },
                    bulletPoints: { type: "ARRAY", items: { type: "STRING" }, description: "Key points." },
                    takeaways: { type: "ARRAY", items: { type: "STRING" }, description: "Main takeaways/action items." },
                    detailedSummary: { type: "STRING", description: "Markdown string with detailed explanation." },
                    chapters: { 
                        type: "ARRAY", 
                        items: { 
                            type: "OBJECT", 
                            properties: {
                                title: { type: "STRING" },
                                summary: { type: "STRING" }
                            }
                        }, 
                        description: "Chronological breakdown of the video content if possible."
                    }
                },
                required: ["shortSummary", "bulletPoints", "takeaways", "detailedSummary", "chapters"]
            }
        }
      });

      const generatedSummary = result.text;
      if (!generatedSummary) throw new Error("Failed to generate summary");

      const cleanedSummary = generatedSummary.replace(/```json\n?|\n?```/g, '').trim();

      res.json(JSON.parse(cleanedSummary));
    } catch (error: any) {
      console.error("Summarize error:", error);
      res.status(500).json({ 
        error: error.message || "Could not generate summary.",
        details: error.toString() 
      });
    }
  });

  // API endpoint to chat with a video using its transcript as context
  app.post("/api/chat", async (req, res) => {
    const { url, question, history } = req.body;

    if (!url || !question) {
      return res.status(400).json({ error: "URL and question are required" });
    }

    try {
      console.log("Fetching transcript for chat...");
      const transcript = await YoutubeTranscript.fetchTranscript(url);
      const fullText = transcript.map((part: any) => part.text).join(" ");

      const conversationHistory = (history || [])
        .map((msg: { role: string; content: string }) => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}`)
        .join('\n');

      const model = "gemini-2.5-flash";
      const prompt = `You are a helpful assistant that answers questions about a YouTube video based on its transcript.
Be concise and accurate. If the answer is not in the transcript, say so honestly.

Video Transcript (first 25000 chars):
${fullText.slice(0, 25000)}

${conversationHistory ? `Conversation so far:\n${conversationHistory}\n` : ''}
User: ${question}
Assistant:`;

      const result = await ai.models.generateContent({ model, contents: prompt });
      const answer = result.text;
      if (!answer) throw new Error("Failed to generate answer");

      res.json({ answer: answer.trim() });
    } catch (error: any) {
      console.error("Chat error:", error);
      res.status(500).json({ error: error.message || "Could not answer question." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
